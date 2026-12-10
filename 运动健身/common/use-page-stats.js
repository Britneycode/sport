/**
 * 页面统计的「读缓存 → 拉取 → 写缓存」一套，封装成一个 composable。
 *
 * 为什么有这个：home / records / profile 三个页面的 stats 加载是同一段流程 —
 * ① 初始化时先从 stats-cache 读上次结果当首帧占位（避免切页先闪 0）
 * ② onShow 里 throttledFetch 节流拉取
 * ③ 成功后写回缓存
 * 这段三步任何新页面都要抄一遍，抄漏一步就回到「切页闪 0」或「重复打 FC」。
 *
 * 用法：
 *   const EMPTY_STATS = { weekCount: 0, ... }
 *   const { stats, loadStats } = usePageStats('home', EMPTY_STATS, async (uid) => {
 *     const data = await userApi.getHome()
 *     return { stats: { ...data } }   // 也可以带 extra：{ stats, extra: { records: data.recent } }
 *   })
 *   onShow(() => { throttledFetch('home', loadStats) })
 *
 * loadStats 返回 true/false（是否拉到了新数据），拉失败不抛错、不吞缓存，
 * 页面可以据此开 toast / offline 标志。
 */
import { ref } from 'vue'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import { readStatsCache, writeStatsCache } from '@/common/stats-cache.js'

/**
 * @param {string} scope 页面标识（如 'home' / 'records' / 'profile'）
 * @param {object} emptyStats 未登录 / 无缓存时的初始 stats
 * @param {(uid: string) => Promise<{ stats: object, cacheStats?: object }>} fetcher
 *   拉取函数：返回新的 stats、可选的要单独写进缓存的 stats（cacheStats，默认 = stats）。
 * @param {{ onError?: (e: unknown) => void }} [options]
 *   onError：拉取失败时调用（toast / offline 标志 / 静默）。不给就只打 console。
 * @returns {{ stats: import('vue').Ref<object>, loadStats: () => Promise<boolean> }}
 */
export function usePageStats(scope, emptyStats, fetcher, options = {}) {
  // 首帧占位：先用上次缓存，避免切页先闪 0 再跳成真实数字
  const stats = ref({ ...emptyStats, ...(readStatsCache(scope, store.userInfo?._id) || {}) })

  const loadStats = async () => {
    const uid = store.userInfo?._id
    if (!uid) {
      stats.value = { ...emptyStats }
      return false
    }
    try {
      const result = await fetcher(uid)
      stats.value = { ...stats.value, ...(result.stats || {}) }
      // 默认写 stats；fetcher 可以单独给 cacheStats（比如只缓存前 5 条记录）
      writeStatsCache(scope, uid, result.cacheStats ?? stats.value)
      return true
    } catch (e) {
      // 拉失败保留缓存的首帧占位，不清空 —— 云端挂了用户也能看到上次的数据
      console.error(`[${scope}] usePageStats 拉取失败`, e)
      if (typeof options.onError === 'function') options.onError(e)
      return false
    }
  }

  return { stats, loadStats }
}
