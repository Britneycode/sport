// sport-course 云对象的自检：getDetail / getList 的行为与字段白名单。
// 云对象跑在 uniCloud 运行时里，这里用假 db 驱动它的方法，验证纯逻辑。
// 用法：node scripts/check-cloud-object.mjs   （退出码 1 = 有问题）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OBJ_PATH = join(
  ROOT,
  '运动健身',
  'uniCloud-aliyun',
  'cloudfunctions',
  'sport-course',
  'index.obj.js',
);

const errors = [];
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// 用假 db 加载云对象源码，记录每次查询的调用参数
const loadObject = (rows) => {
  const calls = [];
  const makeChain = (collection) => {
    const chain = {
      where(cond) {
        calls.push({ op: 'where', collection, cond });
        return chain;
      },
      field(f) {
        calls.push({ op: 'field', collection, fields: f });
        return chain;
      },
      orderBy(field, dir) {
        calls.push({ op: 'orderBy', collection, field, dir });
        return chain;
      },
      limit(n) {
        calls.push({ op: 'limit', collection, limit: n });
        return chain;
      },
      doc(id) {
        calls.push({ op: 'doc', collection, id });
        return chain;
      },
      async get() {
        calls.push({ op: 'get', collection });
        return { data: rows };
      },
    };
    return chain;
  };
  const sandbox = {
    uniCloud: {
      database: () => ({
        command: {
          // 记录成可辨认的标记，断言里就能看出「用了 nin 而不是 eq」
          nin: (values) => ({ $nin: values }),
          eq: (value) => ({ $eq: value }),
          in: (values) => ({ $in: values }),
        },
        collection: (name) => {
          calls.push({ op: 'collection', name });
          return makeChain(name);
        },
      }),
    },
    module: { exports: {} },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(OBJ_PATH, 'utf8'), sandbox, { filename: OBJ_PATH });
  return { obj: sandbox.module.exports, calls };
};

// 断言可以是同步或异步：全部 await，失败才算真失败
const runChecks = async () => {
  const results = [];

  const check = async (name, fn) => {
    try {
      await fn();
      results.push({ name, ok: true });
    } catch (e) {
      results.push({ name, ok: false, msg: e.message });
    }
  };

  const mod = loadObject([]);

  await check('导出 getList 与 getDetail 两个方法', () => {
    assert(typeof mod.obj.getList === 'function', 'getList 不是函数');
    assert(typeof mod.obj.getDetail === 'function', 'getDetail 不是函数');
  });

  await check('getDetail 返回命中的课程', async () => {
    const m = loadObject([{ _id: 'c1', title: '燃脂搏击' }]);
    const r = await m.obj.getDetail('c1');
    assert(r.course && r.course._id === 'c1', `返回的课程不对：${JSON.stringify(r)}`);
  });

  await check('getDetail 查不到时返回 course: null（不抛异常）', async () => {
    const m = loadObject([]);
    const r = await m.obj.getDetail('missing');
    assert(r.course === null, `期望 null，实际 ${JSON.stringify(r.course)}`);
  });

  await check('getDetail 对空 id / 非字符串直接返回 null 且不查库', async () => {
    const m = loadObject([{ _id: 'c1' }]);
    const rs = await Promise.all([
      m.obj.getDetail(''),
      m.obj.getDetail(null),
      m.obj.getDetail(123),
    ]);
    rs.forEach((r) => assert(r.course === null, '期望 null'));
    assert(!m.calls.some((c) => c.op === 'get'), '非法 id 不该发起数据库查询');
  });

  await check('getDetail 按 _id 精确查，并带上 COURSE_FIELDS 白名单', async () => {
    const m = loadObject([{ _id: 'c1' }]);
    await m.obj.getDetail('c1');
    const where = m.calls.find((c) => c.op === 'where');
    assert(where && where.cond && where.cond._id === 'c1', '没按 id 精确过滤');
    const field = m.calls.find((c) => c.op === 'field');
    assert(field, '没限制返回字段');
    assert(field.fields.lessons === true, '白名单缺 lessons');
    assert(field.fields.title === true, '白名单缺 title');
  });

  await check('getDetail 不返回草稿/已下架的课程', async () => {
    const m = loadObject([]);
    await m.obj.getDetail('c1');
    const where = m.calls.find((c) => c.op === 'where');
    const statusCond = where.cond.status;
    assert(statusCond && statusCond.$nin, 'getDetail 没有按发布状态过滤（草稿/已下架能被 id 直接打开）');
    assert(
      statusCond.$nin.includes('草稿') && statusCond.$nin.includes('已下架'),
      `状态过滤值不对：${JSON.stringify(statusCond)}`,
    );
  });

  await check('getList 只取已上架，按 sort 升序 + created_at 降序', async () => {
    const m = loadObject([]);
    await m.obj.getList();
    const where = m.calls.find((c) => c.op === 'where');
    assert(where, 'getList 没有 where 条件（草稿/已下架会展示给用户）');
    const statusCond = where.cond.status;
    assert(statusCond && statusCond.$nin, 'getList 没用 status 过滤');
    // 用 nin 而不是 eq：历史数据没有 status 字段，eq 会把它们全部藏起来
    assert(
      statusCond.$nin.includes('草稿') && statusCond.$nin.includes('已下架'),
      `状态过滤值不对：${JSON.stringify(statusCond)}`,
    );
    const orders = m.calls.filter((c) => c.op === 'orderBy');
    assert(orders.length >= 2, '排序链不完整');
    assert(orders[0].field === 'sort' && orders[0].dir === 'asc', '没按 sort 升序');
    assert(orders[1].field === 'created_at' && orders[1].dir === 'desc', '同权重没按创建时间降序');
  });

  await check('getList 的条数上限不会卡在 100', async () => {
    const m = loadObject([]);
    await m.obj.getList();
    const limit = m.calls.find((c) => c.op === 'limit');
    assert(limit && limit.limit >= 200, `limit 太小：${limit && limit.limit}`);
  });

  return results;
};

const results = await runChecks();
console.log('sport-course 云对象自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\n云对象自检失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\n云对象自检全部通过');
