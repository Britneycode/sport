// sport-user 云对象的 token 续期链路：checkToken 算出的新 token 必须回传给客户端。
//
// 背景：uni-id 的 checkToken 在 token 快过期时会顺带签发新 token。
// 云对象只有把结果放进 _after 的返回值里，客户端 SDK
// （vendor.js 里 `const { newToken } = h.result`）才会把它写回本地。
// 少这一步 ⇒ 新 token 被丢弃 ⇒ 用户 token 到期后被踢回登录页。
//
// 用法：node scripts/check-token-refresh.mjs   （退出码 1 = 续期链路断了）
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
  'sport-user',
  'index.obj.js',
);

const errors = [];
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// 用假 uniCloud 加载云对象，模拟一次「token 快过期」的调用
const loadObject = ({ refreshedToken } = {}) => {
  const sandbox = {
    uniCloud: {
      database: () => ({
        command: {
          aggregate: { sum: () => 0 },
          in: (v) => v,
          nin: (v) => ({ $nin: v }),
          // 查询里会写 command.gte(x).and(command.lt(y))，桩要支持链式 .and
          gte: (v) => ({ and: () => ({ gte: v }) }),
          lt: (v) => ({ lt: v }),
        },
        collection: () => {
          const chain = {
            where: () => chain,
            doc: () => chain,
            field: () => chain,
            orderBy: () => chain,
            limit: () => chain,
            aggregate: () => chain,
            match: () => chain,
            group: () => chain,
            async get() {
              return { data: [] };
            },
            async count() {
              return { total: 0 };
            },
            async end() {
              return { data: [] };
            },
          };
          return chain;
        },
      }),
    },
    // uni-id-common：checkToken 返回带新 token 的结果（模拟快过期自动续签）
    require: (name) => {
      if (name === 'uni-id-common') {
        return {
          createInstance: () => ({
            checkToken: async () => ({
              errCode: 0,
              uid: 'u1',
              token: refreshedToken,
              tokenExpired: Date.now() + 7200 * 1000,
            }),
          }),
        };
      }
      throw new Error(`unexpected require: ${name}`);
    },
    module: { exports: {} },
    console,
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(OBJ_PATH, 'utf8'), sandbox, { filename: OBJ_PATH });
  return sandbox.module.exports;
};

// 模拟云对象运行时：调用 _before → 方法 → _after，返回客户端实际收到的对象
const callAsRuntime = async (obj, method, args = []) => {
  const ctx = Object.create(obj);
  ctx.getUniIdToken = () => 'old-token';
  ctx.getClientInfo = () => ({ PLATFORM: 'mp-weixin' });
  if (obj._before) await obj._before.call(ctx);
  const result = await obj[method].apply(ctx, args);
  if (obj._after) return obj._after.call(ctx, null, result);
  return result;
};

const results = [];
const check = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, msg: e.message });
  }
};

await check('云对象声明了 _after（否则返回值不会带上续期 token）', () => {
  const obj = loadObject({ refreshedToken: 'new-token' });
  assert(typeof obj._after === 'function', 'sport-user 没有 _after：newToken 永远传不回客户端');
});

await check('_before 初始化了 this.response（否则无处暂存 newToken）', async () => {
  const obj = loadObject({ refreshedToken: 'new-token' });
  const ctx = Object.create(obj);
  ctx.getUniIdToken = () => 'old-token';
  ctx.getClientInfo = () => ({ PLATFORM: 'mp-weixin' });
  await obj._before.call(ctx);
  assert(ctx.response && typeof ctx.response === 'object', '_before 没有初始化 this.response');
});

await check('token 快过期时，客户端收到的结果里带 newToken', async () => {
  const obj = loadObject({ refreshedToken: 'NEW-TOKEN-123' });
  const out = await callAsRuntime(obj, 'getHome');
  assert(out && out.newToken, `返回值里没有 newToken（实际键：${Object.keys(out || {}).join(',')}）`);
  assert(out.newToken.token === 'NEW-TOKEN-123', `newToken.token 不对：${out.newToken && out.newToken.token}`);
  assert(Number(out.newToken.tokenExpired) > Date.now(), 'tokenExpired 不是未来的时间戳');
});

await check('业务字段不被 _after 影响（getHome 仍返回原结构）', async () => {
  const obj = loadObject({ refreshedToken: 'NEW-TOKEN-123' });
  const out = await callAsRuntime(obj, 'getHome');
  assert(out && 'todayMinutes' in out, 'getHome 的业务字段被 _after 弄丢了');
});

await check('方法本身抛错时不伪造返回值（错误照常抛给框架）', async () => {
  const obj = loadObject({ refreshedToken: 'NEW-TOKEN-123' });
  const ctx = Object.create(obj);
  ctx.getUniIdToken = () => ''; // 没登录 ⇒ ensureUser 抛 SPORT_LOGIN_REQUIRED
  ctx.getClientInfo = () => ({ PLATFORM: 'mp-weixin' });
  let threw = false;
  try {
    await obj._before.call(ctx);
  } catch (e) {
    threw = true;
    assert(e.errCode === 'SPORT_LOGIN_REQUIRED', `错误码不对：${e.errCode}`);
  }
  assert(threw, '未登录时应当抛错');
});

// 上面那条只测了 _before 抛错 —— 那条路根本不经过 _after，所以拦不住
// 「_after 把方法的异常吞成 null」这个 bug（2026-12-03 真机上踩到：
// saveWeeklyGoal(999) / logLesson 全部静默返回 null，错误码和文案全丢）。
await check('_after 收到 error 时必须抛出，不能吞成 null', () => {
  const obj = loadObject({ refreshedToken: 'NEW-TOKEN-123' });
  const ctx = Object.create(obj);
  ctx.response = {};
  const err = { errCode: 'SPORT_GOAL_INVALID', errMsg: '每周目标必须是 1 到 14 之间的整数' };
  let caught = null;
  try {
    obj._after.call(ctx, err, null);
  } catch (e) {
    caught = e;
  }
  assert(caught, '_after 把异常吞掉了（返回了 undefined），客户端会当成成功但没数据');
  assert(caught.errCode === 'SPORT_GOAL_INVALID', `抛出的错误码不对：${caught && caught.errCode}`);
});

console.log('sport-user token 续期自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\ntoken 续期检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\ntoken 续期检查通过');
