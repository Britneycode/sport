// PDF 15 第 1 项：消耗卡路里要按「看过的动作」累加，不是按挂机时长估算。
//
// 背景：finishTraining 原来是
//   calories = plannedCalories * 实际分钟 / 计划分钟
// 用户开着页面不动也能攒消耗，而 PDF 的口径是
//   单个动作消耗 = 动作时长 / 课程时长 * 课程消耗
// 看完一个动作视频就把这一份加进去。
//
// 断言打的是云对象里的真实 lessonCaloriesOf，不是复制一份实现。
// 用法：node scripts/check-lesson-calories.mjs   （退出码 1 = 折算不对）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OBJ_PATH = join(ROOT, '运动健身', 'uniCloud-aliyun', 'cloudfunctions', 'sport-user', 'index.obj.js');
const SCHEMA_PATH = join(ROOT, '运动健身', 'uniCloud-aliyun', 'database', 'sport-training-records.schema.json');
const DETAIL_VUE = join(ROOT, '运动健身', 'pages', 'course-detail', 'course-detail.vue');

const errors = [];
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const results = [];
const check = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, msg: e.message });
  }
};

const src = readFileSync(OBJ_PATH, 'utf8');

const loadObject = () => {
  const sandbox = {
    uniCloud: {
      database: () => ({
        command: {
          aggregate: { sum: () => 0 },
          in: (v) => v,
          nin: (v) => ({ $nin: v }),
          gte: (v) => ({ and: () => ({ gte: v }) }),
          lt: (v) => ({ lt: v }),
        },
        collection: () => {
          const chain = {
            where: () => chain,
            doc: () => chain,
            field: () => chain,
            orderBy: () => chain,
            limit: () => chain,
            aggregate: () => chain,
            match: () => chain,
            group: () => chain,
            async get() { return { data: [] }; },
            async count() { return { total: 0 }; },
            async end() { return { data: [] }; },
          };
          return chain;
        },
      }),
    },
    require: (name) => {
      if (name === 'uni-id-common') return { createInstance: () => ({}) };
      throw new Error(`unexpected require: ${name}`);
    },
    module: { exports: {} },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: OBJ_PATH });

  // 纯函数没挂在 module.exports 上（避免多出可被远程调用的成员），
  // 从源码里单独求值 —— 打的仍是同一份实现。
  const pick = (name) => {
    const hit = src.match(new RegExp(`function ${name}\\s*\\([\\s\\S]*?\\n\\}`));
    if (!hit) throw new Error(`源码里找不到 ${name}`);
    return vm.runInContext(`(${hit[0]})`, sandbox);
  };
  return { lessonCaloriesOf: pick('lessonCaloriesOf') };
};

let lessonCaloriesOf;
try {
  lessonCaloriesOf = loadObject().lessonCaloriesOf;
} catch (e) {
  console.error('加载云对象失败：', e.message);
  process.exit(1);
}

check('能取到源码里的 lessonCaloriesOf（测试打真实现）', () => {
  assert(typeof lessonCaloriesOf === 'function', '取不到 lessonCaloriesOf');
});

check('PDF 公式：动作时长 / 课程时长 * 课程消耗', () => {
  // 课程 30 分钟 300 千卡，一个 90 秒的动作 = 300 * 90 / 1800 = 15
  assert(lessonCaloriesOf(90, 30, 300) === 15, `期望 15，实际 ${lessonCaloriesOf(90, 30, 300)}`);
  // 全部动作时长加起来等于课程时长时，总和应等于课程消耗
  const total = lessonCaloriesOf(600, 30, 300) + lessonCaloriesOf(1200, 30, 300);
  assert(total === 300, `期望 300，实际 ${total}`);
});

check('课程没填时长 / 消耗时不写 NaN、不写 Infinity', () => {
  for (const bad of [lessonCaloriesOf(90, 0, 300), lessonCaloriesOf(90, 30, 0), lessonCaloriesOf(90, undefined, undefined)]) {
    assert(Number.isFinite(bad) && bad === 0, `期望 0，实际 ${bad}`);
  }
});

