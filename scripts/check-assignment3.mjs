// 第 3 次作业专项自检：验证训练记录页与首页优化契约 + Vue script 语法 + 云对象运行时行为
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OBJ_PATH = join(ROOT, '运动健身', 'uniCloud-aliyun', 'cloudfunctions', 'sport-user', 'index.obj.js');
const RECORDS_VUE = join(ROOT, '运动健身', 'pages', 'records', 'records.vue');
const HOME_VUE = join(ROOT, '运动健身', 'pages', 'home', 'home.vue');

const results = [];
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const check = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, msg: e.message });
  }
};

// Mock uniCloud DB for L2 runtime verification of sport-user
const loadSportUser = () => {
  const now = Date.now();
  const sampleRecords = [
    { _id: 'r1', user_id: 'u1', course_id: 'c1', course_title: '瑜伽速成', status: 'completed', started_at: new Date(now - 3600000), finished_at: new Date(now - 3000000), duration_minutes: 10, calories: 300, cover_url: 'cloud://env/a.jpg' },
    { _id: 'r2', user_id: 'u1', course_id: 'c1', course_title: '瑜伽速成', status: 'completed', started_at: new Date(now - 7200000), finished_at: new Date(now - 6600000), duration_minutes: 9, calories: 200, cover_url: 'cloud://env/a.jpg' },
    { _id: 'r3', user_id: 'u1', course_id: 'c2', course_title: '全身燃脂进阶', status: 'completed', started_at: new Date(now - 86400000), finished_at: new Date(now - 84000000), duration_minutes: 28, calories: 260, cover_url: '' }
  ];
  const sampleCheckins = [
    { _id: 'ck1', user_id: 'u1', date: new Date(now + 8 * 3600000).toISOString().slice(0, 10) },
    { _id: 'ck2', user_id: 'u1', date: new Date(now + 8 * 3600000 - 86400000).toISOString().slice(0, 10) }
  ];
  const sandbox = {
    uniCloud: {
      database: () => ({
        command: {
          aggregate: { sum: () => 0 },
          in: (v) => v,
          gte: (v) => ({ and: (b) => ({ gte: v, lt: b.lt }) }),
          lt: (v) => ({ lt: v }),
        },
        collection: (name) => {
          let limitVal = 100;
          let whereCond = {};
          const chain = {
            where(c) { whereCond = c || {}; return chain; },
            doc() { return chain; },
            field() { return chain; },
            orderBy() { return chain; },
            limit(n) { limitVal = n; return chain; },
            async get() {
              if (name === 'sport-training-goals') return { data: [{ user_id: 'u1', weekly_target: 5 }] };
              if (name === 'sport-checkins') return { data: sampleCheckins };
              if (name === 'sport-training-records') {
                if (whereCond.status === 'in_progress') return { data: [] };
                return { data: sampleRecords.slice(0, limitVal) };
              }
              return { data: [] };
            },
            async count() {
              if (name === 'sport-training-records') return { total: sampleRecords.length };
              return { total: 0 };
            },
          };
          return chain;
        },
      }),
    },
    require: (name) => {
      if (name === 'uni-id-common') {
        return { createInstance: () => ({ checkToken: async () => ({ errCode: 0, uid: 'u1', token: 'T2', tokenExpired: 9999 }) }) };
      }
      throw new Error(`unexpected require: ${name}`);
    },
    module: { exports: {} },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(OBJ_PATH, 'utf8'), sandbox, { filename: OBJ_PATH });
  const obj = sandbox.module.exports;
  const ctx = Object.create(obj);
  ctx.getClientInfo = () => ({});
  ctx.getUniIdToken = () => 'T1';
  return { obj, ctx };
};

const checkVueScriptSyntax = (filePath) => {
  const raw = readFileSync(filePath, 'utf8');
  const m = raw.match(/<script\b[^>]*>([\s\S]*?)<\/script>/);
  assert(m, `找不到 <script> 段: ${filePath}`);
  execFileSync(process.execPath, ['--input-type=module', '--check'], { input: m[1] });
};

await check('sport-user module.exports 只导出方法，不混入非方法成员', () => {
  const { obj } = loadSportUser();
  const bad = Object.keys(obj).filter((k) => typeof obj[k] !== 'function');
  assert(bad.length === 0, `混入非方法成员: ${bad.join(',')}`);
});

