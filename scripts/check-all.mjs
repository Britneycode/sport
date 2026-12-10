// 一条命令跑完本项目的全部静态检查。改完代码跑这个，别逐个手敲。
// 用法：node scripts/check-all.mjs   （退出码 1 = 有检查失败）
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const CHECKS = [
  { name: '两端 schema 一致 + 写权限 + 云对象白名单', script: 'check-schema-sync.mjs' },
  { name: 'schema 同步不冲掉未提交字段', script: 'check-schema-sync-safety.mjs' },
  { name: '课程分类不写死', script: 'check-hardcode.mjs' },
  { name: 'sport-course 云对象行为', script: 'check-cloud-object.mjs' },
  { name: 'sport-user token 续期', script: 'check-token-refresh.mjs' },
  { name: '训练时长/消耗边界', script: 'check-training-limits.mjs' },
  { name: '周目标达成消息触发', script: 'check-goal-message.mjs' },
  { name: '个人中心显示名判断 + 页面接线', script: 'check-display-name.mjs' },
  { name: '训练动作视频链路', script: 'check-lesson-video.mjs' },
  { name: '动作消耗按 PDF 口径折算', script: 'check-lesson-calories.mjs' },
  { name: '统计首帧缓存（切页不闪 0）', script: 'check-stats-cache.mjs' },
  { name: '课程后台增强（记录页/重排/下拉）', script: 'check-course-admin.mjs' },
  { name: '后台搜索/筛选条件安全', script: 'check-admin-query-safety.mjs' },
  { name: 'Vue script 段语法', script: 'check-vue.mjs' },
  { name: '组合式函数返回值与调用点一致', script: 'check-composable-returns.mjs' },
  { name: 'onShow 必须走节流', script: 'check-onshow-throttle.mjs' },
  { name: '第 3 次作业专项优化', script: 'check-assignment3.mjs' },
  { name: 'sport-ai 云对象与接线', script: 'check-sport-ai.mjs' },
  { name: 'onShow 拉取节流（配额保护）', script: 'check-fetch-throttle.mjs' },
  { name: '期中测试（身高BMI/训练计划CRUD/成就判断）', script: 'check-training-plan.mjs' },
];

let failed = 0;

for (const { name, script } of CHECKS) {
  process.stdout.write(`\n▸ ${name} ... `);
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', script)], {
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (r.status === 0) {
    console.log('通过');
    const out = (r.stdout || '').trim();
    if (out) console.log(`  ${out}`);
  } else {
    failed += 1;
    console.log('失败');
    const detail = `${r.stdout || ''}${r.stderr || ''}`.trim();
    if (detail) console.log(detail.replace(/^/gm, '  '));
  }
}

if (failed) {
  console.error(`\n${failed} 项检查失败`);
  process.exit(1);
}
console.log('\n全部检查通过');
