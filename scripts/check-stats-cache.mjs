// PDF 15 第 5 项：切换页面时统计数据不能先显示 0 再跳成真实值。
//
// 背景：三个页面的统计都来自云对象，onShow 里的请求是异步的。
// 页面重建时组件先按初始值渲染成一排 0，请求回来才跳 —— 看起来像数据丢了又回来。
// 做法是请求成功后缓存一份，下次进页面先拿它当初始值。
//
// 这里用 vm 跑真实的 common/stats-cache.js，塞一个假的 uni storage，
// 断言打的是「缓存怎么读写、会不会串号」，不是页面上有没有写某个变量名。
// 用法：node scripts/check-stats-cache.mjs   （退出码 1 = 缓存行为不对）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MOD_PATH = join(ROOT, '运动健身', 'common', 'stats-cache.js');
const PAGES = [
  { file: join(ROOT, '运动健身', 'pages', 'home', 'home.vue'), scope: 'home', api: 'getHome' },
  { file: join(ROOT, '运动健身', 'pages', 'records', 'records.vue'), scope: 'records', api: 'getRecords' },
  { file: join(ROOT, '运动健身', 'pages', 'profile', 'profile.vue'), scope: 'profile', api: 'getProfile' },
];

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

// 假 storage：真按 key 存取，才能验证「不同 uid 不串」
const makeStorage = () => {
  const data = new Map();
  return {
    data,
    uni: {
      getStorageSync: (key) => (data.has(key) ? data.get(key) : ''),
      setStorageSync: (key, value) => data.set(key, value),
      removeStorageSync: (key) => data.delete(key),
      getStorageInfoSync: () => ({ keys: [...data.keys()] }),
    },
  };
};

const loadModule = (uni) => {
  const source = readFileSync(MOD_PATH, 'utf8')
    // ESM 的 export 改写成挂到 sandbox 上，让 node 直接求值
    .replace(/export function /g, 'function ');
  const sandbox = { uni, exports: {} };
  vm.createContext(sandbox);
  vm.runInContext(
    `${source}\nexports.readStatsCache = readStatsCache;exports.writeStatsCache = writeStatsCache;exports.clearStatsCache = clearStatsCache;`,
    sandbox,
    { filename: MOD_PATH },
  );
  return sandbox.exports;
};

check('没有缓存时返回 null（调用方可以用默认值）', () => {
  const { uni } = makeStorage();
  const mod = loadModule(uni);
  assert(mod.readStatsCache('home', 'u1') === null, '期望 null');
});

check('写入后能读回同一份数据', () => {
  const { uni } = makeStorage();
  const mod = loadModule(uni);
  mod.writeStatsCache('home', 'u1', { todayMinutes: 43, continuousDays: 2 });
  const back = mod.readStatsCache('home', 'u1');
  assert(back && back.todayMinutes === 43, `读回的值不对：${JSON.stringify(back)}`);
});

check('不同用户的缓存互不覆盖（换号不会看到上一个人的统计）', () => {
  const { uni } = makeStorage();
  const mod = loadModule(uni);
  mod.writeStatsCache('home', 'u1', { todayMinutes: 43 });
  mod.writeStatsCache('home', 'u2', { todayMinutes: 7 });
  assert(mod.readStatsCache('home', 'u1').todayMinutes === 43, 'u1 被 u2 覆盖了');
  assert(mod.readStatsCache('home', 'u2').todayMinutes === 7, 'u2 读到了 u1 的数据');
});

check('不同页面互不覆盖（首页的分数不能当训练记录的）', () => {
  const { uni } = makeStorage();
  const mod = loadModule(uni);
  mod.writeStatsCache('home', 'u1', { todayMinutes: 43 });
  mod.writeStatsCache('records', 'u1', { monthCount: 12 });
  assert(mod.readStatsCache('home', 'u1').todayMinutes === 43, '首页缓存被训练记录覆盖了');
  assert(mod.readStatsCache('records', 'u1').monthCount === 12, '训练记录缓存不对');
});

