// 期中测试专项自检：个人中心身高体重 BMI、独立训练计划 CRUD、目标成就判断与跨页联动。
// 用法：node scripts/check-training-plan.mjs   （退出码 1 = 有检查失败）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MINI = join(ROOT, '运动健身');
const ADMIN = join(ROOT, 'AI运动健身管理后台');
const OBJ_PATH = join(MINI, 'uniCloud-aliyun', 'cloudfunctions', 'sport-user', 'index.obj.js');

const results = [];
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const check = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, msg: e.message });
  }
};

// 轻量内存 uniCloud DB 模拟，用于直接跑真实 sport-user 云对象方法
function createMockEnv(seed = {}, options = {}) {
  let seq = 1;
  // 缺表模拟：uniCloud 对不存在的集合会抛 DATABASE_COLLECTION_NOT_EXIST。
  // 少了这层，读接口「计划表没部署就整体挂掉」的问题在测试里完全看不见。
  const missing = new Set(options.missing || []);
  const missingError = (name) => {
    const e = new Error(`collection ${name} not exists`);
    e.errCode = 'DATABASE_COLLECTION_NOT_EXIST';
    return e;
  };
  const store = {
    'sport-course': [...(seed['sport-course'] || [])],
    'sport-favorites': [...(seed['sport-favorites'] || [])],
    'sport-training-goals': [...(seed['sport-training-goals'] || [])],
    'sport-training-plans': [...(seed['sport-training-plans'] || [])],
    'sport-checkins': [...(seed['sport-checkins'] || [])],
    'sport-training-records': [...(seed['sport-training-records'] || [])],
    'sport-body-metrics': [...(seed['sport-body-metrics'] || [])],
    'sport-messages': [...(seed['sport-messages'] || [])],
    'uni-id-users': [...(seed['uni-id-users'] || [])],
  };

  const toTime = (v) => (v instanceof Date ? v.getTime() : typeof v === 'number' ? v : new Date(v).getTime());

  const makeCmd = (pred) => ({
    __pred: pred,
    and(other) {
      return makeCmd((v) => pred(v) && other.__pred(v));
    },
  });

  const command = {
    gte: (x) => makeCmd((v) => toTime(v) >= toTime(x)),
    lt: (x) => makeCmd((v) => toTime(v) < toTime(x)),
    in: (arr) => makeCmd((v) => arr.includes(v)),
    aggregate: {
      sum: (expr) => ({ __sum: expr }),
    },
  };

  const matchRow = (row, cond) => {
    for (const [k, v] of Object.entries(cond || {})) {
      const val = row[k];
      if (v && typeof v === 'object' && typeof v.__pred === 'function') {
        if (!v.__pred(val)) return false;
      } else if (val !== v) {
        return false;
      }
    }
    return true;
  };

  const collection = (name) => {
    if (missing.has(name)) {
      const boom = () => { throw missingError(name); };
      const dead = { where: boom, orderBy: boom, limit: boom, field: boom, get: boom, count: boom, add: boom, doc: boom, remove: boom, update: boom, aggregate: boom };
      return dead;
    }
    if (!store[name]) store[name] = [];
    const makeQuery = (cond = {}, sortField = null, sortDir = 'asc', limitN = null) => ({
      where(c) { return makeQuery({ ...cond, ...c }, sortField, sortDir, limitN); },
      orderBy(f, d = 'asc') { return makeQuery(cond, f, d, limitN); },
      limit(n) { return makeQuery(cond, sortField, sortDir, n); },
      field() { return makeQuery(cond, sortField, sortDir, limitN); },
      async get() {
        let rows = store[name].filter((r) => matchRow(r, cond));
        if (sortField) {
          rows = [...rows].sort((a, b) => {
            const av = a[sortField] instanceof Date ? a[sortField].getTime() : a[sortField];
            const bv = b[sortField] instanceof Date ? b[sortField].getTime() : b[sortField];
            if (av === bv) return 0;
            return sortDir === 'desc' ? (av < bv ? 1 : -1) : (av > bv ? 1 : -1);
          });
        }
        if (limitN !== null) rows = rows.slice(0, limitN);
        return { data: rows.map((r) => ({ ...r })) };
      },
      async count() {
        return { total: store[name].filter((r) => matchRow(r, cond)).length };
      },
      async remove() {
        store[name] = store[name].filter((r) => !matchRow(r, cond));
        return { deleted: 1 };
      },
      async update(patch) {
        for (const r of store[name]) {
          if (matchRow(r, cond)) Object.assign(r, patch);
        }
        return { updated: 1 };
      },
    });

    return {
      ...makeQuery(),
      async add(doc) {
        const id = doc._id || `${name}_${seq++}`;
        const row = { ...doc, _id: id };
        store[name].push(row);
        return { id };
      },
      doc(id) {
        return {
          field() { return this; },
          async get() {
            const found = store[name].find((r) => r._id === id);
            return { data: found ? [{ ...found }] : [] };
          },
          async update(patch) {
            const found = store[name].find((r) => r._id === id);
            if (found) Object.assign(found, patch);
            return { updated: found ? 1 : 0 };
          },
          async remove() {
            const before = store[name].length;
            store[name] = store[name].filter((r) => r._id !== id);
            return { deleted: before - store[name].length };
          },
        };
      },
      aggregate() {
        let matched = [...store[name]];
        return {
          match(c) {
            matched = matched.filter((r) => matchRow(r, c));
            return this;
          },
          group(spec) {
            if (!matched.length) {
              matched = [];
              return this;
            }
            const out = { _id: null };
            for (const [k, v] of Object.entries(spec)) {
              if (k === '_id') continue;
              if (v && v.__sum === 1) out[k] = matched.length;
              else if (v && typeof v.__sum === 'string' && v.__sum.startsWith('$')) {
                const field = v.__sum.slice(1);
                out[k] = matched.reduce((s, r) => s + (Number(r[field]) || 0), 0);
              }
            }
            matched = [out];
            return this;
          },
          async end() {
            return { data: matched };
          },
        };
      },
    };
  };

  const src = readFileSync(OBJ_PATH, 'utf8');
  const mod = { exports: {} };
  const sandbox = {
    module: mod,
    exports: mod.exports,
    require: (id) => {
      if (id === 'uni-id-common') {
        return {
          createInstance: () => ({
            checkToken: async () => ({ errCode: 0, uid: 'user_a' }),
          }),
        };
      }
      throw new Error(`unexpected require: ${id}`);
    },
    uniCloud: {
      database: () => ({ collection, command }),
    },
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: OBJ_PATH });

  const callAs = (uid) => {
    const ctx = {
      uid,
      response: {},
      getUniIdToken: () => 'tok',
      getClientInfo: () => ({}),
    };
    const api = {};
    for (const [k, v] of Object.entries(mod.exports)) {
      if (typeof v === 'function') api[k] = v.bind(ctx);
    }
    return api;
  };

  return { store, callAs };
}

