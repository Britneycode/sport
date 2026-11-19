<template>
  <view class="page">
    <!-- Hero 大图区 -->
    <view class="detail-hero">
      <image class="hero-img" :src="heroImage" mode="aspectFill" @error="heroImage = PLACEHOLDER_COVER" />
      <view class="detail-shade"></view>

      <!-- 顶部操作按钮 -->
      <view class="detail-actions" :style="{ top: (statusBarHeight + 16) + 'px' }">
        <view class="glass-action" @click="goBack"><image class="icon" src="/static/icons/arrow-white.png" /></view>
        <view class="glass-action" :class="{ favorite: isFav }" @click="toggleFavorite">
          <image class="icon" src="/static/icons/heart-white.png" />
        </view>
      </view>

      <!-- Hero 文案 -->
      <view class="detail-hero-copy">
        <view class="image-tag">{{ displayCategory }}</view>
        <view class="detail-title">{{ displayTitle }}</view>
        <view class="detail-subtitle">{{ displaySubtitle }}</view>
      </view>
    </view>

    <scroll-view scroll-y class="page-scroll">
      <!-- 统计数据 -->
      <view class="detail-stats card">
        <view>
          <image class="icon blue-color" src="/static/icons/clock-blue.png" />
          <text class="stat-num">{{ course?.duration || 0 }}</text>
          <text class="stat-label">分钟</text>
        </view>
        <view>
          <image class="icon blue-color" src="/static/icons/fire-blue.png" />
          <text class="stat-num">{{ course?.calories || 0 }}</text>
          <text class="stat-label">千卡</text>
        </view>
        <view>
          <image class="icon blue-color" src="/static/icons/bolt-blue.png" />
          <text class="stat-num">{{ displayCategory }}</text>
          <text class="stat-label">类型</text>
        </view>
        <view>
          <image class="icon blue-color" src="/static/icons/book-blue.png" />
          <text class="stat-num">{{ course?.teacher || '待定' }}</text>
          <text class="stat-label">教练</text>
        </view>
      </view>

      <!-- 课程介绍 -->
      <view class="detail-section card">
        <view class="section-title-row">
          <view class="title-lg">课程介绍</view>
        </view>
        <view class="body-copy">{{ displayDescription }}</view>
      </view>

      <!-- 训练流程 -->
      <view class="detail-section card">
        <view class="section-title-row">
          <view class="title-lg">训练流程</view>
          <view class="meta">共 {{ phases.length }} 个阶段</view>
        </view>
        <view v-if="phases.length" class="lesson-list">
          <view
            v-for="(phase, idx) in phases"
            :key="phase.id"
            class="lesson-row"
            :class="{ active: idx === 0 }"
          >
            <image v-if="phase.image" class="lesson-thumb" :src="phase.image" mode="aspectFill" />
            <view v-else class="lesson-index">{{ phase.id }}</view>
            <view class="lesson-info">
              <view class="title-md">{{ phase.name }}</view>
              <view class="meta">{{ phase.time }}</view>
            </view>
            <image class="icon-play-small" src="/static/icons/play-small-muted.png" />
          </view>
        </view>
        <view v-else class="empty-copy">课程时长待补充</view>
      </view>

      <!-- 教练卡片 -->
      <view class="detail-section card coach-card">
        <view class="coach-profile">
          <view class="coach-avatar">
            <image src="/static/images/avatar-placeholder.png" mode="aspectFill" />
          </view>
          <view>
            <view class="title-md">{{ course?.teacher || '教练待定' }}</view>
            <view class="meta">{{ course?.category ? '专注' + course.category + '训练' : '课程教练' }}</view>
          </view>
        </view>
      </view>

      <view class="bottom-placeholder"></view>
    </scroll-view>

    <!-- 底部固定操作栏 -->
    <view class="detail-bottom">
      <view
        class="btn-primary start-btn"
        :class="{ started: !!activeRecord, pending: trainingPending }"
        @click="onTraining"
      >
        <image class="icon" :src="activeRecord ? '/static/icons/pause-white.png' : '/static/icons/play-white.png'" />
        {{ trainingLabel }}
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'

const PLACEHOLDER_COVER = '/static/images/cover-placeholder.png'
const userApi = uniCloud.importObject('sport-user', { customUI: true })

const statusBarHeight = ref(20)
onMounted(() => {
  uni.getWindowInfo({ success: (res) => { statusBarHeight.value = res.statusBarHeight || 20 } })
})

const course = ref(null)
const loadFailed = ref(false)
const heroImage = ref(PLACEHOLDER_COVER)
const isFav = ref(false)
const activeRecord = ref(null)
const favoritePending = ref(false)
const trainingPending = ref(false)
const trainingLabel = computed(() => activeRecord.value ? '结束并保存' : '开始训练')

