// 课程后台三处增强：训练记录页 / 分类删除重排 / 分类下拉。
// 这些是页面代码，语法由 check-vue 管；这里只钉「接口接上了没有」。
// 用法：node scripts/check-course-admin.mjs   （退出码 1 = 有问题）
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');

const errors = [];
const assert = (ok, msg) => { if (!ok) errors.push(msg); };
const has = (...p) => existsSync(join(ROOT, ...p));

// ---- 1) 训练记录 schema 有 train_date / user_nickname（两端一致）----
const stripComments = (raw) => raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
for (const [label, dir] of [['后台端', 'AI运动健身管理后台'], ['小程序端', '运动健身']]) {
  const doc = JSON.parse(
    stripComments(read(dir, 'uniCloud-aliyun', 'database', 'sport-training-records.schema.json')),
  );
  const props = doc.properties || {};
  assert(!!props.train_date, `${label} 训练记录 schema 缺 train_date（无法按天统计）`);
  assert(!!props.user_nickname, `${label} 训练记录 schema 缺 user_nickname（后台认不出用户）`);
}

// ---- 2) startTraining 真的写这两个字段 ----
const userObj = read('运动健身', 'uniCloud-aliyun', 'cloudfunctions', 'sport-user', 'index.obj.js');
assert(
  /train_date:\s*new Date\(startOfDay\(/.test(userObj),
  'startTraining 没写 train_date（字段建了但永远为空）',
);
assert(
  /user_nickname:\s*await nicknameOf\(uid\)/.test(userObj),
  'startTraining 没写 user_nickname',
);
assert(
  /async function nicknameOf\(uid\)[\s\S]{0,300}COLLECTIONS\.users/.test(userObj) &&
    /users: 'uni-id-users'/.test(userObj),
  'nicknameOf 没有从 uni-id-users 取昵称',
);

// ---- 3) 训练记录后台页面存在且接上云数据 ----
const RECORD_PAGE = ['AI运动健身管理后台', 'pages', 'sport-records', 'list.vue'];
assert(existsSync(join(ROOT, 'AI运动健身管理后台', 'pages', 'sport-records', 'list.vue')), '后台训练记录页面 pages/sport-records/list.vue 不存在');
if (has(...RECORD_PAGE)) {
  const page = read(...RECORD_PAGE);
  assert(
    /collection="sport-training-records"/.test(page),
    '训练记录页没有接 sport-training-records 集合',
  );
  assert(/训练天数/.test(page) && /总时长/.test(page) && /总消耗/.test(page), '训练记录页缺少汇总指标');
  assert(/const resequence|openForm\('add'\)/.test(page), '训练记录页缺少新增入口');
  // 本项目的 where 是 clientDB 表达式/对象，contains(...) 不是合法写法，搜索会直接报错
  assert(
    !/\.contains\(/.test(page),
    '训练记录页用了 contains() 拼 where：本项目 where 不吃这种写法，搜索会报错',
  );
  assert(
    /db\.command\.or\(/.test(page),
    '训练记录页的搜索没有用 db.command.or 构造条件',
  );
  assert(
    /collection\('sport-training-records'\)\.doc\([^)]*\)\.(update|remove)/.test(page),
    '训练记录页缺少修改或删除的实现',
  );
  // course_id 是 schema required：提交 payload 里没有它，clientDB 直连写库 100% 被云端拒
  assert(
    /course_id:\s*f\.course_id\.trim\(\)/.test(page),
    '训练记录页提交 payload 缺 course_id：schema required 会拒绝，新增必失败',
  );
}

// ---- 4) 页面已注册 + 菜单存在 ----
const pagesJson = read('AI运动健身管理后台', 'pages.json').replace(/^\s*\/\/.*$/gm, '');
assert(
  /pages\/sport-records\/list/.test(pagesJson),
  'pages.json 没有注册 pages/sport-records/list（页面进不去）',
);
const menus = JSON.parse(
  read('AI运动健身管理后台', 'uniCloud-aliyun', 'database', 'opendb-admin-menus.init_data.json'),
);
const recordMenu = menus.find((m) => m.menu_id === 'training_records');
assert(!!recordMenu, '初始化菜单里没有 training_records（后台看不到入口）');
if (recordMenu) {
  assert(recordMenu.parent_id === '', '训练记录菜单不是一级菜单');
  assert(recordMenu.url === '/pages/sport-records/list', '训练记录菜单指向的页面不对');
}
// 课程分类必须仍是一级菜单（PDF12 要求）
const catMenu = menus.find((m) => m.menu_id === 'course_category');
assert(!!catMenu && catMenu.parent_id === '', '课程分类不是一级菜单');

// ---- 5) 分类删除后会重排 ----
const catPage = read('AI运动健身管理后台', 'pages', 'sport-category', 'list.vue');
assert(
  /const resequence = async \(\)[\s\S]{0,500}orderBy\('sort asc/.test(catPage),
  '分类页没有 resequence：删除后排序会断号',
);
assert(
  /\.remove\(\);\s*\n\s*await resequence\(\)/.test(catPage),
  '删除分类后没有调用 resequence',
);

// ---- 6) 课程表单分类用下拉 ----
const form = read('AI运动健身管理后台', 'pages', 'sport-course', 'course-form.vue');
assert(/<uni-data-select[\s\S]{0,200}formData\.category/.test(form), '课程表单分类不是下拉选择');
assert(
  !/<uni-data-checkbox[\s\S]{0,120}formData\.category/.test(form),
  '课程表单分类还在用单选按钮',
);
assert(
  /collection\('sport-category'\)/.test(form),
  '课程表单分类没有从 sport-category 集合读取',
);

if (errors.length) {
  console.error('课程后台增强检查失败：');
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log('课程后台增强检查通过（训练记录页 / 分类重排 / 分类下拉）');
