// 课程分类值必须来自 sport-category 表。写死分类名会让后台新增的分类在小程序端筛不出来，
// 而且不会报错 —— 只会「少了几个选项」。
// 用法：node scripts/check-hardcode.mjs   （退出码 1 = 发现硬编码）
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

// 只在业务代码里查，不查模板/构建产物/依赖
const SCAN_TARGETS = [
  { dir: join(ROOT, '运动健身', 'pages'), label: '小程序页面' },
  { dir: join(ROOT, '运动健身', 'uniCloud-aliyun', 'cloudfunctions'), label: '小程序云对象' },
  { dir: join(ROOT, '运动健身', 'uniCloud-aliyun', 'database'), label: '小程序 schema' },
  { dir: join(ROOT, 'AI运动健身管理后台', 'pages', 'sport-course'), label: '后台课程页' },
  { dir: join(ROOT, 'AI运动健身管理后台', 'pages', 'sport-category'), label: '后台分类页' },
  { dir: join(ROOT, 'AI运动健身管理后台', 'js_sdk', 'validator'), label: '后台 validator' },
  { dir: join(ROOT, 'AI运动健身管理后台', 'uniCloud-aliyun', 'database'), label: '后台 schema' },
];

const SKIP_DIRS = new Set(['node_modules', 'unpackage', 'uni_modules', '.git']);
const CODE_EXT = /\.(vue|js|mjs|ts|json)$/;

// 已知的分类名（种子数据里的 5 个）。任何业务代码里出现「两个以上连在一起」或
// 「作为 enum/range 列出」，都说明分类被写死了。
const CATEGORY_NAMES = ['燃脂', '塑形', '增肌', '瑜伽', '拉伸'];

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
    else if (CODE_EXT.test(name)) out.push(full);
  }
  return out;
};

const errors = [];

const checkFile = (file) => {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  const src = readFileSync(file, 'utf8');
  const lines = src.split('\n');

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;

    // 规则 1：一行里出现 2 个以上分类名 —— 典型的写死选项数组。
    // 排除 schema 的 title/description：那里举例说明分类名是给人看的文档文字，
    // 不参与逻辑，删掉反而让人不知道这个字段填什么。
    const isDocLine = /"(title|description)"\s*:/.test(line);
    const hits = isDocLine ? [] : CATEGORY_NAMES.filter((n) => line.includes(n));
    if (hits.length >= 2) {
      errors.push(
        [
          `${rel}:${lineNo} 疑似写死分类名（${hits.join('、')}）`,
          `  原文：${line.trim().slice(0, 90)}`,
          `  为什么错：分类由 sport-category 表管理，写死后新增分类不会出现在这里`,
          `  怎么改：动态读取 —— 后台用 db.collection('sport-category')，小程序端同样直连该表`,
          `  参照：AI运动健身管理后台/pages/sport-category/list.vue`,
        ].join('\n'),
      );
    }

    // 规则 2：schema 里给 category 列 enum
    if (/"category"/.test(line) && /"enum"/.test(line)) {
      errors.push(
        [
          `${rel}:${lineNo} category 字段用了 enum 枚举`,
          `  为什么错：enum 会在云端校验层挡住新增分类，后台加了分类也存不进去`,
          `  怎么改：category 只写 bsonType: "string"，取值合法性交给 sport-category 表`,
        ].join('\n'),
      );
    }

    // 规则 3：残留的 category_valuetotext 映射
    if (/category_valuetotext/.test(line)) {
      errors.push(
        [
          `${rel}:${lineNo} 出现 category_valuetotext 映射`,
          `  为什么错：这是 schema2code 生成的固定映射，分类动态化后它会漏掉新分类`,
          `  怎么改：删掉该键，模板直接显示 {{ item.category }}`,
        ].join('\n'),
      );
    }
  });
};

for (const { dir } of SCAN_TARGETS) {
  for (const file of walk(dir)) checkFile(file);
}

if (errors.length) {
  console.error('分类硬编码检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('分类硬编码检查通过（未发现写死的分类名 / category enum / category_valuetotext）');