const stripComments = (raw) =>
  raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

await check('身高/体重保存与 BMI 计算及历史身高兜底正确', async () => {
  const { callAs } = createMockEnv();
  const api = callAs('user_a');

  const r1 = await api.saveBodyMetric({ height: 175, weight: 68 });
  assert(r1.metric.height === 175, `height 应为 175，实际 ${r1.metric.height}`);
  assert(r1.metric.weight === 68, `weight 应为 68，实际 ${r1.metric.weight}`);
  assert(r1.metric.bmi === 22.2, `BMI 应为 22.2，实际 ${r1.metric.bmi}`);
  assert(r1.metric.bmiLabel === '正常', `BMI 分类应为正常，实际 ${r1.metric.bmiLabel}`);

  // 后续仅录入体重时，个人中心应沿用最近身高计算 BMI
  // 真实场景两次保存不会落在同一毫秒，这里显式隔开，避免 recorded_at 并列时排序不确定
  await new Promise((resolve) => setTimeout(resolve, 2));
  await api.saveBodyMetric({ weight: 70 });
  const prof = await api.getProfile();
  assert(prof.latestBody && prof.latestBody.height === 175, '未填身高时应兜底沿用最近身高 175');
  assert(prof.latestBody.weight === 70, '最新体重应为 70');
  assert(prof.latestBody.bmi === 22.9, `最新 BMI 应为 22.9，实际 ${prof.latestBody.bmi}`);

  // 越界身高应被边界拦截
  let rejected = false;
  try {
    await api.saveBodyMetric({ height: 50, weight: 60 });
  } catch (e) {
    rejected = e.errCode === 'SPORT_BODY_INVALID';
  }
  assert(rejected, '身高 50cm 应触发 SPORT_BODY_INVALID 拦截');
});

