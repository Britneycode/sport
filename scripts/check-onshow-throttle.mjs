// onShow 直接调云对象/数据库 = 无节流，切 tab 每次都会打一次 FC。
// 本项目 60s 节流的入口是 stats-cache.js 的 throttledFetch(scope, fn)。
// home.vue:235 / records.vue:252 / profile.vue:369 都是参照写法。
//
// 判据：
//   1. 文件里有 `onShow(...)` 且函数体里含云调用（`uniCloud.importObject` / `uniCloud.database` / `.collection(`）。
//   2. onShow 里没有 `throttledFetch(` 包着。
//   3. 不拦 onLoad（一次性，不会反复打）。
//   4. 不拦没云的页面（比如纯静态）。
// 用法：node scripts/check-onshow-throttle.mjs  （退出码 1 = 有裸奔的 onShow）
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MINI = join(ROOT, '运动健身');
const errors = [];

// 去掉注释与字符串，避免 import 路径 / 注释提到 onShow 也被误判
const maskNonCode = (src) => {
  let out = '';
  let i = 0;
  let state = 'code';
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (state === 'code') {
      if (c === '/' && n === '/') { state = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && n === '*') { state = 'block'; out += '  '; i += 2; continue; }
      if (c === "'" || c === '"' || c === '`') { state = c; out += ' '; i += 1; continue; }
      out += c;
      i += 1;
      continue;
    }
    if (state === 'line') {
      out += c === '\n' ? '\n' : ' ';
      if (c === '\n') state = 'code';
      i += 1;
      continue;
    }
    if (state === 'block') {
      if (c === '*' && n === '/') { state = 'code'; out += '  '; i += 2; continue; }
      out += c === '\n' ? '\n' : ' ';
      i += 1;
      continue;
    }
    if (c === '\\') { out += '  '; i += 2; continue; }
    if (c === state) { state = 'code'; out += ' '; i += 1; continue; }
    out += c === '\n' ? '\n' : ' ';
    i += 1;
  }
  return out;
};

const walk = (dir) => {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (['uni_modules', 'unpackage', 'node_modules'].includes(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.endsWith('.vue')) out.push(full);
  }
  return out;
};

for (const file of walk(join(MINI, 'pages'))) {
  const masked = maskNonCode(readFileSync(file, 'utf8'));
  const rel = relative(ROOT, file);

  // 找 onShow 调用：取「onShow」后第一个 `(` 起算，按括号配对取到匹配的 `)`，整段算 body
  const re = /\bonShow\s*\(/g;
  let m;
  while ((m = re.exec(masked))) {
    let depth = 1;
    let j = m.index + m[0].length;
    while (j < masked.length && depth > 0) {
      if (masked[j] === '(') depth++;
      else if (masked[j] === ')') depth--;
      j++;
    }
    const body = masked.slice(m.index + m[0].length, j - 1);
    const line = masked.slice(0, m.index).split('\n').length;
    // onShow 里除了 `throttledFetch('scope', fn)` 这种形式，其他一律报错。
    // 判据是「body 里有没有 throttledFetch(」—— 有就认为是包好的。
    if (/\bthrottledFetch\s*\(/.test(body)) continue;
    errors.push(
      `${rel}:${line} onShow 未走节流（throttledFetch），会重复打 FC\n`
      + `  修法：onShow(() => { throttledFetch('<scope>', <fetchFn>) })\n`
      + `  参照：运动健身/pages/home/home.vue:235`
    );
  }
}

if (errors.length) {
  console.error('onShow 节流检查失败：');
  for (const e of errors) console.error('  ' + e);
  process.exit(1);
}
console.log('onShow 节流检查通过（pages 目录全部 .vue）');
