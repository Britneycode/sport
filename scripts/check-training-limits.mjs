// 训练时长/消耗的边界：单次训练必须有上限，否则「开了没关」会污染统计。
//
// 背景：finishTraining 原来写 Math.max(1, Math.ceil(...)) —— 只有下限没有上限。
// 用户上午开始训练、晚上才点结束 ⇒ 记 720 分钟，直接毁掉月统计、等级与经验值。
//
// 断言打的是云对象真实导出的 trainMinutesOf，不是复制一份实现。
// 用法：node scripts/check-training-limits.mjs   （退出码 1 = 边界不对）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OBJ_PATH = join(ROOT, '运动健身', 'uniCloud-aliyun', 'cloudfunctions', 'sport-user', 'index.obj.js');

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
  const src = readFileSync(OBJ_PATH, 'utf8');
  vm.runInContext(src, sandbox, { filename: OBJ_PATH });

  // 纯函数不在 module.exports 上（避免给云对象增加可被远程调用的成员），
  // 这里从源码里单独求值出真实实现 —— 仍然打的是同一份代码，不是复制。
  const pick = (name) => {
    const re = new RegExp(`function ${name}\\s*\\([\\s\\S]*?\\n\\}`);
    const hit = src.match(re);
    if (!hit) throw new Error(`源码里找不到 ${name}`);
    return vm.runInContext(`(${hit[0].replace(/^function /, 'function ')})`, sandbox);
  };
  const constOf = (name) => {
    const hit = src.match(new RegExp(`const ${name}\\s*=\\s*([^\\n]+)`));
    if (!hit) throw new Error(`源码里找不到 ${name}`);
    return vm.runInContext(`(${hit[1]})`, sandbox);
  };

  return {
    exports: sandbox.module.exports,
    trainMinutesOf: pick('trainMinutesOf'),
    MAX_TRAIN_MINUTES: constOf('MAX_TRAIN_MINUTES'),
  };
};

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

const mod = loadObject();
const T = { trainMinutesOf: mod.trainMinutesOf, MAX_TRAIN_MINUTES: mod.MAX_TRAIN_MINUTES };
const MIN = 60 * 1000;

check('能取到源码里的 trainMinutesOf（测试打真实现）', () => {
  assert(typeof T.trainMinutesOf === 'function', '取不到 trainMinutesOf');
});

check('纯函数没有挂在云对象导出上（避免多出可远程调用的成员）', () => {
  const keys = Object.keys(mod.exports);
  assert(!keys.includes('__testables'), `module.exports 上出现了 __testables：${keys.join(',')}`);
  assert(
    keys.every((k) => k === '_before' || k === '_after' || typeof mod.exports[k] === 'function'),
    `module.exports 上混入了非方法成员：${keys.filter((k) => typeof mod.exports[k] !== 'function').join(',')}`,
  );
});

check('正常训练按实际分钟记（30 分钟就是 30）', () => {
  const start = Date.now() - 30 * MIN;
  assert(T.trainMinutesOf(start) === 30, `实际 ${T.trainMinutesOf(start)}`);
});

check('刚开始就结束：至少 1 分钟（不会算出 0）', () => {
  const start = Date.now() - 1000; // 1 秒
  assert(T.trainMinutesOf(start) === 1, `实际 ${T.trainMinutesOf(start)}`);
});

check('忘关一晚（12 小时）被上限截断，不会记 720 分钟', () => {
  const start = Date.now() - 720 * MIN;
  const m = T.trainMinutesOf(start);
  assert(m === T.MAX_TRAIN_MINUTES, `期望 ${T.MAX_TRAIN_MINUTES}，实际 ${m}`);
});

check('忘关一周也不会突破上限', () => {
  const start = Date.now() - 7 * 24 * 60 * MIN;
  assert(T.trainMinutesOf(start) === T.MAX_TRAIN_MINUTES, '上限没生效');
});

check('上限值与课程 schema 的 maximum 一致（600 分钟）', () => {
  assert(T.MAX_TRAIN_MINUTES === 600, `MAX_TRAIN_MINUTES = ${T.MAX_TRAIN_MINUTES}`);
});

check('finishTraining 真的走了 trainMinutesOf（不是留着旧写法）', () => {
  const src = readFileSync(OBJ_PATH, 'utf8');
  // 旧写法特征：Math.ceil((now - toMillis(...)) / 60000) 直接当 elapsedMinutes
  const legacy = /const elapsedMinutes = Math\.max\(1, Math\.ceil\(/;
  assert(!legacy.test(src), 'finishTraining 仍用 Math.max(1, Math.ceil(...))，上限未接入');
  assert(/const elapsedMinutes = trainMinutesOf\(/.test(src), 'finishTraining 没有调用 trainMinutesOf');
});

check('started_at 是字符串时也能算（兼容 BSON 日期被读成字符串）', () => {
  // 用 44.5 分钟起算：ceil 会得到 45，测试执行耗时不会把它推到 46
  const start = new Date(Date.now() - 44.5 * MIN).toISOString();
  const m = T.trainMinutesOf(start);
  assert(m === 45, `实际 ${m}（期望 45）`);
});

console.log('训练时长边界自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\n训练时长边界检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\n训练时长边界检查通过');