check('动作时长为 0 / 负数 / 非数字时记 0（不产生负消耗）', () => {
  for (const bad of [lessonCaloriesOf(0, 30, 300), lessonCaloriesOf(-60, 30, 300), lessonCaloriesOf('abc', 30, 300)]) {
    assert(bad === 0, `期望 0，实际 ${bad}`);
  }
});

check('结果是整数（schema 里 calories 是 int，小数会被云端拒写）', () => {
  const v = lessonCaloriesOf(37, 22, 133);
  assert(Number.isInteger(v), `期望整数，实际 ${v}`);
});

check('finishTraining 有动作明细就按明细累加，不是按时长估算', () => {
  assert(
    /lessonLogs\.reduce\(\(sum, item\) => sum \+ \(Number\(item\.calories\) \|\| 0\), 0\)/.test(src),
    'finishTraining 没有按 lesson_logs 累加消耗',
  );
  // 老写法（唯一口径是时长比例）必须还在「没有动作」的分支里，不能当主逻辑
  assert(
    /lessonLogs\.length\s*\n?\s*\?/.test(src) || /lessonLogs\.length \?/.test(src),
    '没有区分「有动作明细」与「没动作明细」两条路',
  );
});

check('logLesson 导出为云对象可调用方法（前端能记动作）', () => {
  assert(/async logLesson\(recordId, index\)/.test(src), '云对象没有 logLesson 方法');
  // 时长必须取自课程配置，不能听客户端传 —— 否则随便传个数字就能刷消耗
  assert(
    /const seconds = Math\.max\(0, Math\.round\(Number\(lesson\.duration\) \|\| 0\)\)/.test(src),
    'logLesson 的动作时长不是从课程 lessons 里取的',
  );
});

check('同一动作重复计数只留一条（回看不多算卡路里）', () => {
  assert(
    /filter\(item => Number\(item\.index\) !== position\)/.test(src),
    'logLesson 没有按序号去重，回看视频会重复累计消耗',
  );
});

check('训练结束后不能再补记动作', () => {
  assert(
    /record\.status !== 'in_progress'\) fail\('该训练已结束/.test(src),
    'logLesson 没有校验训练状态，结束后仍能刷消耗',
  );
});

check('schema 有 lesson_logs 字段（云端不拒写）', () => {
  const raw = readFileSync(SCHEMA_PATH, 'utf8');
  assert(/"lesson_logs"\s*:\s*\{/.test(raw), 'schema 缺 lesson_logs 字段');
  assert(/"index"\s*:\s*\{/.test(raw) && /"calories"\s*:\s*\{/.test(raw), 'lesson_logs 的 item 结构不完整');
});

check('昵称快照为空时兜底「微信用户」，后台不会显示成 -（PDF 15 第 2 节）', () => {
  assert(
    /return name \|\| '微信用户'/.test(src),
    'nicknameOf 空昵称仍返回空串，后台那一列会显示「-」，看起来像没写进去',
  );
  // 个人中心的兜底必须一致，否则同一个用户在两个地方叫法不同
  assert(
    /return \{ text: '微信用户', canSetNickname: true \}/.test(
      readFileSync(join(ROOT, '运动健身', 'common', 'display-name.js'), 'utf8'),
    ),
    '个人中心的空昵称兜底不是「微信用户」，两处口径不一致',
  );
});

check('小程序端视频播完真的调了 logLesson（不是只写了个方法）', () => {
  const vue = readFileSync(DETAIL_VUE, 'utf8');
  assert(/@ended="onLessonEnded"/.test(vue), 'video 没有绑 @ended，看完视频不会记动作');
  assert(/userApi\.logLesson\(/.test(vue), 'onLessonEnded 没有调用 logLesson');
  assert(/lessonCaloriesMap\.value = state\.activeRecord\?\.lessonCalories/.test(vue), '训练中切走再回来没有恢复已看动作');
});

console.log('动作消耗折算自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\n动作消耗折算检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\n动作消耗折算检查通过');