await check('getHome 返回 weeklyGoal / weeklyCompleted / weekDailyMinutes / activeSession', async () => {
  const { obj, ctx } = loadSportUser();
  await obj._before.call(ctx);
  const home = await obj.getHome.call(ctx);
  assert(home.weeklyGoal === 5, `weeklyGoal 应为 5，实际 ${home.weeklyGoal}`);
  assert(typeof home.weeklyCompleted === 'number' && home.weeklyCompleted >= 2, `weeklyCompleted 异常: ${home.weeklyCompleted}`);
  assert(Array.isArray(home.weekDailyMinutes) && home.weekDailyMinutes.length === 7, 'weekDailyMinutes 应为 7 天数组');
  assert(JSON.stringify(home.weekLabels) === JSON.stringify(['一', '二', '三', '四', '五', '六', '日']), 'weekLabels 应保持周一到周日');
  assert('activeSession' in home, '缺少 activeSession 字段');
});

await check('getRecords 返回 continuousDays、recentTotal 并支持自定义 limit', async () => {
  const { obj, ctx } = loadSportUser();
  await obj._before.call(ctx);
  const r2 = await obj.getRecords.call(ctx, 2);
  assert(r2.continuousDays === 2, `continuousDays 应为 2，实际 ${r2.continuousDays}`);
  assert(r2.recentTotal === 3, `recentTotal 应为 3，实际 ${r2.recentTotal}`);
  assert(r2.recent.length === 2, `limit=2 应返回 2 条，实际 ${r2.recent.length}`);
  const r50 = await obj.getRecords.call(ctx, 50);
  assert(r50.recent.length === 3, `limit=50 应返回全部 3 条，实际 ${r50.recent.length}`);
});

// 训练记录的封面形状：startTraining 落库时走 courseCover，三种 cover_images 形状都要能取出值。
// 函数不导出，在 vm 沙箱里跑真源码（截到 module.exports 前，避免 require uni-id-common）后从上下文取。
await check('courseCover 兼容 url 对象 / 裸字符串 / fileID 三种封面形状', () => {
  const sandbox = {
    module: { exports: {} },
    console,
    uniCloud: {
      database: () => ({ collection: () => ({}), command: { aggregate: {} } }),
    },
    require: () => ({}),
  };
  vm.createContext(sandbox);
  const src = readFileSync(OBJ_PATH, 'utf8');
  const cut = src.indexOf('module.exports');
  vm.runInContext(`${src.slice(0, cut)}; this.__courseCover = courseCover;`, sandbox, { filename: OBJ_PATH });
  const cover = sandbox.__courseCover;
  assert(typeof cover === 'function', 'courseCover 未在沙箱中定义');
  assert(cover({ cover_images: [{ url: 'https://a/b.jpg' }] }) === 'https://a/b.jpg', 'url 对象形状取错');
  assert(cover({ cover_images: ['cloud://env/a.jpg'] }) === 'cloud://env/a.jpg', '裸字符串形状取错');
  assert(cover({ cover_images: [{ fileID: 'cloud://env/a.jpg' }] }) === 'cloud://env/a.jpg', 'fileID 形状取错');
  assert(cover({ cover_images: [] }) === '', '空数组应返回空串');
  assert(cover({}) === '', '缺字段应返回空串');
});

await check('records.vue 具备三列统计、日历徽标、查看全部与首帧缓存且脚本语法合法', () => {
  const vue = readFileSync(RECORDS_VUE, 'utf8');
  assert(vue.includes('stats-three') && vue.includes('连续打卡'), '缺少三列统计与连续打卡');
  assert(vue.includes('查看全部') && vue.includes('toggleShowAll'), '缺少查看全部交互');
  assert(vue.includes('readStatsCache(\'records\', store.userInfo?._id)'), '缺少 records 首帧缓存');
  assert(vue.includes('checkin-bar') && vue.includes('完成今日打卡'), '缺少底部固定打卡栏');
  assert(!vue.includes('.date-cell.today.check-mark'), '旧版错误 CSS 选择器残留');
  checkVueScriptSyntax(RECORDS_VUE);
});

await check('home.vue 具备今日训练计划进度条、教练徽章、交互活跃图与首帧缓存且脚本语法合法', () => {
  const vue = readFileSync(HOME_VUE, 'utf8');
  assert(vue.includes('今日训练 · 第 {{ todayPlanDay }} 天'), '缺少今日训练天数提示');
  assert(vue.includes('本周计划') && vue.includes('planProgress'), '缺少本周计划进度条');
  assert(vue.includes('ActiveSessionBar'), '缺少进行中训练悬浮恢复条');
  assert(vue.includes('onSelectBar') && vue.includes('activeBarCaption'), '缺少活跃柱状图点击交互');
  assert(vue.includes('readStatsCache(\'home\', store.userInfo?._id)'), '缺少 home 首帧缓存');
  checkVueScriptSyntax(HOME_VUE);
});

console.log('第 3 次作业专项优化自检：');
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
