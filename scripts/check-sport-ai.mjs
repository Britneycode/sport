// sport-ai 云对象运行时自检：LLM 课程映射不丢 _id、兜底计划确定性、周界计算、首页/详情页接线。
// 用法：node scripts/check-sport-ai.mjs（退出码 1 = 有检查失败）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OBJ_PATH = join(ROOT, '运动健身', 'uniCloud-aliyun', 'cloudfunctions', 'sport-ai', 'index.obj.js');
const HOME_VUE = join(ROOT, '运动健身', 'pages', 'home', 'home.vue');
const DETAIL_VUE = join(ROOT, '运动健身', 'pages', 'course-detail', 'course-detail.vue');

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

// 在 vm 沙箱里跑真源码（截到 module.exports 前），把内部函数掏出来测
const loadInternals = () => {
  const sandbox = {
    module: { exports: {} },
    console,
    process: { env: {} },
    uniCloud: { database: () => ({ collection: () => ({}), command: {} }) },
    require: () => ({}),
  };
  vm.createContext(sandbox);
  const src = readFileSync(OBJ_PATH, 'utf8');
  const cut = src.indexOf('module.exports');
  vm.runInContext(
    `${src.slice(0, cut)}; this.__internals = { weekKeyOf, fallbackPlan, DAYS };`,
    sandbox,
    { filename: OBJ_PATH }
  );
  return sandbox.__internals;
};

await check('fallbackPlan 按周目标生成 7 天、课程 id 真实来自课程库', () => {
  const { fallbackPlan, DAYS } = loadInternals();
  const courses = [
    { _id: 'c1', title: '瑜伽速成' },
    { _id: 'c2', title: '全身燃脂进阶' },
  ];
  const { plan, summary } = fallbackPlan(courses, 3);
  assert(plan.length === 7, `应生成 7 天，实际 ${plan.length}`);
  assert(plan[0].day === DAYS[0] && plan[6].day === DAYS[6], 'day 标签顺序错');
  const active = plan.filter((d) => !d.rest);
  assert(active.length === 3, `目标 3 应有 3 个训练日，实际 ${active.length}`);
  for (const d of active) {
    assert(['c1', 'c2'].includes(d.course_id), `course_id 不在课程库: ${d.course_id}`);
  }
  assert(typeof summary === 'string' && summary.length > 0, '缺 summary');
  // 课程库为空时全部退成休息日，不能编出假课程
  const empty = fallbackPlan([], 5);
  assert(empty.plan.every((d) => d.rest), '课程库为空时应全休息');
});

await check('weekKeyOf 以北京时间周一为界', () => {
  const { weekKeyOf } = loadInternals();
  // 2026-12-07 是周一。北京时间周一 00:30 = UTC 周日 16:30
  assert(weekKeyOf(new Date('2026-12-06T16:30:00Z').getTime()) === '2026-12-07', '周一凌晨应归当周');
  // 北京时间周日 23:30 = UTC 周日 15:30
  assert(weekKeyOf(new Date('2026-12-06T15:30:00Z').getTime()) === '2026-11-30', '周日深夜应归上周');
});

await check('getWeeklyPlan 的 LLM prompt 只带编排必需字段且保留 _id', () => {
  const src = readFileSync(OBJ_PATH, 'utf8');
  const mapBlock = src.match(/const llmCourses = courses\.map\(\(c\) => \(\{([\s\S]*?)\}\)\)/);
  assert(mapBlock, '缺少 llmCourses 字段映射（P1-2 修复缺失）');
  const fields = mapBlock[1];
  assert(fields.includes('_id'), 'llmCourses 丢了 _id，模型没法挑真实 course_id');
  assert(!fields.includes('calories'), 'calories 对编排无用，不应进 prompt');
  // field 里也要显式声明 _id，不依赖运行时默认返回
  const fieldBlock = src.match(/\.field\(\{([^}]*)\}\)/);
  assert(fieldBlock && fieldBlock[1].includes('_id: true'), 'courses 查询 field 未显式声明 _id');
});

await check('首页挂载 AiPlanCard 且 course-detail 接线 reviewWorkout', () => {
  const home = readFileSync(HOME_VUE, 'utf8');
  assert(home.includes("import AiPlanCard from '@/components/ai-plan-card.vue'"), 'home.vue 缺 AiPlanCard import');
  assert(home.includes('<AiPlanCard />'), 'home.vue 模板未挂载 <AiPlanCard />');
  const detail = readFileSync(DETAIL_VUE, 'utf8');
  assert(detail.includes("importObject('sport-ai'"), 'course-detail 缺 sport-ai 云对象');
  assert(detail.includes('reviewWorkout(record.id)'), 'finishTraining 后未拉 reviewWorkout');
  assert(!detail.includes('await aiApi.reviewWorkout'), 'reviewWorkout 应异步拉取，不能阻塞保存反馈');
});

await check('sport-ai package.json 的 uni-id-common 走 file: 本地依赖', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, '运动健身', 'uniCloud-aliyun', 'cloudfunctions', 'sport-ai', 'package.json'), 'utf8'));
  const dep = pkg.dependencies && pkg.dependencies['uni-id-common'];
  assert(typeof dep === 'string' && dep.startsWith('file:'), `uni-id-common 应为 file: 本地路径，实际 ${JSON.stringify(dep)}`);
});

console.log('sport-ai 云对象自检：');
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
