// 组合式函数（useXxx）的返回字段与页面里 session.xxx 用法必须对得上。
//
// 背景：course-detail.vue 曾经写 `session.allDone.value`，而 useWorkoutSession() 的返回值里
// 没有 allDone（它是 handleEnded() 的返回对象）。这类错误编译期不报、只在运行时播完视频时
// 抛 TypeError，动作记账的兜底分支永远走不到。
//
// 判据：解析出工厂函数 return { ... } 里的键，再扫所有调用点的成员访问，逐个核对。
// 用法：node scripts/check-composable-returns.mjs   （退出码 1 = 用到了不存在的字段）
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MINI = join(ROOT, '运动健身');
const SKIP_DIRS = new Set(['uni_modules', 'unpackage', 'node_modules', '.git']);

const errors = [];

const walk = (dir) => {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(vue|js)$/.test(name)) out.push(full);
  }
  return out;
};

// 从 `return {\n  key,\n  key2: x\n}` 里取键名：按括号配对取到最后一个 `return {`，
// 直到与之匹配的 `}`（不再靠缩进猜，单行 `return { x }` 也能认）。
const returnKeysOf = (src, exportName) => {
  const start = src.indexOf(`export function ${exportName}`);
  if (start < 0) return null;
  const tail = src.slice(start);
  const matches = [...tail.matchAll(/\breturn\s*\{/g)];
  if (!matches.length) return null;
  const last = matches[matches.length - 1];
  let depth = 1;
  let j = last.index + last[0].length;
  while (j < tail.length && depth > 0) {
    if (tail[j] === '{') depth++;
    else if (tail[j] === '}') depth--;
    j++;
  }
  const body = tail.slice(last.index + last[0].length, j - 1);
  const keys = new Set();
  // 键后面可以跟逗号、冒号、换行或 `}` 结束；跨行的 `key: () => {...}` 也能认
  for (const m of body.matchAll(/(?:^|[,\n])\s*([A-Za-z_$][\w$]*)\s*(?=[,:}\n]|$)/g)) {
    keys.add(m[1]);
  }
  return keys;
};

// 去掉注释与字符串内容：否则会命中 `import ... '@/common/x.js'` 和注释里提到的 session.xxx
// 长度保持不变（用空格替换），这样报错行号仍然对得上原文件。
const maskNonCode = (src) => {
  let out = '';
  let i = 0;
  let state = 'code'; // code | line | block | sq | dq | tpl
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (state === 'code') {
      if (c === '/' && n === '/') { state = 'line'; out += '  '; i += 2; continue; }
      if (c === '/' && n === '*') { state = 'block'; out += '  '; i += 2; continue; }
      if (c === "'") { state = 'sq'; out += ' '; i += 1; continue; }
      if (c === '"') { state = 'dq'; out += ' '; i += 1; continue; }
      if (c === '`') { state = 'tpl'; out += ' '; i += 1; continue; }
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
    // 字符串内部：保留换行，其余抹成空格
    if (c === '\\') { out += '  '; i += 2; continue; }
    if ((state === 'sq' && c === "'") || (state === 'dq' && c === '"') || (state === 'tpl' && c === '`')) {
      state = 'code';
      out += ' ';
      i += 1;
      continue;
    }
    out += c === '\n' ? '\n' : ' ';
    i += 1;
  }
  return out;
};

// 找所有 useXxx( 的调用点，拿到变量名 → 工厂名
const usagesOf = (src) => {
  const out = [];
  const re = /const\s+([A-Za-z_$][\w$]*)\s*=\s*(use[A-Z]\w*)\s*\(/g;
  let m;
  while ((m = re.exec(src))) out.push({ varName: m[1], factory: m[2] });
  return out;
};

const files = walk(MINI);
const factoryKeys = new Map();

// 第一遍：收集所有 common/ 下导出的组合式函数返回字段
for (const file of files) {
  if (!file.includes(`${join('运动健身', 'common')}`) && !file.includes('common' + '\\')) continue;
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/export function (use[A-Z]\w*)/g)) {
    const keys = returnKeysOf(src, m[1]);
    if (keys) factoryKeys.set(m[1], { keys, file: relative(ROOT, file) });
  }
}

if (!factoryKeys.size) errors.push('没有解析到任何组合式函数的返回值，检查脚本本身可能失效了');

// 第二遍：核对每个调用点用到的成员
for (const file of files) {
  const masked = maskNonCode(readFileSync(file, 'utf8'));
  for (const { varName, factory } of usagesOf(masked)) {
    const meta = factoryKeys.get(factory);
    if (!meta) continue; // 外部/未解析的工厂不判
    const re = new RegExp(`\\b${varName}\\.([A-Za-z_$][\\w$]*)\\b`, 'g');
    const seen = new Map(); // key -> 首次出现的行号
    let m;
    while ((m = re.exec(masked))) {
      if (!seen.has(m[1])) seen.set(m[1], masked.slice(0, m.index).split('\n').length);
    }
    for (const [key, line] of seen) {
      if (meta.keys.has(key)) continue;
      errors.push(
        `${relative(ROOT, file)}:${line} 用了 ${varName}.${key}，但 ${factory}() 的返回值里没有这个字段`
          + `（现有：${[...meta.keys].join(', ')}）`
      );
    }
  }
}

if (errors.length) {
  console.error('组合式函数返回值检查失败：');
  for (const e of errors) console.error('  ' + e);
  process.exit(1);
}
console.log(
  `组合式函数返回值检查通过（${factoryKeys.size} 个工厂：`
    + `${[...factoryKeys.keys()].join(', ')}）`
);