const mapCourse = (item) => ({
  id: item._id,
  title: item.title || '未命名课程',
  description: item.description || '暂无课程介绍',
  category: item.category || '',
  duration: Number(item.duration) || 0,
  calories: Number(item.calories) || 0,
  teacher: item.teacher || '',
  image: item.cover_images?.[0]?.url || PLACEHOLDER_COVER,
  lessons: Array.isArray(item.lessons) ? item.lessons : []
})

const ensureLogin = () => {
  if (store.userInfo?._id) return true
  uni.showModal({
    title: '请先登录',
    content: '登录后才能收藏课程和保存训练记录。',
    confirmText: '去登录',
    success: (res) => {
      if (!res.confirm) return
      uni.navigateTo({ url: '/uni_modules/uni-id-pages/pages/login/login-withoutpwd' })
    }
  })
  return false
}

const loadCourseState = async () => {
  if (!course.value?.id || !store.userInfo?._id) return
  try {
    const state = await userApi.getCourseState(course.value.id)
    isFav.value = !!state.favorite
    activeRecord.value = state.activeRecord || null
  } catch (e) {
    console.error('[sport-user] getCourseState failed', e)
  }
}

onLoad(async (options) => {
  const courseId = options?.id ? decodeURIComponent(options.id) : ''
  try {
    const courseApi = uniCloud.importObject('sport-course')
    // 有 id 直接按 id 取单门；没 id 才退回列表取第一门
    const selected = courseId
      ? (await courseApi.getDetail(courseId)).course
      : ((await courseApi.getList()).list || [])[0]
    if (!selected) {
      loadFailed.value = true
      uni.showToast({ title: '未找到该课程', icon: 'none' })
      return
    }
    course.value = mapCourse(selected)
    heroImage.value = course.value.image
    await loadCourseState()
  } catch (e) {
    loadFailed.value = true
    console.error('[sport-course] getDetail failed', e)
    uni.showToast({ title: '课程加载失败，请稍后重试', icon: 'none' })
  }
})

const displayTitle = computed(() => {
  if (course.value?.title) return course.value.title
  return loadFailed.value ? '课程未找到' : '课程加载中'
})
const displayCategory = computed(() => course.value?.category || '精品课程')
const displayDescription = computed(() => {
  if (course.value?.description) return course.value.description
  return loadFailed.value ? '课程信息加载失败，请返回课程库重试。' : '正在加载课程信息…'
})
const displaySubtitle = computed(() => {
  const text = course.value?.description || ''
  if (!text) return displayDescription.value
  return text.length > 42 ? `${text.slice(0, 42)}…` : text
})

const phases = computed(() => {
  const lessons = Array.isArray(course.value?.lessons) ? course.value.lessons.filter((l) => l && l.name) : []
  if (lessons.length) {
    return lessons.map((l, i) => ({
      id: String(i + 1).padStart(2, '0'),
      name: l.name,
      time: `${l.duration || 0} 秒`,
      image: lessonImageUrl(l.image)
    }))
  }
  // 没配训练动作的课程退回按时长生成的三阶段流程
  const total = Number(course.value?.duration) || 0
  if (!total) return []
  const warm = Math.max(2, Math.round(total * 0.15))
  const cool = Math.max(2, Math.round(total * 0.15))
  const main = Math.max(0, total - warm - cool)
  return [
    { id: '01', name: '动态热身', time: `${warm} 分钟`, image: '' },
    { id: '02', name: '主训练', time: `${main} 分钟`, image: '' },
    { id: '03', name: '放松拉伸', time: `${cool} 分钟`, image: '' }
  ]
})

// 动作图片兼容云存储 fileID 与直链 url 两种存法
const lessonImageUrl = (image) => {
  if (!image) return ''
  if (typeof image === 'string') return image
  if (Array.isArray(image)) image = image[0]
  return image?.url || image?.path || ''
}

const toggleFavorite = async () => {
  if (!course.value?.id || favoritePending.value) return
  if (!ensureLogin()) return
  favoritePending.value = true
  try {
    const { favorite } = await userApi.toggleFavorite(course.value.id)
    isFav.value = favorite
    uni.showToast({ title: favorite ? '已收藏' : '已取消收藏', icon: 'none' })
  } catch (e) {
    console.error('[sport-user] toggleFavorite failed', e)
    uni.showToast({ title: e.errMsg || '收藏操作失败', icon: 'none' })
  } finally {
    favoritePending.value = false
  }
}

const onTraining = async () => {
  if (!course.value?.id || trainingPending.value) return
  if (!ensureLogin()) return
  trainingPending.value = true
  try {
    if (!activeRecord.value) {
      const { record } = await userApi.startTraining(course.value.id)
      activeRecord.value = record
      uni.showToast({ title: '训练已开始，结束后再次点击保存', icon: 'none' })
      return
    }
    const { record } = await userApi.finishTraining(activeRecord.value.id)
    activeRecord.value = null
    uni.showToast({ title: `已保存 ${record.duration} 分钟训练`, icon: 'none' })
  } catch (e) {
    console.error('[sport-user] training failed', e)
    uni.showToast({ title: e.errMsg || '训练记录保存失败', icon: 'none' })
  } finally {
    trainingPending.value = false
  }
}

