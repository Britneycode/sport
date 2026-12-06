import { ref } from 'vue'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import { readStatsCache, writeStatsCache } from '@/common/stats-cache.js'

/**
 * 统一管理小程序用户统计页（首页 / 训练记录 / 个人中心）的首帧缓存、
 * 未登录重置与异步刷新，消除三个页面里的重复样板代码。
 */
export function useUserPage(scope, emptyFactory, fetcher, errorText = '数据加载失败') {
  const uidOf = () => store.userInfo?._id || ''
  const data = ref({
    ...emptyFactory(),
    ...(readStatsCache(scope, uidOf()) || {})
  })
  const loading = ref(false)

  const refresh = async () => {
    const uid = uidOf()
    if (!uid) {
      data.value = emptyFactory()
      return null
    }
    loading.value = true
    try {
      const next = await fetcher()
      if (next && typeof next === 'object') {
        data.value = { ...data.value, ...next }
        writeStatsCache(scope, uid, data.value)
      }
      return data.value
    } catch (e) {
      console.error(`[useUserPage:${scope}] failed`, e)
      uni.showToast({ title: e?.errMsg || errorText, icon: 'none' })
      return null
    } finally {
      loading.value = false
    }
  }

  return { data, loading, refresh }
}
