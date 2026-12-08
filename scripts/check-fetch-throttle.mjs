// onShow 云函数拉取节流自检：
// 1) throttledFetch 行为正确（60 秒内重复调用被跳过，窗口外放行，scope 独立）
// 2) 三个 tab 页的 onShow 真的走了节流器（不是只在 stats-cache 里定义没人用）
// 3) 主动操作（打卡 / 查看全部 / 换一版）没有被节流
// 用法：node scripts/check-fetch-throttle.mjs（退出码 1 = 有检查失败）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CACHE_PATH = join(ROOT, '运动健身', 'common', 'stats-cache.js');

const results = [];
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const check = async (name, fn) => {
  try {
    await fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, msg: e.message });
  }
};

// 在 vm 沙箱里加载真 stats-cache.js（ES module 转 CommonJS 跑）
const loadCache = () => {
  const src = readFileSync(CACHE_PATH, 'utf8')
    .replace(/export function (\w+)/g, 'exports.$1 = function')
    .replace(/export const (\w+) =/g, 'exports.$1 =');
  const sandbox = { exports: {}, console, uni: { getStorageSync: () => '', setStorageSync: () => {}, getStorageInfoSync: () => ({ keys: [] }), removeStorageSync: () => {} } };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: CACHE_PATH });
  return sandbox.exports;
};

await check('throttledFetch：60 秒内重复调用被跳过，窗口外放行，scope 互不影响', () => {
  const cache = loadCache();
  assert(typeof cache.throttledFetch === 'function', 'stats-cache.js 缺少 throttledFetch 导出');
  let calls = 0;
  const fn = () => { calls += 1; };
  const t0 = 1_000_000;
  assert(cache.throttledFetch('home', fn, t0) === true, '首次应放行');
  assert(calls === 1, '首次应执行一次');
  assert(cache.throttledFetch('home', fn, t0 + 30_000) === false, '30 秒重复应被跳过');
  assert(calls === 1, '30 秒重复不应执行');
  assert(cache.throttledFetch('home', fn, t0 + 61_000) === true, '61 秒应放行');
  assert(calls === 2, '61 秒应再执行');
  // 另一个页面不受 home 的计时影响
  assert(cache.throttledFetch('records', fn, t0 + 61_500) === true, 'records 首次应放行');
  assert(calls === 3, 'records 首次应执行');
  // resetThrottle 后立刻放行
  cache.resetThrottle();
  assert(cache.throttledFetch('home', fn, t0 + 62_000) === true, 'reset 后应放行');
});

await check('三个 tab 页的 onShow 都走了节流器', () => {
  const pages = [
    ['运动健身/pages/home/home.vue', 'home'],
    ['运动健身/pages/records/records.vue', 'records'],
    ['运动健身/pages/profile/profile.vue', 'profile'],
  ];
  for (const [file, scope] of pages) {
    const vue = readFileSync(join(ROOT, file), 'utf8');
    assert(vue.includes('throttledFetch'), `${file} 未 import throttledFetch`);
    const m = vue.match(/onShow\(\(\) => \{[^}]*throttledFetch\('([^']+)'/);
    assert(m, `${file} 的 onShow 未调用 throttledFetch`);
    assert(m[1] === scope, `${file} 节流 scope 应为 '${scope}'，实际 '${m[1]}'`);
  }
});

await check('主动操作（打卡 / 查看全部 / AI 换一版）没有被节流', () => {
  const records = readFileSync(join(ROOT, '运动健身/pages/records/records.vue'), 'utf8');
  // toggleShowAll / toggleCheckin 里不允许出现 throttledFetch
  for (const fn of ['toggleShowAll', 'toggleCheckin']) {
    const m = records.match(new RegExp(`const ${fn}[\\s\\S]*?\\n\\}`));
    assert(m, `records.vue 缺少 ${fn}`);
    assert(!m[0].includes('throttledFetch'), `${fn} 不应走节流（主动操作要实时）`);
  }
  const card = readFileSync(join(ROOT, '运动健身/components/ai-plan-card.vue'), 'utf8');
  assert(!card.includes('throttledFetch'), 'AI 换一版按钮不应走节流');
});

console.log('onShow 拉取节流自检：');
const failed = [];
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) failed.push(`${r.name}: ${r.msg}`);
}
if (failed.length) {
  console.error('\n失败项：\n' + failed.join('\n'));
  process.exit(1);
}
console.log(`\n全部 ${results.length}/${results.length} 项通过`);
