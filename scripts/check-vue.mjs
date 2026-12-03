// 抽 .vue 的 <script> 段做 node --check。uni-app 没有构建链，语法错误只能靠
// HBuilderX 编译时才发现；这个脚本让 Agent 在命令行就能自查。
// 用法：node scripts/check-vue.mjs   （退出码 1 = 有语法错误）
import { readFileSync, readdirSync, statSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// 只查本项目自己写的页面；uni_modules / unpackage 是第三方或构建产物
const SCAN_DIRS = [
  join(ROOT, '运动健身', 'pages'),
  join(ROOT, 'AI运动健身管理后台', 'pages', 'sport-course'),
  join(ROOT, 'AI运动健身管理后台', 'pages', 'sport-category'),
  join(ROOT, 'AI运动健身管理后台', 'pages', 'sport-records'),
];

const SKIP_DIRS = new Set(['node_modules', 'unpackage', 'uni_modules', '.git']);

const walk = (dir) => {
  const out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith('.vue')) out.push(full);
  }
  return out;
};

const errors = [];
let checked = 0;

for (const dir of SCAN_DIRS) {
  for (const file of walk(dir)) {
    const rel = relative(ROOT, file).replace(/\\/g, '/');
    const src = readFileSync(file, 'utf8');
    // 取最后一个 <script> 块：<script setup> 与普通 <script> 可能同时存在
    const blocks = [...src.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
    if (!blocks.length) continue;

    for (const [i, block] of blocks.entries()) {
      const code = block[1];
      // <script setup> 里的 import 是合法的 ES 模块；存成 .mjs 让 node 按模块解析
      const tmp = join(tmpdir(), `vuecheck-${process.pid}-${checked}-${i}.mjs`);
      writeFileSync(tmp, code, 'utf8');
      try {
        execFileSync(process.execPath, ['--check', tmp], { stdio: 'pipe' });
        checked += 1;
      } catch (e) {
        const msg = (e.stderr || '').toString().split('\n').slice(0, 4).join('\n');
        errors.push(
          [
            `${rel} 第 ${i + 1} 个 <script> 块语法错误`,
            msg.replace(/^/gm, '    '),
            `  修法：改完再跑一次 node scripts/check-vue.mjs`,
          ].join('\n'),
        );
      } finally {
        try {
          unlinkSync(tmp);
        } catch {}
      }
    }
  }
}

if (errors.length) {
  console.error('Vue script 段语法检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log(`Vue script 段语法检查通过（${checked} 个 script 块）`);