const goBack = () => {
  uni.navigateBack({ delta: 1 })
}
</script>

<style>
.page {
  min-height: 100vh;
  background: var(--canvas);
  display: flex;
  flex-direction: column;
}
.page-scroll {
  flex: 1;
  padding: 32rpx;
}
.bottom-placeholder { height: 220rpx; }

/* Hero */
.detail-hero {
  height: 860rpx;
  position: relative;
  color: white;
  overflow: hidden;
}
.hero-img {
  width: 100%;
  height: 100%;
}
.detail-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(5, 17, 42, 0.35), rgba(5, 17, 42, 0.08) 35%, rgba(5, 17, 42, 0.85));
}
.detail-actions {
  position: absolute;
  left: 32rpx;
  right: 32rpx;
  display: flex;
  justify-content: space-between;
}
.glass-action {
  width: 88rpx;
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: white;
  background: rgba(12, 27, 58, 0.35);
  border: 2rpx solid rgba(255, 255, 255, 0.3);
  backdrop-filter: blur(20rpx);
}
.glass-action.favorite {
  background: var(--orange);
  border-color: var(--orange);
}
.detail-hero-copy {
  position: absolute;
  left: 40rpx;
  right: 40rpx;
  bottom: 56rpx;
}
.image-tag {
  display: inline-flex;
  padding: 12rpx 24rpx;
  border-radius: var(--radius);
  color: white;
  background: var(--orange);
  margin-bottom: 24rpx;
  font-size: 22rpx;
  font-weight: 700;
}
.detail-title {
  font-size: 60rpx;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.15;
}
.detail-subtitle {
  margin-top: 16rpx;
  color: rgba(255, 255, 255, 0.72);
  font-size: 24rpx;
  line-height: 1.6;
}

/* 统计数据 */
.detail-stats {
  display: flex;
  padding: 28rpx 12rpx;
  margin-bottom: 24rpx;
}
.detail-stats view {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  border-right: 2rpx solid var(--line);
}
.detail-stats view:last-child { border-right: none; }
.blue-color {
  width: 32rpx;
  height: 32rpx;
  margin-bottom: 8rpx;
}
.stat-num {
  max-width: 100%;
  padding: 0 6rpx;
  font-size: 32rpx;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stat-label {
  font-size: 20rpx;
  color: var(--muted);
}

/* Section 通用 */
.detail-section {
  padding: 36rpx;
  margin-bottom: 24rpx;
}
.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24rpx;
}
.title-lg {
  font-size: 38rpx;
  font-weight: 800;
  color: var(--ink);
}
.title-md {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--ink);
}
.meta {
  color: var(--muted);
  font-size: 24rpx;
}

/* 课程介绍 */
.body-copy {
  color: #54627d;
  font-size: 26rpx;
  line-height: 1.9;
}

/* 训练流程 */
.lesson-list {
  display: flex;
  flex-direction: column;
}
.lesson-row {
  min-height: 128rpx;
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 16rpx;
  border-bottom: 2rpx solid var(--line);
  color: var(--muted);
}
.lesson-row:last-child { border-bottom: none; }
.lesson-row.active {
  color: var(--blue);
  background: var(--blue-soft);
  border-radius: var(--radius);
  border: none;
}
.lesson-thumb {
  width: 72rpx;
  height: 72rpx;
  border-radius: 12rpx;
  flex-shrink: 0;
}
.lesson-index {
  font-size: 28rpx;
  font-weight: 800;
  width: 80rpx;
  flex-shrink: 0;
}
.lesson-info { flex: 1; min-width: 0; }
.icon-play-small {
  width: 40rpx;
  height: 40rpx;
  flex-shrink: 0;
}
.empty-copy {
  padding: 40rpx 0;
  text-align: center;
  color: var(--muted);
  font-size: 24rpx;
}

/* 教练卡片 */
.coach-profile {
  display: flex;
  align-items: center;
  gap: 20rpx;
}
.coach-avatar {
  width: 108rpx;
  height: 108rpx;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
}
.coach-avatar image {
  width: 100%;
  height: 100%;
}

/* 底部固定栏 */
.detail-bottom {
  position: fixed;
  z-index: 10;
  left: 0;
  right: 0;
  bottom: 0;
  min-height: 148rpx;
  padding: 20rpx 32rpx;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(255, 255, 255, 0.96);
  border-top: 2rpx solid var(--line);
  backdrop-filter: blur(32rpx);
}
.start-btn {
  flex: 1;
  width: 100%;
  min-width: 0;
}
.start-btn.started {
  background: var(--orange);
  box-shadow: 0 16rpx 44rpx rgba(255, 122, 26, 0.28);
}
.start-btn.pending {
  opacity: 0.7;
}

/* 全局 btn-primary 已在 App.vue 定义 */
</style>
