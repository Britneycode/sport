// 后台课程列表的搜索/筛选条件安全：
// ① 用户输入不能当正则原文（输入一个 "(" 会抛 Unterminated group，搜索直接失效）
// ② 不能把输入拼进 clientDB 表达式字符串（queryRe + '.test(' + field + ')'）
// ③ 搜索与列筛选必须合并，不能互相覆盖（筛完再搜，筛选条件会消失）
//
// 用法：node scripts/check-admin-query-safety.mjs   （退出码 1 = 有问题）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LIST = join(ROOT, 'AI运动健身管理后台', 'pages', 'sport-course', 'list.vue');
const VALIDATOR = join(ROOT, 'AI运动健身管理后台', 'js_sdk', 'validator', 'sport-course.js');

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

// ---- 加载 validator（它是 ESM，末尾一行 export {...}，改写成 module.exports 即可）----
const loadValidator = () => {
  const src = readFileSync(VALIDATOR, 'utf8').replace(
    /^export\s+\{([^}]+)\};?\s*$/m,
    'module.exports = {$1};',
  );
  const sandbox = { module: { exports: {} }, console };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: VALIDATOR });
  return sandbox.module.exports;
};

const listSrc = readFileSync(LIST, 'utf8');

// ---- ① 输入不能被当正则原文 ----
check('validator 导出了 escapeRegExp', () => {
  const v = loadValidator();
  assert(typeof v.escapeRegExp === 'function', 'validator 没有导出 escapeRegExp');
});

check('escapeRegExp 能中和正则元字符', () => {
  const { escapeRegExp } = loadValidator();
  // 这是真实会触发的输入：用户搜「深蹲(进阶)」
  const escaped = escapeRegExp('深蹲(进阶)');
  assert(!/[^\\]\(/.test(escaped), `括号没被转义：${escaped}`);
  // 转义后构造正则不抛错
  new RegExp(escaped, 'i');
});

check('filterToWhere 用 ( 做输入不抛错（原来会 Unterminated group）', () => {
  const { filterToWhere } = loadValidator();
  const command = {
    eq: (v) => ({ $eq: v }),
    or: (v) => ({ $or: v }),
    and: (v) => ({ $and: v }),
    gte: (v) => ({ $gte: v }),
    lte: (v) => ({ $lte: v }),
  };
  // 不抛错即通过；抛错说明输入被当成了正则源码
  filterToWhere({ title: { type: 'search', value: '(' } }, command);
});

check('filterToWhere 的搜索条件用的是对象式 where（不是 .test() 字符串）', () => {
  const { filterToWhere } = loadValidator();
  const command = { eq: (v) => ({ $eq: v }), or: (v) => ({ $or: v }), and: (v) => ({ $and: v }), gte: (v) => ({ $gte: v }), lte: (v) => ({ $lte: v }) };
  const where = filterToWhere({ title: { type: 'search', value: 'abc' } }, command);
  // vm 里造的正则不是本 realm 的 RegExp 实例，用 toString 判类型（跨 realm 安全）
  assert(
    Object.prototype.toString.call(where.title) === '[object RegExp]',
    `where.title 不是 RegExp：${Object.prototype.toString.call(where.title)}`,
  );
  assert(typeof where.title !== 'string', 'where.title 是字符串（会被当成表达式）');
});

// ---- ② list.vue 不再拼表达式字符串 ----
check('课程列表不再拼 new RegExp(query)（未转义）', () => {
  assert(!/new RegExp\(query\b/.test(listSrc), 'list.vue 仍在用 new RegExp(query) 未转义');
});

check('课程列表不再把正则拼成 .test() 表达式字符串', () => {
  assert(!/\.test\('\s*\+|\+ '.test\('/.test(listSrc), "list.vue 仍在拼 queryRe + '.test(' + name + ')' 字符串");
  assert(!/map\(name => queryRe/.test(listSrc), 'list.vue 仍在用 queryRe 拼表达式');
});

check('课程列表的 keyword 查询走了 escapeRegExp', () => {
  assert(/escapeRegExp\(/.test(listSrc), 'list.vue 没有使用 escapeRegExp');
});

check('课程列表的关键词用 db.command.or（与 sport-records 页同一写法）', () => {
  assert(/db\.command\.or\(/.test(listSrc), 'list.vue 没有用 db.command.or 构造关键词条件');
});

// ---- ③ 搜索与筛选合并 ----
check('搜索与筛选合并成同一份 where（不再互相覆盖）', () => {
  assert(/applyWhere\s*\(/.test(listSrc), '没有 applyWhere：搜索与筛选仍各自赋值 this.where，会互相覆盖');

  // 取方法体：只认「行首缩进 6 空格 + 方法名 + (」这种定义形式，
  // 避免把别处的 `this.applyWhere()` 调用误认成 search 的定义。
  const bodyOf = (name) => {
    const re = new RegExp(`^ {6}${name}\\s*\\(`, 'm');
    const m = re.exec(listSrc);
    if (!m) return '';
    const rest = listSrc.slice(m.index + m[0].length);
    const next = rest.search(/\n {6}[a-zA-Z_$][\w$]*\s*\(/);
    return next < 0 ? rest : rest.slice(0, next);
  };

  assert(/applyWhere/.test(bodyOf('search')), 'search() 没有走 applyWhere');
  assert(/applyWhere/.test(bodyOf('filterChange')), 'filterChange() 没有走 applyWhere');
});

check('合并后的 where 是对象而不是字符串', () => {
  assert(!/this\.where = ''/.test(listSrc), "list.vue 仍会把 where 赋成空字符串（类型与对象分支不一致）");
});

console.log('后台查询条件安全自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\n后台查询条件安全检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\n后台查询条件安全检查通过');