await check('训练计划 CRUD、权限隔离与 weekly_target 向下同步', async () => {
  const { store, callAs } = createMockEnv();
  const apiA = callAs('user_a');
  const apiB = callAs('user_b');

  const created = await apiA.createTrainingPlan({
    title: '本周 4 次核心训练',
    goalType: 'weekly_count',
    targetValue: 4,
    note: '晚间 8 点开始',
  });
  assert(created.id, '新增计划应返回 id');
  assert(store['sport-training-goals'].length === 1 && store['sport-training-goals'][0].weekly_target === 4,
    '活跃 weekly_count 计划应同步写入 sport-training-goals.weekly_target');

  const updated = await apiA.updateTrainingPlan(created.id, {
    title: '本周 6 次进阶训练',
    targetValue: 6,
  });
  assert(updated.plan.title === '本周 6 次进阶训练', '编辑后标题应更新');
  assert(updated.plan.targetValue === 6, '编辑后目标值应更新为 6');
  assert(store['sport-training-goals'][0].weekly_target === 6, '编辑 weekly_count 后应同步更新 weekly_target');

  // 其他用户不得编辑或删除 user_a 的计划
  let blocked = false;
  try {
    await apiB.deleteTrainingPlan(created.id);
  } catch (e) {
    blocked = e.errCode === 'SPORT_PLAN_NOT_FOUND';
  }
  assert(blocked, '非本人用户删除计划必须被拒绝');

  const delRes = await apiA.deleteTrainingPlan(created.id);
  assert(delRes.deleted === true, '本人删除计划应返回 deleted: true');
  assert(store['sport-training-plans'].length === 0, '删除后集合中应无该计划');
});

await check('目标成就判断引擎：达成判定、幂等防重与暂停不触发', async () => {
  const now = Date.now();
  const { store, callAs } = createMockEnv({
    'sport-training-records': [
      { _id: 'r1', user_id: 'user_a', status: 'completed', started_at: new Date(now - 3600_000), duration_minutes: 40, calories: 320 },
      { _id: 'r2', user_id: 'user_a', status: 'completed', started_at: new Date(now - 1800_000), duration_minutes: 50, calories: 380 },
    ],
  });
  const api = callAs('user_a');

  // 1) 周次数目标 2 次：当前已完成 2 次 -> 立即达成并写入 1 条去重通知
  const p1 = await api.createTrainingPlan({ title: '周练 2 次', goalType: 'weekly_count', targetValue: 2 });
  assert(p1.plan.achieved === true, '2/2 应判定为已达成');
  assert(p1.plan.badgeTitle === '周频达人', 'weekly_count 成就徽章应为周频达人');
  assert(p1.newlyAchieved.length === 1, '首次达成应返回 1 条 newlyAchieved');
  const msgCountAfterFirst = store['sport-messages'].filter((m) => m.type === 'goal').length;
  assert(msgCountAfterFirst === 1, `首次达成应写入 1 条 goal 通知，实际 ${msgCountAfterFirst}`);

  // 2) 再次拉取列表：同一周期不得重复触发 newlyAchieved 或重复写通知
  const second = await api.getTrainingPlans();
  assert(second.newlyAchieved.length === 0, '同一周期重复拉取不应再次触发 newlyAchieved');
  assert(store['sport-messages'].filter((m) => m.type === 'goal').length === 1, '不应写入重复通知');

  // 3) 周时长目标 120 分钟：当前 90 分钟 -> 未达成，进度 75%，差额 30 分钟
  const p2 = await api.createTrainingPlan({ title: '周练 120 分钟', goalType: 'weekly_minutes', targetValue: 120 });
  assert(p2.plan.achieved === false && p2.plan.progressPercent === 75 && p2.plan.remaining === 30,
    `90/120 应为未达成/75%/差30，实际 ${JSON.stringify(p2.plan)}`);

  // 4) 暂停状态的计划即使满足数值也不触发成就通知
  const p3 = await api.createTrainingPlan({ title: '暂停计划', goalType: 'weekly_calories', targetValue: 500, status: 'paused' });
  assert(p3.newlyAchieved.length === 0, 'paused 计划不应触发 newlyAchieved');
});

