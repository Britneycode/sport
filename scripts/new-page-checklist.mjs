// 新页面接线核对清单：输入页面路径，自动核对所有「容易忘」的接线点。
//
// 背景：新增页面时，pages.json 注册、云对象方法白名单、schema 同步、tabBar、
// 登录拦截这些点分散在不同文件里，review 全靠人记。本脚本把「这类错误」
// 固化成命令：一条跑完，缺哪项直接报出来。
//
// 用法：node scripts/new-page-checklist.mjs pages/training-plan/training-plan
//       （退出码 1 = 有缺失；0 = 全部接好）
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MINI = join(ROOT, '运动健身');
const ADMIN = join(ROOT, 'AI运动健身管理后台');

const errors = [];
const warnings = [];

const stripComments = (raw) =>
  raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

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

const parseJson = (path) => JSON.parse(stripComments(readFileSync(path, 'utf8')));

// ---- 参数解析 ----
const pagePath = process.argv[2];
if (!pagePath || pagePath === '--help' || pagePath === '-h') {
  console.error('用法：node scripts/new-page-checklist.mjs <页面路径，如 pages/training-plan/training-plan>');
  process.exit(2);
}
const pageDir = dirname(pagePath);          // pages/training-plan
const pageFile = `${pagePath.split('/').pop()}.vue`; // training-plan.vue
const vuePath = join(MINI, pageDir, pageFile);

if (!existsSync(vuePath)) {
  console.error(`页面不存在：${relative(ROOT, vuePath)}`);
  process.exit(2);
}

console.log(`核对新页面接线：${pagePath}`);

// ---- 1. pages.json 注册 ----
const pagesJson = parseJson(join(MINI, 'pages.json'));
const registered = (pagesJson.pages || []).some((p) => p.path === pagePath);
if (!registered) {
  errors.push(
    `pages.json 未注册 ${pagePath}\n`
    + `  位置：${relative(ROOT, join(MINI, 'pages.json'))}\n`
    + `  修法：在 pages 数组加 { "path": "${pagePath}", "style": { ... } }`
  );
}

// ---- 2. tabBar（仅当页面属于首页/记录/我的这类 tab 页时才提示） ----
const tabPages = new Set(['pages/home/home', 'pages/courses/courses', 'pages/records/records', 'pages/profile/profile']);
if (tabPages.has(pagePath)) {
  const tabBar = pagesJson.tabBar?.list || [];
  const inTabBar = tabBar.some((t) => t.pagePath === pagePath);
  if (!inTabBar) {
    warnings.push(`${pagePath} 是 tab 页候选，但 pages.json 的 tabBar.list 里没有`);
  }
}

