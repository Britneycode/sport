// 周目标达成消息的触发条件：必须用「达到或超过」而不是「恰好等于」。
//
// 背景：finishTraining 里写的是
//   if (weeklyRecords.length === goal.weeklyTarget)
// 一旦用户本周训练次数超过目标（目标 5 次、实际练到 6 次），
// 条件永远不成立 ⇒ 那周永远不会收到「目标已达成」通知。
// 而「超出目标」恰恰是最常见的情况。
//
// 用法：node scripts/check-goal-message.mjs   （退出码 1 = 触发条件不对）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OBJ_PATH = join(ROOT, '运动健身', 'uniCloud-aliyun', 'cloudfunctions', 'sport-user', 'index.obj.js');
const src = readFileSync(OBJ_PATH, 'utf8');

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

// 模拟这段判断：给定本周次数与目标，是否应触发「已达成」
// 这里直接求值源码里的表达式，确保测的是真实实现。
const shouldFireOf = (expr, weeklyCount, target) => {
  // eslint-disable-next-line no-new-func
  const fn = new Function('weeklyRecords', 'goal', `return (${expr})`);
  return fn({ length: weeklyCount }, { weeklyTarget: target });
};

check('触发条件用的是 >=，不是 ===（超出目标也要发）', () => {
  const m = src.match(/if \((\w+\.length)\s*(>=|===)\s*goal\.weeklyTarget\)/);
  assert(m, '找不到目标达成判断语句');
  assert(m[2] === '>=', `判断运算符是 ${m[2]}，应为 >=（超过目标就永远不触发）`);
});

check('恰好达到目标：触发', () => {
  const m = src.match(/if \((weeklyRecords\.length\s*(?:>=|===)\s*goal\.weeklyTarget)\)/);
  assert(m, '找不到判断表达式');
  assert(shouldFireOf(m[1], 5, 5) === true, '恰好 5/5 应当触发');
});

check('超过目标：也要触发（旧写法在这里失效）', () => {
  const m = src.match(/if \((weeklyRecords\.length\s*(?:>=|===)\s*goal\.weeklyTarget)\)/);
  assert(m, '找不到判断表达式');
  assert(shouldFireOf(m[1], 6, 5) === true, '6/5 应当触发，否则超过目标反而收不到通知');
  assert(shouldFireOf(m[1], 12, 5) === true, '12/5 应当触发');
});

check('未达目标：不触发', () => {
  const m = src.match(/if \((weeklyRecords\.length\s*(?:>=|===)\s*goal\.weeklyTarget)\)/);
  assert(m, '找不到判断表达式');
  assert(shouldFireOf(m[1], 4, 5) === false, '4/5 不应当触发');
  assert(shouldFireOf(m[1], 0, 5) === false, '0/5 不应当触发');
});

check('去重仍按 period_key 生效（每周最多一条）', () => {
  assert(
    /period_key: periodKey/.test(src) && /month|periodKey/.test(src),
    'goal 消息没有带 period_key，无法按周去重',
  );
  assert(
    /\.where\(\{ user_id: uid, type: 'goal', period_key: periodKey \}\)/.test(src),
    '缺少 goal 消息的重复检查',
  );
});

check('goal 消息的 period_key 与 weekStart 一致（跨周不复用）', () => {
  assert(/const periodKey = dateKey\(weekStart\)/.test(src), 'periodKey 没有基于 weekStart 生成');
});

console.log('周目标达成消息自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\n周目标达成消息检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\n周目标达成消息检查通过');