await check('打卡与完成训练实时触发训练目标成就解锁', async () => {
  const now = Date.now();
  const { callAs } = createMockEnv({
    'sport-course': [{ _id: 'c1', title: 'HIIT 燃脂', duration: 30, calories: 300 }],
    'sport-training-records': [
      { _id: 'rec_prog', user_id: 'user_a', course_id: 'c1', course_title: 'HIIT 燃脂', status: 'in_progress', started_at: new Date(now - 35 * 60_000), planned_duration: 30, planned_calories: 300 },
    ],
  });
  const api = callAs('user_a');

  await api.createTrainingPlan({ title: '每日坚持打卡', goalType: 'streak_days', targetValue: 1 });
  const ck = await api.setCheckin(true);
  assert(ck.newlyAchieved.length === 1 && ck.newlyAchieved[0].badgeTitle === '自律标兵',
    '完成今日打卡应即时解锁连续打卡成就');

  await api.createTrainingPlan({ title: '本周消耗 300 千卡', goalType: 'weekly_calories', targetValue: 300 });
  const fin = await api.finishTraining('rec_prog');
  assert(fin.completed === true, 'finishTraining 应成功完成');
  assert(fin.newlyAchieved.some((a) => a.badgeTitle === '燃脂王者'),
    'finishTraining 达标后应返回 newlyAchieved 燃脂王者成就');
});

await check('计划表未部署时，首页/记录/个人中心降级不报错', async () => {
  const { callAs } = createMockEnv({}, { missing: ['sport-training-plans'] });
  const api = callAs('user_a');

  const prof = await api.getProfile();
  assert(prof.planSummary && prof.planSummary.totalCount === 0, '计划表缺失时 getProfile 应返回空 planSummary');
  assert(Array.isArray(prof.achievements) && prof.achievements.length === 0, '计划表缺失时 achievements 应为空数组');

  const home = await api.getHome();
  assert(home.planSummary && home.planSummary.activeCount === 0, '计划表缺失时 getHome 应返回空 planSummary');
  assert(typeof home.unreadCount === 'number', '计划表缺失不应影响首页其他字段');

  const recs = await api.getRecords(5);
  assert(recs.planSummary && recs.planSummary.totalCount === 0, '计划表缺失时 getRecords 应返回空 planSummary');
});