// ---- 3. 登录拦截（uniIdRouter.needLogin） ----
const vueSrc = maskNonCode(readFileSync(vuePath, 'utf8'));
const needsLogin = /store\.userInfo\._id|ensureLogin\s*\(/.test(vueSrc);
const uniIdRouter = pagesJson.uniIdRouter || {};
const needLoginList = uniIdRouter.needLogin || [];
const isLoginProtected = needLoginList.some((p) => pagePath.startsWith(p.replace(/\/$/, '')));
if (needsLogin && !isLoginProtected) {
  errors.push(
    `${pagePath} 里用了 store.userInfo._id / ensureLogin，但 pages.json 的 uniIdRouter.needLogin 没有覆盖它\n`
    + `  位置：${relative(ROOT, join(MINI, 'pages.json'))}\n`
    + `  后果：未登录用户能进页面，读到空数据或报错\n`
    + `  修法：在 needLogin 数组加 "${pageDir}/" 或 "${pagePath}"`
  );
}

// ---- 4. 云对象方法是否存在 ----
const cloudObjMatch = vueSrc.match(/uniCloud\.importObject\s*\(\s*['"]([\w-]+)['"]/);
if (cloudObjMatch) {
  const cloudName = cloudObjMatch[1]; // sport-user / sport-course / sport-ai
  const cloudPath = join(MINI, 'uniCloud-aliyun', 'cloudfunctions', cloudName, 'index.obj.js');
  if (!existsSync(cloudPath)) {
    errors.push(`云对象不存在：${relative(ROOT, cloudPath)}`);
  } else {
    const cloudSrc = maskNonCode(readFileSync(cloudPath, 'utf8'));
    // 收集页面里所有 userApi.xxx / courseApi.xxx 调用
    const callRe = new RegExp(`\\b(?:userApi|courseApi|aiApi)\\.(\\w+)\\s*\\(`, 'g');
    const calls = new Set();
    let m;
    while ((m = callRe.exec(vueSrc))) calls.add(m[1]);
    // 云对象方法定义：const xxx = async / xxx: async / async xxx(
    const missing = [];
    for (const fn of calls) {
      const patterns = [
        new RegExp(`\\bconst ${fn}\\s*=\\s*(?:async\\s*)?\\(`),
        new RegExp(`\\b${fn}\\s*:\\s*(?:async\\s*)?\\(`),
        new RegExp(`\\basync ${fn}\\s*\\(`),
        new RegExp(`^  ${fn}\\s*\\(`, 'm'), // module.exports 对象方法
      ];
      if (!patterns.some((p) => p.test(cloudSrc))) missing.push(fn);
    }
    if (missing.length) {
      errors.push(
        `${cloudName} 云对象缺方法：${[...missing].join(', ')}\n`
        + `  位置：${relative(ROOT, cloudPath)}\n`
        + `  后果：页面调用会抛「云对象没有该方法」`
      );
    }
  }
}

// ---- 5. onShow 节流 ----
const onShowRe = /\bonShow\s*\(/g;
let m;
while ((m = onShowRe.exec(vueSrc))) {
  let depth = 1;
  let j = m.index + m[0].length;
  while (j < vueSrc.length && depth > 0) {
    if (vueSrc[j] === '(') depth++;
    else if (vueSrc[j] === ')') depth--;
    j++;
  }
  const body = vueSrc.slice(m.index + m[0].length, j - 1);
  if (!/\bthrottledFetch\s*\(/.test(body)) {
    const line = vueSrc.slice(0, m.index).split('\n').length;
    errors.push(
      `${relative(ROOT, vuePath)}:${line} onShow 未走节流（throttledFetch）\n`
      + `  修法：onShow(() => { throttledFetch('<scope>', <fetchFn>) })`
    );
  }
}

// ---- 6. schema 引用与权限 ----
const schemaRefs = new Set();
const collRe = /\.collection\s*\(\s*['"]([\w-]+)['"]/g;
while ((m = collRe.exec(vueSrc))) schemaRefs.add(m[1]);
// 云对象里也可能引用集合
if (cloudObjMatch) {
  const cloudPath = join(MINI, 'uniCloud-aliyun', 'cloudfunctions', cloudObjMatch[1], 'index.obj.js');
  if (existsSync(cloudPath)) {
    const cloudSrc = maskNonCode(readFileSync(cloudPath, 'utf8'));
    const collRe2 = /\.collection\s*\(\s*['"]([\w-]+)['"]/g;
    while ((m = collRe2.exec(cloudSrc))) schemaRefs.add(m[1]);
  }
}
for (const table of schemaRefs) {
  if (!table.startsWith('sport-') && !table.startsWith('uni-id-')) continue;
  const schemaPath = join(MINI, 'uniCloud-aliyun', 'database', `${table}.schema.json`);
  if (!existsSync(schemaPath)) {
    errors.push(
      `页面引用了集合 ${table}，但 schema 文件不存在\n`
      + `  位置：${relative(ROOT, schemaPath)}\n`
      + `  后果：云端查询抛 DATABASE_COLLECTION_NOT_EXIST\n`
      + `  修法：右键「上传 DB Schema」`
    );
  }
}

// ---- 7. 提醒（不拦截，只列出来） ----
console.log('\n=== 待 HBuilderX 手工完成 ===');
if (schemaRefs.size) console.log(`- 上传 schema：${[...schemaRefs].filter(t => t.startsWith('sport-')).map(t => `${t}.schema.json`).join('、') || '无'}`);
if (cloudObjMatch) console.log(`- 部署云对象：${cloudObjMatch[1]}`);
console.log('- 微信开发者工具里真机验证页面渲染与交互');

// ---- 汇总 ----
console.log('\n=== 核对结果 ===');
if (errors.length) {
  console.error('❌ 缺失：');
  for (const e of errors) console.error('  ' + e);
}
if (warnings.length) {
  console.warn('⚠️ 提醒：');
  for (const w of warnings) console.warn('  ' + w);
}
if (!errors.length && !warnings.length) {
  console.log('✅ 全部接好（pages.json / 登录拦截 / 云对象方法 / onShow 节流 / schema）');
}
process.exit(errors.length ? 1 : 0);
