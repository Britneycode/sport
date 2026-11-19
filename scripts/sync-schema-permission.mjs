// 两端共用同一个 uniCloud 服务空间 ⇒ 云端只有一份 schema。
// 在任一端「上传 DB Schema」都会覆盖另一端的版本，所以两端文件必须一致。
//
// 本脚本做两件事：
// ① 把后台端 sport-course.schema.json 恢复成 29 字段 + admin 可写的完整版
//    （小程序端那份 13 字段只读版是「下载所有 DB Schema」时从云端拉下来的覆盖结果）
// ② 给所有 sport-* 表统一加上「admin 角色可写」的权限表达式
//
// 用法：node scripts/sync-schema-permission.mjs [--check]
//   --check 只检查不修改，有不一致就退出码 1
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MINI_DB = join(ROOT, '运动健身', 'uniCloud-aliyun', 'database');
const ADMIN_DB = join(ROOT, 'AI运动健身管理后台', 'uniCloud-aliyun', 'database');
const CHECK_ONLY = process.argv.includes('--check');

const ADMIN_ROLE = "'admin' in auth.role";
const errors = [];

// ---------- 工具 ----------
const stripComments = (raw) =>
  raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const readSchema = (path) => {
  const raw = readFileSync(path, 'utf8');
  return { raw, doc: JSON.parse(stripComments(raw)) };
};

// 保留原文件的注释与缩进风格，只替换 permission 块
const withAdminWrite = (raw, table) => {
  const perm = {
    read: true,
    create: `${ADMIN_ROLE} || 'CREATE_${table.toUpperCase().replace(/-/g, '_')}' in auth.permission`,
    update: `${ADMIN_ROLE} || 'UPDATE_${table.toUpperCase().replace(/-/g, '_')}' in auth.permission`,
    delete: `${ADMIN_ROLE} || 'DELETE_${table.toUpperCase().replace(/-/g, '_')}' in auth.permission`,
  };
  const block = `\t"permission": {\n\t\t"read": true,\n\t\t"create": ${JSON.stringify(perm.create)},\n\t\t"update": ${JSON.stringify(perm.update)},\n\t\t"delete": ${JSON.stringify(perm.delete)}\n\t},`;
  // 替换已有的 permission 块；没有就插到 required 之后
  if (/"permission"\s*:\s*\{[\s\S]*?\n\t\},/.test(raw)) {
    return raw.replace(/"permission"\s*:\s*\{[\s\S]*?\n\t\},/, block);
  }
  return raw.replace(/(\t"required":\s*\[[^\]]*\],)/, `$1\n${block}`);
};

// ---------- ① 恢复后台端 sport-course 的完整字段集 ----------
// 权威版本在 git HEAD 里（29 字段 + lessons + admin 可写）
const restoreAdminCourse = () => {
  const target = join(ADMIN_DB, 'sport-course.schema.json');
  let original = '';
  try {
    original = execFileSync(
      'git',
      ['show', 'HEAD:AI运动健身管理后台/uniCloud-aliyun/database/sport-course.schema.json'],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
    );
  } catch {
    errors.push('取不到 git HEAD 里的 sport-course.schema.json，无法恢复完整字段集');
    return null;
  }
  const { doc } = readSchema(target);
  const originalDoc = JSON.parse(stripComments(original));
  const curFields = Object.keys(doc.properties || {});
  const origFields = Object.keys(originalDoc.properties || {});
  const missing = origFields.filter((f) => !curFields.includes(f));
  if (!missing.length) {
    console.log('  后台 sport-course 字段集已完整，无需恢复');
    return original;
  }
  console.log(`  后台 sport-course 缺 ${missing.length} 个字段，从 git HEAD 恢复`);
  if (!CHECK_ONLY) writeFileSync(target, original, 'utf8');
  return original;
};

// ---------- 主流程 ----------
console.log(CHECK_ONLY ? 'schema 权限同步检查（只读）' : 'schema 权限同步');

const restored = restoreAdminCourse();

// 统一两端 sport-* 表
const tables = [
  'sport-course',
  'sport-category',
  'sport-body-metrics',
  'sport-checkins',
  'sport-favorites',
  'sport-messages',
  'sport-training-goals',
  'sport-training-records',
];

for (const table of tables) {
  const miniPath = join(MINI_DB, `${table}.schema.json`);
  const adminPath = join(ADMIN_DB, `${table}.schema.json`);

  let adminRaw = null;
  try {
    adminRaw = readFileSync(adminPath, 'utf8');
  } catch {
    errors.push(`后台缺少 ${table}.schema.json`);
    continue;
  }
  let miniRaw;
  try {
    miniRaw = readFileSync(miniPath, 'utf8');
  } catch {
    miniRaw = adminRaw;
    if (!CHECK_ONLY) writeFileSync(miniPath, adminRaw, 'utf8');
    console.log(`  ${table}: 小程序端缺文件，已从后台端复制`);
  }

  // 后台端：字段集用恢复后的完整版，权限统一成 admin 可写
  const adminFixed = withAdminWrite(restored && table === 'sport-course' ? restored : adminRaw, table);
  if (!CHECK_ONLY && adminFixed !== adminRaw) {
    writeFileSync(adminPath, adminFixed, 'utf8');
    console.log(`  ${table}: 后台端权限已改为 admin 可写`);
  }

  // 小程序端：字段集与后台端一致（同一空间只能有一份），权限同样 admin 可写
  const miniFixed = withAdminWrite(adminFixed, table);
  if (!CHECK_ONLY && miniFixed !== miniRaw) {
    writeFileSync(miniPath, miniFixed, 'utf8');
    console.log(`  ${table}: 小程序端已与后台端对齐`);
  }

  // 校验两端最终一致
  const a = JSON.parse(stripComments(adminFixed));
  const b = JSON.parse(stripComments(miniFixed));
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    errors.push(`${table}: 两端 schema 内容仍不一致`);
  }
  const perm = a.permission || {};
  if (perm.create === false || perm.update === false || perm.delete === false) {
    errors.push(
      `${table}: 写权限仍是 false，后台将无法保存（create/update/delete=${perm.create}/${perm.update}/${perm.delete}）`,
    );
  }
}

if (errors.length) {
  console.error('\n发现以下问题：');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}`));
  if (!CHECK_ONLY) {
    console.error('\n已修改文件，请检查上面的报错是否已消除');
  }
  process.exit(1);
}
console.log(CHECK_ONLY ? '\n两端 schema 一致且写权限正常' : '\n两端 schema 已同步');