await check('成就跨周期保留：achieved_at 写过后不再随当期达标消失', async () => {
  const now = Date.now();
  const { store, callAs } = createMockEnv({
    'sport-training-records': [
      { _id: 'r1', user_id: 'user_a', status: 'completed', started_at: new Date(now - 3600_000), duration_minutes: 40, calories: 320 },
      { _id: 'r2', user_id: 'user_a', status: 'completed', started_at: new Date(now - 1800_000), duration_minutes: 50, calories: 380 },
    ],
  });
  const api = callAs('user_a');
  await api.createTrainingPlan({ title: '周练 2 次', goalType: 'weekly_count', targetValue: 2 });

  const inWeek = await api.getTrainingPlans();
  assert(inWeek.achievements.length === 1 && inWeek.summary.achievedCount === 1, '本周应看到 1 条成就');

  // 把两条记录挪到上一周，模拟跨周：当期不再达标，但成就墙要留着
  store['sport-training-records'].forEach((r) => { r.started_at = new Date(now - 8 * 24 * 3600 * 1000); });
  const nextWeek = await api.getTrainingPlans();
  assert(nextWeek.list[0].achieved === false, '跨周后当期进度应回到未达标');
  assert(nextWeek.achievements.length === 1, `跨周后成就墙应保留 1 条，实际 ${nextWeek.achievements.length}`);
  assert(nextWeek.summary.achievedCount === 1, 'summary.achievedCount 应为累计达成');
  assert(nextWeek.summary.periodAchievedCount === 0, 'summary.periodAchievedCount 应为本期达标数（0）');
  assert(nextWeek.newlyAchieved.length === 0, '跨周不应重复触发 newlyAchieved');
});

await check('计划数量上限：超过 MAX_PLANS 时明确拒绝，而不是静默从列表消失', async () => {
  const { store, callAs } = createMockEnv();
  const api = callAs('user_a');
  for (let i = 1; i <= 20; i += 1) {
    await api.createTrainingPlan({ title: `计划${i}`, goalType: 'weekly_minutes', targetValue: 60 });
  }
  let errCode = '';
  try {
    await api.createTrainingPlan({ title: '第 21 个', goalType: 'weekly_minutes', targetValue: 60 });
  } catch (e) {
    errCode = e.errCode;
  }
  assert(errCode === 'SPORT_PLAN_LIMIT', `第 21 个计划应被拒绝（SPORT_PLAN_LIMIT），实际 ${errCode || '创建成功'}`);
  assert(store['sport-training-plans'].length === 20, '被拒绝后库里仍应是 20 条');
});

await check('weekly_target 稳定跟随「最早创建的活跃周计划」，暂停/删除后回落', async () => {
  const { store, callAs } = createMockEnv();
  const api = callAs('user_a');
  const patchRow = (id, fields) => Object.assign(store['sport-training-plans'].find((p) => p._id === id), fields);

  const a = await api.createTrainingPlan({ title: '每周 4 次', goalType: 'weekly_count', targetValue: 4 });
  patchRow(a.id, { created_at: new Date(Date.now() - 60_000) });   // 明确 A 更早
  assert(store['sport-training-goals'][0].weekly_target === 4, '首个周计划应同步 weekly_target=4');

  const b = await api.createTrainingPlan({ title: '每周 7 次', goalType: 'weekly_count', targetValue: 7 });
  assert(store['sport-training-goals'][0].weekly_target === 4,
    `新增第二个周计划不该顶掉首页口径，实际 ${store['sport-training-goals'][0].weekly_target}`);

  // 编辑「最早那个」的目标 → 口径跟着走
  await api.updateTrainingPlan(a.id, { targetValue: 6 });
  assert(store['sport-training-goals'][0].weekly_target === 6, '编辑最早的计划后 weekly_target 应变成 6');

  // 暂停 A → 轮到还在活跃的 B
  await api.updateTrainingPlan(a.id, { status: 'paused' });
  assert(store['sport-training-goals'][0].weekly_target === 7, '暂停后应轮到 B（7）');

  // 删掉 B → 没有活跃周计划，回落默认 5
  await api.deleteTrainingPlan(b.id);
  assert(store['sport-training-goals'][0].weekly_target === 5, '没有活跃周计划时应回落到默认 5');
});

await check('身体数据重复保存不追加重复快照', async () => {
  const { store, callAs } = createMockEnv();
  const api = callAs('user_a');
  await api.saveBodyMetric({ height: 175, weight: 68 });
  await api.saveBodyMetric({ height: 175, weight: 68 });
  assert(store['sport-body-metrics'].length === 1, `相同数值重复保存应只留 1 条，实际 ${store['sport-body-metrics'].length}`);
  await api.saveBodyMetric({ height: 175, weight: 69 });
  assert(store['sport-body-metrics'].length === 2, '数值变化应正常追加一条');
});

