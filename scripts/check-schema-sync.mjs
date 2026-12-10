// 两端 uniCloud schema 是手工同步的副本，漏一处就是「后台存了小程序读不到」且不报错。
// 用法：node scripts/check-schema-sync.mjs   （退出码 1 = 有问题）
//
// 检查范围只覆盖本项目自己维护的 sport-* schema。uni-admin 模板自带的
// opendb-* / uni-stat-* 不在范围内：它们是上游文件，缩进与字段都不归我们管。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MINI = join(ROOT, '运动健身', 'uniCloud-aliyun');
const ADMIN = join(ROOT, 'AI运动健身管理后台', 'uniCloud-aliyun');

// 公开可读的表（课程与分类是内容展示，不需要登录）。其余 sport-* 表按用户隔离。
const PUBLIC_TABLES = new Set(['sport-course', 'sport-category']);

const errors = [];

// schema 文件带 // 与 /* */ 注释（uni-app 惯例），去注释后按 JSON 解析
const stripComments = (raw) =>
  raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const parseSchema = (path) => {
  const raw = readFileSync(path, 'utf8');
  try {
    return { doc: JSON.parse(stripComments(raw)), raw };
  } catch (e) {
    errors.push(`${path}\n  JSON 解析失败（去注释后）：${e.message}`);
    return null;
  }
};

const listSportSchemas = (dir) =>
  readdirSync(join(dir, 'database'))
    .filter((f) => f.startsWith('sport-') && f.endsWith('.schema.json'))
    .sort();

const miniFiles = listSportSchemas(MINI);
const adminFiles = listSportSchemas(ADMIN);

// 1) 两端 schema 必须完全一致。
//    两个项目共用同一个 uniCloud 服务空间 ⇒ 云端只有一份 schema，
//    在任一端「上传 DB Schema」都会覆盖另一端。两份文件不一致 = 迟早被覆盖。
const shared = miniFiles.filter((f) => adminFiles.includes(f));
for (const file of shared) {
  const mini = parseSchema(join(MINI, 'database', file));
  const admin = parseSchema(join(ADMIN, 'database', file));
  if (!mini || !admin) continue;
  const miniFields = Object.keys(mini.doc.properties || {});
  const adminFields = Object.keys(admin.doc.properties || {});
  const onlyMini = miniFields.filter((k) => !adminFields.includes(k));
  const onlyAdmin = adminFields.filter((k) => !miniFields.includes(k));
  if (onlyMini.length || onlyAdmin.length) {
    const lines = [`${file} 两端 schema 字段集不一致`];
    if (onlyMini.length) lines.push(`  仅小程序端有：${onlyMini.join(', ')}`);
    if (onlyAdmin.length) lines.push(`  仅后台有：${onlyAdmin.join(', ')}`);
    lines.push(
      '  后果：两端共用一个服务空间，谁后上传谁覆盖另一份，最终云端字段与某端代码对不上',
      '  修法：跑 node scripts/sync-schema-permission.mjs 把两端对齐',
    );
    errors.push(lines.join('\n'));
  }

  // 写权限不能是 false —— 后台用 uniCloud.database() 客户端直连写库，
  // 会被 schema 的 create/update/delete: false 直接拦掉。
  // 两端都要查：同一空间只有一份 schema，任一端是 false 都会在上传时把另一端顶掉。
  for (const [side, doc] of [
    ['后台端', admin.doc],
    ['小程序端', mini.doc],
  ]) {
    const perm = doc.permission || {};
    for (const op of ['create', 'update', 'delete']) {
      if (perm[op] === false) {
        errors.push(
          [
            `${file} 的 ${op} 权限是 false（${side}）`,
            `  位置：${side === '后台端' ? 'AI运动健身管理后台' : '运动健身'}/uniCloud-aliyun/database/${file}`,
            '  后果：后台的新增/修改/删除会被云端拒绝（表单能填，提交失败）',
            `  修法：跑 node scripts/sync-schema-permission.mjs（两端一起改）`,
          ].join('\n'),
        );
      }
    }

    // 读权限：只有课程/分类是公开内容，其余表每行都属于某个用户。
    // read: true 等于不校验身份 —— 任何拿到 appid 的客户端都能拉全站用户的
    // 体重体脂、训练记录、消息。必须限定「本人 or admin」。
    const table = file.replace(/\.schema\.json$/, '');
    if (!PUBLIC_TABLES.has(table)) {
      const read = perm.read;
      const scoped = typeof read === 'string' && /auth\.uid/.test(read);
      if (read === true || !scoped) {
        errors.push(
          [
            `${file} 的读权限没有限定到本人（${side}）`,
            `  当前值：${JSON.stringify(read)}`,
            `  位置：${side === '后台端' ? 'AI运动健身管理后台' : '运动健身'}/uniCloud-aliyun/database/${file}`,
            '  后果：客户端直连可读全站用户的数据（体重/体脂/训练记录/消息）',
            `  修法：跑 node scripts/sync-schema-permission.mjs（read 应为 'admin' in auth.role || doc.user_id == auth.uid）`,
          ].join('\n'),
        );
      }
    }
  }
}

