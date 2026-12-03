/**
 * 统计数据的首帧缓存。
 *
 * 为什么需要：
 * 首页 / 训练记录 / 个人中心的统计都来自云对象，而 onShow 里的请求是异步的。
 * 页面被重建时（切 tab、从小程序后台切回来）组件先按初始值渲染 —— 也就是一排 0，
 * 等请求回来才跳成真实数字，看起来像「数据丢了又重新出现」。
 *
 * 做法：请求成功后把结果存一份，下次进页面先用它当初始值。
 * 缓存只用于首帧占位，onShow 照常发请求覆盖，不会拿旧数据冒充最新数据。
 *
 * 键里带 userId：换账号登录不会看到上一个人的统计。
 */

const PREFIX = 'sport-stats-cache:'

const keyOf = (scope, uid) => `${PREFIX}${scope}:${uid || 'guest'}`

/**
 * 读缓存。没有、读失败、结构不对都返回 null，调用方原样用默认值。
 * @param {string} scope 页面标识，如 'home' / 'records' / 'profile'
 * @param {string} uid 当前用户 _id
 */
export function readStatsCache(scope, uid) {
  try {
    const cached = uni.getStorageSync(keyOf(scope, uid))
    if (cached && typeof cached === 'object' && !Array.isArray(cached)) return cached
    return null
  } catch (e) {
    return null
  }
}

/**
 * 写缓存。存不下（配额满）就算了，不能因为缓存失败影响正常渲染。
 * @param {string} scope 页面标识
 * @param {string} uid 当前用户 _id
 * @param {object} data 服务端返回的统计结果
 */
export function writeStatsCache(scope, uid, data) {
  if (!data || typeof data !== 'object') return
  try {
    uni.setStorageSync(keyOf(scope, uid), data)
  } catch (e) {
    // 存储配额满 / 隐私模式禁用 storage —— 只是少了首帧占位，不影响功能
  }
}

/**
 * 退出登录时清掉，避免下一个登录的账号看到上一个人的缓存。
 * 页面自己在 onShow 里带对了 uid 就够，这里是额外一道保险。
 */
export function clearStatsCache() {
  try {
    const info = uni.getStorageInfoSync()
    for (const key of (info && info.keys) || []) {
      if (key.startsWith(PREFIX)) uni.removeStorageSync(key)
    }
  } catch (e) {
    // 同上：清理失败不影响主流程
  }
}