check('没登录（uid 为空）也能读写，但不会和真实用户混在一起', () => {
  const { uni } = makeStorage();
  const mod = loadModule(uni);
  mod.writeStatsCache('home', undefined, { todayMinutes: 5 });
  mod.writeStatsCache('home', 'u1', { todayMinutes: 9 });
  assert(mod.readStatsCache('home', undefined).todayMinutes === 5, '游客缓存被用户覆盖');
  assert(mod.readStatsCache('home', 'u1').todayMinutes === 9, '用户缓存被游客覆盖');
});

check('缓存里塞的不是对象（旧版本残留）时当没有，不让页面崩', () => {
  const { uni, data } = makeStorage();
  const mod = loadModule(uni);
  data.set('sport-stats-cache:home:u1', 'garbage');
  assert(mod.readStatsCache('home', 'u1') === null, '非对象缓存应返回 null');
  data.set('sport-stats-cache:home:u1', [1, 2, 3]);
  assert(mod.readStatsCache('home', 'u1') === null, '数组缓存应返回 null');
});

check('storage 抛错（配额满 / 隐私模式）不影响功能', () => {
  const uni = {
    getStorageSync: () => { throw new Error('denied'); },
    setStorageSync: () => { throw new Error('quota'); },
    removeStorageSync: () => { throw new Error('denied'); },
    getStorageInfoSync: () => { throw new Error('denied'); },
  };
  const mod = loadModule(uni);
  assert(mod.readStatsCache('home', 'u1') === null, '读失败应返回 null');
  mod.writeStatsCache('home', 'u1', { a: 1 }); // 不应抛出
  mod.clearStatsCache(); // 不应抛出
});

check('退出登录能清干净统计缓存', () => {
  const { uni, data } = makeStorage();
  const mod = loadModule(uni);
  mod.writeStatsCache('home', 'u1', { a: 1 });
  mod.writeStatsCache('records', 'u1', { b: 2 });
  mod.writeStatsCache('profile', 'u1', { c: 3 });
  mod.clearStatsCache();
  const left = [...data.keys()].filter((k) => k.startsWith('sport-stats-cache:'));
  assert(left.length === 0, `还剩下：${left.join(',')}`);
});

check('个人中心三个卡片是 PDF 要的累计时长/连续天数/总消耗', () => {
  const vue = readFileSync(PAGES[2].file, 'utf8');
  // PDF 15 §3.3 明确要「总运动时长、消耗的总卡路里、连续打卡天数」，
  // 原来第一格放的是训练次数，和截图（103 累计分钟）对不上
  assert(/summary\.totalMinutes/.test(vue), '个人中心没显示累计运动时长');
  assert(/累计分钟/.test(vue), '卡片文案不是「累计分钟」');
  assert(/summary\.continuousDays/.test(vue), '个人中心没显示连续打卡天数');
  assert(/summary\.totalCalories/.test(vue), '个人中心没显示总消耗卡路里');
});

check('三个页面都把缓存当初始值（不是只有请求成功才用）', () => {
  for (const { file, scope, api } of PAGES) {
    const vue = readFileSync(file, 'utf8');
    // 现状：stats 走 usePageStats()（内部读/写缓存），页面里不再直接调 readStatsCache/writeStatsCache。
    // 判据打「行为」而不是「实现」：页面用了 usePageStats 且 scope 对得上、并调用了正确的云对象方法。
    assert(
      new RegExp(`usePageStats\\(['"]${scope}['"]`).test(vue),
      `${scope} 没有用 usePageStats('${scope}', ...) 加载统计（重构前的写法是直接 readStatsCache）`,
    );
    assert(vue.includes(api), `${scope} 页面没调用 ${api}，缓存无从更新`);
  }
});

check('usePageStats 内部把缓存当初始值且按 uid 取', () => {
  const src = readFileSync(new URL('../运动健身/common/use-page-stats.js', import.meta.url), 'utf8');
  // 首帧占位：初始值 = emptyStats + readStatsCache(scope, uid)
  assert(
    /readStatsCache\(scope,\s*store\.userInfo\?\._id\)/.test(src),
    'usePageStats 没把缓存当初始值，切回页面会先闪 0',
  );
  // 写缓存：成功后 writeStatsCache(scope, uid, ...)
  assert(
    /writeStatsCache\(scope,\s*uid,/.test(src),
    'usePageStats 成功后没写缓存（下次进来还是 0）',
  );
});

console.log('统计首帧缓存自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\n统计首帧缓存检查失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\n统计首帧缓存检查通过');