await check('两端 schema 同步、pages.json 路由与跨页联动接线完整', () => {
  for (const name of ['sport-body-metrics.schema.json', 'sport-training-plans.schema.json']) {
    const miniDoc = JSON.parse(stripComments(readFileSync(join(MINI, 'uniCloud-aliyun', 'database', name), 'utf8')));
    const adminDoc = JSON.parse(stripComments(readFileSync(join(ADMIN, 'uniCloud-aliyun', 'database', name), 'utf8')));
    assert(
      JSON.stringify(Object.keys(miniDoc.properties).sort()) === JSON.stringify(Object.keys(adminDoc.properties).sort()),
      `${name} 两端字段集不一致`
    );
    assert(typeof miniDoc.permission.read === 'string' && miniDoc.permission.read.includes('auth.uid'),
      `${name} 读权限需限定 auth.uid`);
  }
  const bodyDoc = JSON.parse(stripComments(readFileSync(join(MINI, 'uniCloud-aliyun', 'database', 'sport-body-metrics.schema.json'), 'utf8')));
  assert(bodyDoc.properties.height, 'sport-body-metrics.schema.json 缺少 height 字段');

  const pagesJson = readFileSync(join(MINI, 'pages.json'), 'utf8');
  assert(pagesJson.includes('pages/training-plan/training-plan'), 'pages.json 未注册 training-plan 页面');

  // 接线断言必须打到模板上的绑定本身：只判断「函数名出现在文件里」时，
  // 把 @click 删掉、只留函数定义，测试照样绿（这个坑踩过一次）。
  const profileVue = readFileSync(join(MINI, 'pages', 'profile', 'profile.vue'), 'utf8');
  assert(/class="goal-card card"[^>]*@click="openTrainingPlan"/.test(profileVue),
    '个人中心「我的训练计划」卡片没有绑定 openTrainingPlan');
  assert(/class="body-strip"[^>]*@click="openPanel\('body'\)"/.test(profileVue),
    '个人中心身高体重条没有绑定身体数据面板');
  assert(/id="body-height"|身高（cm）/.test(profileVue), 'profile.vue 缺少身高输入项');
  assert(/\.height/.test(profileVue) && profileVue.includes('bodyForm.height'), 'profile.vue 缺少身高字段绑定');

  const homeVue = readFileSync(join(MINI, 'pages', 'home', 'home.vue'), 'utf8');
  assert(/class="hero-plan"[^>]*@click\.stop="openTrainingPlan"/.test(homeVue),
    '首页 hero 计划卡没有绑定 openTrainingPlan');

  const recordsVue = readFileSync(join(MINI, 'pages', 'records', 'records.vue'), 'utf8');
  assert(/class="plan-link-card"[^>]*@click="openTrainingPlan"/.test(recordsVue),
    '训练记录页计划入口卡没有绑定 openTrainingPlan');
  assert(/newlyAchieved/.test(recordsVue) && /showModal/.test(recordsVue),
    'records.vue 缺少打卡成就反馈');

  const detailVue = readFileSync(join(MINI, 'pages', 'course-detail', 'course-detail.vue'), 'utf8');
  assert(detailVue.includes(':achievements="reportData.achievements"'),
    'course-detail.vue 没有把 newlyAchieved 传给结训弹窗');
  assert(/newlyAchieved/.test(detailVue), 'course-detail.vue 缺少结训成就联动');
});

console.log('期中测试（个人中心 + 训练计划 + 成就判断）自检：');
const failed = [];
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) failed.push(`${r.name}: ${r.msg}`);
}
if (failed.length) {
  console.error('\n失败项：\n' + failed.join('\n'));
  process.exit(1);
}
console.log(`\n全部 ${results.length}/${results.length} 项通过`);
