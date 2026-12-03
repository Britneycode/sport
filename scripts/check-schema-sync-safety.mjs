// sync-schema-permission 的安全性回归：它不能冲掉工作树里「比 HEAD 新」的字段。
//
// 背景：restoreAdminCourse() 在「字段集已完整」分支曾 `return original`（git HEAD 原文），
// 而主流程拿去写文件的是返回值 ⇒ 手写但未提交的字段（如 lessons.video）被静默覆盖。
//
// 做法：在临时目录造一个真实 git 仓库，HEAD 里没有探针字段，工作树里塞进去但不提交，
// 然后跑同步脚本，确认探针还被保留。真工作树全程只读。
//
// 用法：node scripts/check-schema-sync-safety.mjs   （退出码 1 = 会丢未提交改动）
import { readFileSync, writeFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARK = '__uncommitted_probe__';
const STRIP = /^\s*\/\/.*$/gm;
const REL = [
  'AI运动健身管理后台/uniCloud-aliyun/database/sport-course.schema.json',
  '运动健身/uniCloud-aliyun/database/sport-course.schema.json',
];

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, stdio: 'pipe', encoding: 'utf8' });

let failed = false;
let tmp = '';

try {
  tmp = mkdtempSync(join(tmpdir(), 'schema-sync-'));
  mkdirSync(join(tmp, 'scripts'), { recursive: true });
  cpSync(join(ROOT, 'scripts', 'sync-schema-permission.mjs'), join(tmp, 'scripts', 'sync-schema-permission.mjs'));

  // 1) 先复制「干净」版本并提交成 HEAD（此时工作树里没有探针）。
  //    同步脚本会遍历全部 sport-* 表，所以两端 database 下所有 sport-*.schema.json 都要带上。
  const sides = [
    'AI运动健身管理后台/uniCloud-aliyun/database',
    '运动健身/uniCloud-aliyun/database',
  ];
  for (const side of sides) {
    const srcDir = join(ROOT, side);
    const destDir = join(tmp, side);
    mkdirSync(destDir, { recursive: true });
    for (const file of readdirSync(srcDir)) {
      if (/^sport-.*\.schema\.json$/.test(file)) cpSync(join(srcDir, file), join(destDir, file));
    }
  }
  git(tmp, 'init', '-q');
  git(tmp, '-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '-A');
  git(tmp, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'base');

  // 2) 工作树里插入一个 HEAD 没有的字段（模拟「写好了但还没提交」）
  for (const rel of REL) {
    const p = join(tmp, rel);
    const s = readFileSync(p, 'utf8');
    const anchor = '"properties": {';
    const idx = s.indexOf(anchor);
    if (idx < 0) throw new Error(`${rel} 找不到 properties`);
    const next = `${s.slice(0, idx + anchor.length)}\n\t\t"${MARK}": {"bsonType": "string", "title": "probe"},${s.slice(idx + anchor.length)}`;
    JSON.parse(next.replace(STRIP, ''));
    writeFileSync(p, next, 'utf8');
  }

  // 3) 跑同步（副本是完整的 git 仓库，restoreAdminCourse 能正常拿到 HEAD）
  execFileSync('node', [join(tmp, 'scripts', 'sync-schema-permission.mjs')], { cwd: tmp, stdio: 'pipe' });

  // 4) 探针必须还在 —— 旧写法会被 HEAD 原文覆盖掉
  for (const rel of REL) {
    if (!readFileSync(join(tmp, rel), 'utf8').includes(MARK)) {
      console.error(`✗ ${rel}: 同步脚本冲掉了工作树里未提交的字段`);
      failed = true;
    }
  }
} catch (e) {
  console.error(`✗ schema 同步安全性检查异常：${e.message}`);
  failed = true;
} finally {
  if (tmp) rmSync(tmp, { recursive: true, force: true });
}

if (failed) {
  console.error('\n修法：sync-schema-permission.mjs 的 restoreAdminCourse() 在「无需恢复」分支必须返回当前工作树内容（raw），不能返回 git HEAD 原文');
  process.exit(1);
}
console.log('schema 同步安全性检查通过（不会覆盖工作树里未提交的字段）');