// 2) sport-course 的每个字段都要能被小程序端读到（云对象白名单 + 后台 validator 常量）。
//    只校验小程序端 schema 的字段：后台独有的运营字段不需要小程序读。
const courseSchema = parseSchema(join(MINI, 'database', 'sport-course.schema.json'));
if (courseSchema) {
  const schemaFields = Object.keys(courseSchema.doc.properties || {}).filter((k) => k !== '_id');

  const objPath = join(MINI, 'cloudfunctions', 'sport-course', 'index.obj.js');
  const objSrc = readFileSync(objPath, 'utf8');
  const whitelistBlock = objSrc.match(/const COURSE_FIELDS = \{([\s\S]*?)\n\}/);
  if (!whitelistBlock) {
    errors.push(`${objPath}\n  找不到 COURSE_FIELDS 白名单常量`);
  } else {
    const whitelisted = [...whitelistBlock[1].matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);
    // 白名单是小程序端「要读的子集」，可以少于 schema 全部字段；
    // 但白名单里的每个字段必须在 schema 里存在，否则是写了不存在的字段。
    const unknown = whitelisted.filter((f) => !schemaFields.includes(f));
    if (unknown.length) {
      errors.push(
        [
          `sport-course 云对象白名单里有 schema 中不存在的字段：${unknown.join(', ')}`,
          `  位置：${objPath} 的 COURSE_FIELDS`,
          '  后果：这些字段永远读不到值（不报错，静默为空）',
          `  修法：删掉它们，或在 schema 里补上（当前 schema 字段：${schemaFields.join(', ')}）`,
        ].join('\n'),
      );
    }
  }

  const validatorPath = join(ADMIN, '..', 'js_sdk', 'validator', 'sport-course.js');
  const validatorSrc = readFileSync(validatorPath, 'utf8');
  const detailMatch = validatorSrc.match(/const COURSE_DETAIL_FIELDS = '([^']*)'/);
  if (!detailMatch) {
    errors.push(`${validatorPath}\n  找不到 COURSE_DETAIL_FIELDS 常量`);
  } else {
    const detailFields = detailMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
    // 后台表单要编辑全部字段 ⇒ 它的字段集必须覆盖 schema 全部字段
    const missing = schemaFields.filter((f) => !detailFields.includes(f));
    if (missing.length) {
      errors.push(
        [
          `后台 COURSE_DETAIL_FIELDS 缺字段：${missing.join(', ')}`,
          `  位置：${validatorPath}`,
          '  后果：编辑页回显时读不到这些字段，表单里是空的',
          '  修法：把字段名加进 COURSE_DETAIL_FIELDS 的逗号分隔串',
        ].join('\n'),
      );
    }
  }
}

// 3) 缩进一致性：本项目 sport-* schema 用 tab，混入空格缩进会让 diff 整文件炸开。
//    这是本项目的约定，不适用于模板文件。
for (const [label, dir, files] of [
  ['小程序端', MINI, miniFiles],
  ['后台', ADMIN, adminFiles],
]) {
  for (const file of files) {
    const parsed = parseSchema(join(dir, 'database', file));
    if (!parsed) continue;
    const badLine = parsed.raw
      .split('\n')
      .map((line, i) => ({ line, i: i + 1 }))
      .find(({ line }) => /^ {2,}/.test(line) && !/^\s*\*/.test(line));
    if (badLine) {
      errors.push(
        [
          `${label} ${file} 有空格缩进（本项目约定 tab）`,
          `  首个位置：第 ${badLine.i} 行`,
          `  修法：把该文件缩进统一成 tab，别用 JSON.stringify 往返重写（会整文件 diff）`,
        ].join('\n'),
      );
    }
  }
}

// 4) sport-* 的 index.json 两端必须一致（索引定义同步漏了会部署不上）。
//    目前只要求「小程序端有」的索引文件「后台端也必须有」且内容一致；
//    后台端独有的 opendb-* / uni-stat-* 模板索引不在此范围。
for (const file of miniFiles) {
  const table = file.replace(/\.schema\.json$/, '');
  const miniIdx = join(MINI, 'database', `${table}.index.json`);
  const adminIdx = join(ADMIN, 'database', `${table}.index.json`);
  let miniHas = false;
  let adminHas = false;
  try { miniHas = !!readFileSync(miniIdx, 'utf8').trim(); } catch { /* 没有 */ }
  try { adminHas = !!readFileSync(adminIdx, 'utf8').trim(); } catch { /* 没有 */ }
  if (!miniHas && !adminHas) continue;
  if (!miniHas) {
    errors.push(
      [
        `${table} 的索引只在后台端有，小程序端缺失`,
        `  后果：一端上传索引另一端没有，云端索引与本地不一致`,
        `  修法：把后台端 ${table}.index.json 复制到小程序端`,
      ].join('\n'),
    );
    continue;
  }
  if (!adminHas) {
    errors.push(
      [
        `${table} 的索引只在小程序端有，后台端缺失`,
        `  后果：一端上传索引另一端没有，云端索引与本地不一致`,
        `  修法：把小程序端 ${table}.index.json 复制到后台端`,
      ].join('\n'),
    );
    continue;
  }
  // 两边都有：内容必须一致（换行符归一后再比 —— 两端 autocrlf/.gitattributes
  // 处理不同，同一份内容可能是 LF 也可能是 CRLF，严格字节比对会误报）
  const a = readFileSync(miniIdx, 'utf8');
  const b = readFileSync(adminIdx, 'utf8');
  const norm = (s) => s.replace(/\r\n/g, '\n').trim();
  if (norm(a) !== norm(b)) {
    errors.push(
      [
        `${table}.index.json 两端内容不一致`,
        `  后果：同一份索引在两端定义不同，谁后上传谁覆盖，查询行为不可预测`,
        `  修法：跑 diff 对一下，统一成同一份`,
      ].join('\n'),
    );
  }
}

if (errors.length) {
  console.error('schema 同步检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log(
  `schema 同步检查通过（sport-* schema 共 ${shared.length} 个，字段包含关系、云对象白名单、validator 常量、index.json 一致）`,
);
