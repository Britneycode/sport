<template>
  <view class="page">
    <!-- 自定义导航栏 -->
    <view class="nav-bar">
      <view class="nav-status-bar" :style="{ height: statusBarHeight + 'px' }"></view>
      <view class="nav-content">
        <view class="nav-left">
          <view class="eyebrow">{{ todayLabel }}</view>
          <view class="display-title">{{ greeting }}</view>
          <view class="subtitle">今天也要保持热爱，动起来吧</view>
        </view>
        <view class="icon-action notification" @click="onNotification">
          <image class="icon" src="/static/icons/bell-ink.png" />
          <view v-if="stats.unreadCount" class="dot"></view>
        </view>
      </view>
    </view>

    <scroll-view scroll-y class="page-scroll">
      <!-- 云端不可用时的离线提示（配额耗尽/断网时给用户一个交代，不是空白页） -->
      <view v-if="offline" class="offline-banner">云端服务暂不可用，展示的是本地缓存数据</view>

      <!-- Hero 今日训练与本周计划卡片 -->
      <view class="hero-card" @click="openDetail(featuredCourse)">
        <image class="hero-bg" :src="heroImage" mode="aspectFill" @error="heroImage = PLACEHOLDER_COVER" />
        <view class="hero-overlay"></view>
        <view class="hero-content">
          <view class="hero-kicker">今日训练 · 第 {{ todayPlanDay }} 天</view>
          <view class="hero-title">{{ featuredCourse?.title || '课程加载中' }}</view>
          <view class="hero-meta">
            <view class="meta-item"><image class="icon" src="/static/icons/clock-white.png" /> {{ featuredCourse?.duration || 0 }} 分钟</view>
            <view class="meta-sep"></view>
            <view class="meta-item"><image class="icon" src="/static/icons/fire-white.png" /> 约 {{ featuredCourse?.calories || 0 }} 千卡</view>
          </view>
          <view class="btn-primary btn-orange hero-btn">
            <image class="icon" src="/static/icons/play-white.png" /> 开始训练
          </view>
          <view class="hero-plan" @click.stop="openTrainingPlan">
            <view class="hero-plan-head">
              <text class="hero-plan-label">{{ heroPlanLabel }}</text>
              <text class="hero-plan-num">{{ heroPlanMetric }}</text>
            </view>
            <view class="hero-plan-track">
              <view class="hero-plan-fill" :style="{ width: planProgress + '%' }"></view>
            </view>
          </view>
        </view>
      </view>

      <!-- 进行中训练悬浮恢复条 -->
      <ActiveSessionBar :session="stats.activeSession" />

      <!-- AI 本周训练计划 -->
      <AiPlanCard />

      <!-- 指标数据 -->
      <view class="metrics-grid">
        <view class="metric-card">
          <view class="metric-icon blue"><image class="icon" src="/static/icons/clock-blue.png" /></view>
          <view class="metric-body">
            <view class="metric-value">{{ stats.todayMinutes }}<text>分钟</text></view>
            <view class="meta">今日训练</view>
          </view>
          <view v-if="stats.todayTrend !== '—'" class="trend">{{ stats.todayTrend }}</view>
        </view>
        <view class="metric-card">
          <view class="metric-icon orange"><image class="icon" src="/static/icons/fire-orange.png" /></view>
          <view class="metric-body">
            <view class="metric-value">{{ stats.todayCalories }}<text>千卡</text></view>
            <view class="meta">今日消耗</view>
          </view>
          <view v-if="stats.calorieTrend !== '—'" class="trend">{{ stats.calorieTrend }}</view>
        </view>
        <view class="metric-card wide-metric">
          <view class="metric-icon light"><image class="icon" src="/static/icons/bolt-green.png" /></view>
          <view class="metric-body">
            <view class="metric-value">{{ stats.continuousDays }}<text>天</text></view>
            <view class="meta">连续打卡</view>
          </view>
          <view class="streak-dots">
            <view v-for="n in 7" :key="n" class="streak-dot" :class="{ active: n <= stats.streakDots }"></view>
          </view>
        </view>
      </view>

      <!-- 为你推荐 -->
      <view class="section">
        <view class="section-title">
          <view class="title-lg">为你推荐</view>
          <view class="text-action" @click="openCourses">查看全部 <image class="icon" src="/static/icons/chevron-blue.png" /></view>
        </view>
        <view v-if="recommendError" class="course-empty">课程加载失败，请稍后重试</view>
        <view v-else class="course-grid">
          <view v-for="item in recommendCourses" :key="item.id" class="card course-card" @click="openDetail(item)">
            <view class="course-image">
              <image :src="courseImageUrl(item)" mode="aspectFill" lazy-load @error="item.image = PLACEHOLDER_COVER" />
              <view v-if="item.badge" class="image-tag">{{ item.badge }}</view>
              <view class="play-orb"><image class="icon" src="/static/icons/play-white.png" /></view>
            </view>
            <view class="course-copy">
              <view class="title-md">{{ item.title }}</view>
              <view class="meta">{{ item.meta }}</view>
            </view>
          </view>
        </view>
      </view>

      <!-- 本周活跃 -->
      <view class="section">
        <view class="section-title">
          <view class="title-lg">本周活跃</view>
          <view class="text-action" @click="openRecords">详情 <image class="icon" src="/static/icons/chevron-blue.png" /></view>
        </view>
        <view class="chart-card card">
          <view class="chart-head">
            <view>
              <view class="chart-value">{{ stats.weekMinutes }}<text>分钟</text></view>
              <view class="meta">累计训练时长</view>
            </view>
            <view class="trend">{{ stats.weekTrendText }}</view>
          </view>
          <view v-if="activeBarCaption" class="chart-focus">{{ activeBarCaption }}</view>
          <view class="mini-chart">
            <view v-for="(v, i) in stats.weekBars" :key="i" class="bar-wrap" @click="onSelectBar(i)">
              <view class="chart-bar" :style="{ height: v + '%' }" :class="{ highlight: i === activeBarIndex }"></view>
              <view class="chart-label" :class="{ active: i === activeBarIndex }">{{ stats.weekLabels[i] }}</view>
            </view>
          </view>
        </view>
      </view>

      <view class="bottom-placeholder"></view>
    </scroll-view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import { readStatsCache, writeStatsCache, throttledFetch } from '@/common/stats-cache.js'
import { resolveCloudUrls, pickMediaUrl } from '@/common/media.js'
import ActiveSessionBar from '@/components/active-session-bar.vue'
import AiPlanCard from '@/components/ai-plan-card.vue'

const PLACEHOLDER_COVER = '/static/images/cover-placeholder.png'
const userApi = uniCloud.importObject('sport-user', { customUI: true })

const statusBarHeight = ref(20)
const recommendCourses = ref([])
const recommendError = ref(false)
const offline = ref(false)
const coverUrlMap = ref({})
const selectedBar = ref(-1)

const EMPTY_STATS = {
  todayMinutes: 0,
  todayCalories: 0,
  todayTrend: '—',
  calorieTrend: '—',
  continuousDays: 0,
  streakDots: 0,
  weeklyGoal: 5,
  weeklyCompleted: 0,
  weekMinutes: 0,
  weekTrendText: '暂无上周数据',
  weekLabels: ['一', '二', '三', '四', '五', '六', '日'],
  weekBars: [8, 8, 8, 8, 8, 8, 8],
  weekDailyMinutes: [0, 0, 0, 0, 0, 0, 0],
  weekHighlight: -1,
  unreadCount: 0,
  planSummary: null,
  activeSession: null
}
// 先用上次的结果占位，避免切回页面时先闪一排 0 再跳成真实数字
const stats = ref({ ...EMPTY_STATS, ...(readStatsCache('home', store.userInfo?._id) || {}) })

const courseImageUrl = (item) => pickMediaUrl(item && item.image, coverUrlMap.value) || PLACEHOLDER_COVER

const loadRecommend = async () => {
  try {
    const { list } = await uniCloud.importObject('sport-course').getList()
    const mapped = (list || []).slice(0, 4).map(item => ({
      id: item._id,
      title: item.title || '未命名课程',
      badge: item.teacher || item.category || '',
      category: item.category || '',
      duration: Number(item.duration) || 0,
      calories: Number(item.calories) || 0,
      meta: `${item.duration || 0} 分钟 · ${item.calories || 0} 千卡`,
      image: item.cover_images?.[0] || PLACEHOLDER_COVER
    }))
    coverUrlMap.value = await resolveCloudUrls(
      mapped.map((item) => item.image),
      coverUrlMap.value
    )
    recommendCourses.value = mapped
    heroImage.value = courseImageUrl(mapped[0])
  } catch (e) {
    console.error('[sport-course] getList failed', e)
    recommendError.value = true
    offline.value = true
  }
}

const loadStats = async () => {
  const uid = store.userInfo?._id
  if (!uid) {
    stats.value = { ...EMPTY_STATS }
    return
  }
  try {
    const data = await userApi.getHome()
    stats.value = { ...stats.value, ...data }
    writeStatsCache('home', uid, stats.value)
  } catch (e) {
    console.error('[sport-user] getHome failed', e)
    // stats 保留 stats-cache 的首帧占位，不清空 —— 云端挂了用户也能看到上次的数据
    offline.value = true
    uni.showToast({ title: e.errMsg || '首页数据加载失败', icon: 'none' })
  }
}

onMounted(() => {
  uni.getWindowInfo({
    success: (res) => {
      statusBarHeight.value = res.statusBarHeight || 20
    }
  })
  loadRecommend()
})

onShow(() => {
  // 60 秒内重复切回首页不重复打云函数（配额保护），首帧缓存已经占位
  throttledFetch('home', loadStats)
  if (!recommendCourses.value.length) loadRecommend()
})

const now = new Date()
const weekMap = ['日', '一', '二', '三', '四', '五', '六']
const todayLabel = `${now.getMonth() + 1}月${now.getDate()}日 · 星期${weekMap[now.getDay()]}`
const greeting = computed(() => {
  const hour = new Date().getHours()
  const period = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  return `${period}，${store.userInfo.nickname || '健身达人'}`
})

const featuredCourse = computed(() => recommendCourses.value[0] || null)
const heroImage = ref(PLACEHOLDER_COVER)

const todayPlanDay = computed(() => {
  const goal = Math.max(1, Number(stats.value.weeklyGoal) || 5)
  const completed = Math.max(0, Number(stats.value.weeklyCompleted) || 0)
  return Math.min(goal, completed + 1)
})

const primaryPlan = computed(() => stats.value.planSummary?.primaryPlan || null)
const heroPlanLabel = computed(() => {
  const achieved = stats.value.planSummary?.achievedCount || 0
  const base = primaryPlan.value ? `训练计划 · ${primaryPlan.value.title}` : '本周计划'
  return achieved ? `${base}（★${achieved}成就）` : base
})
const heroPlanMetric = computed(() => {
  if (primaryPlan.value) {
    return `${primaryPlan.value.currentValue}/${primaryPlan.value.targetValue} ${primaryPlan.value.unit}`
  }
  return `${stats.value.weeklyCompleted}/${stats.value.weeklyGoal}`
})
const planProgress = computed(() => {
  if (primaryPlan.value) return Number(primaryPlan.value.progressPercent) || 0
  const goal = Math.max(1, Number(stats.value.weeklyGoal) || 5)
  const completed = Math.max(0, Number(stats.value.weeklyCompleted) || 0)
  return Math.min(100, Math.round((completed / goal) * 100))
})

const activeBarIndex = computed(() => (selectedBar.value >= 0 ? selectedBar.value : stats.value.weekHighlight))

const activeBarCaption = computed(() => {
  const idx = activeBarIndex.value
  if (idx < 0 || idx > 6) return ''
  const label = stats.value.weekLabels?.[idx] || ''
  const mins = Number(stats.value.weekDailyMinutes?.[idx]) || 0
  return `周${label} · ${mins} 分钟`
})

const onSelectBar = (index) => {
  selectedBar.value = index
}

const openDetail = (course) => {
  if (!course?.id) return
  uni.navigateTo({ url: `/pages/course-detail/course-detail?id=${encodeURIComponent(course.id)}` })
}
const openCourses = () => {
  uni.switchTab({ url: '/pages/courses/courses' })
}
const openRecords = () => {
  uni.switchTab({ url: '/pages/records/records' })
}
const openTrainingPlan = () => {
  uni.navigateTo({ url: '/pages/training-plan/training-plan' })
}
const onNotification = async () => {
  try {
    const { message } = await userApi.readLatestMessage()
    if (!message) {
      uni.showModal({ title: '消息通知', content: '暂无未读消息。完成训练或达成周目标后会自动生成通知。', showCancel: false })
      return
    }
    uni.showModal({ title: message.title, content: message.content, showCancel: false })
    await loadStats()
  } catch (e) {
    console.error('[sport-user] readLatestMessage failed', e)
    uni.showToast({ title: e.errMsg || '消息加载失败', icon: 'none' })
  }
}
</script>

<style>
/* === 页面整体 === */
.page {
  min-height: 100vh;
  background: var(--canvas);
  display: flex;
  flex-direction: column;
}
.page-scroll {
  flex: 1;
  padding: 0 32rpx 0;
}
.bottom-placeholder {
  height: 200rpx;
}

/* === 导航栏 === */
.nav-bar {
  background: var(--canvas);
  padding: 0 32rpx 24rpx;
}
.nav-status-bar {
  width: 100%;
}
.nav-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding-top: 16rpx;
}
.eyebrow {
  color: var(--blue);
  font-size: 26rpx;
  font-weight: 700;
  margin-bottom: 8rpx;
}
.display-title {
  font-size: 48rpx;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--ink);
}
.subtitle {
  color: var(--muted);
  font-size: 26rpx;
  margin-top: 12rpx;
}
.icon-action {
  width: 88rpx;
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: var(--ink);
  background: var(--surface);
  border: 2rpx solid var(--line);
  position: relative;
  flex-shrink: 0;
}
.notification .dot {
  position: absolute;
  width: 14rpx;
  height: 14rpx;
  border-radius: 50%;
  background: var(--orange);
  top: 22rpx;
  right: 22rpx;
  box-shadow: 0 0 0 4rpx white;
}

/* === 离线提示横幅 === */
.offline-banner {
  margin-top: 20rpx;
  padding: 16rpx 24rpx;
  border-radius: var(--radius);
  background: #fff7ed;
  border: 2rpx solid #fed7aa;
  color: #c2410c;
  font-size: 22rpx;
  text-align: center;
}

/* === 课程加载失败兜底 === */
.course-empty {
  padding: 60rpx 0;
  text-align: center;
  color: var(--muted);
  font-size: 26rpx;
}

/* === Hero 卡片 === */
.hero-card {
  height: 820rpx;
  position: relative;
  overflow: hidden;
  border-radius: 24rpx;
  color: white;
  margin-top: 24rpx;
  box-shadow: 0 16rpx 64rpx rgba(28, 53, 105, 0.12);
}
.hero-bg {
  width: 100%;
  height: 100%;
}
.hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(8, 23, 58, 0.18), rgba(8, 23, 58, 0.92));
}
.hero-content {
  position: absolute;
  left: 40rpx;
  right: 40rpx;
  bottom: 44rpx;
}
.hero-kicker {
  display: inline-flex;
  padding: 12rpx 20rpx;
  border-radius: var(--radius);
  background: rgba(255, 255, 255, 0.14);
  font-size: 24rpx;
  font-weight: 600;
}
.hero-title {
  margin-top: 24rpx;
  font-size: 56rpx;
  font-weight: 800;
  line-height: 1.2;
}
.hero-meta {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-top: 16rpx;
  font-size: 26rpx;
  color: rgba(255, 255, 255, 0.82);
}
.meta-item {
  display: flex;
  align-items: center;
  gap: 8rpx;
}
.meta-sep {
  width: 2rpx;
  height: 24rpx;
  background: rgba(255, 255, 255, 0.3);
}
.hero-btn {
  margin-top: 32rpx;
}
.hero-plan {
  margin-top: 36rpx;
  padding-top: 24rpx;
  border-top: 2rpx solid rgba(255, 255, 255, 0.14);
}
.hero-plan-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 24rpx;
  margin-bottom: 14rpx;
}
.hero-plan-label {
  color: rgba(255, 255, 255, 0.78);
}
.hero-plan-num {
  color: white;
  font-weight: 700;
}
.hero-plan-track {
  height: 10rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.18);
  overflow: hidden;
}
.hero-plan-fill {
  height: 100%;
  border-radius: 999rpx;
  background: var(--orange);
  transition: width 0.3s ease;
}

/* === 指标数据 === */
.metrics-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 16rpx;
  margin: 32rpx 0 48rpx;
}
.metric-card {
  width: calc(50% - 8rpx);
  min-height: 208rpx;
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 40rpx 20rpx 24rpx;
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  position: relative;
}
.wide-metric {
  width: 100%;
  min-height: 168rpx;
}
.metric-icon {
  width: 72rpx;
  height: 72rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  flex-shrink: 0;
}
.metric-icon.blue { color: var(--blue); background: var(--blue-soft); }
.metric-icon.orange { color: var(--orange); background: var(--orange-soft); }
.metric-icon.light { color: var(--success); background: #eafaf4; }
.metric-body { flex: 1; min-width: 0; }
.metric-value {
  font-size: 40rpx;
  font-weight: 800;
  line-height: 1.2;
  color: var(--ink);
  white-space: nowrap;
}
.metric-value text {
  font-size: 22rpx;
  font-weight: 500;
  color: var(--muted);
  margin-left: 4rpx;
}
.metric-card .meta {
  font-size: 22rpx;
  margin-top: 6rpx;
}
.trend {
  position: absolute;
  top: 16rpx;
  right: 16rpx;
  color: var(--success);
  background: #eafaf4;
  padding: 4rpx 12rpx;
  border-radius: var(--radius);
  font-size: 18rpx;
  font-weight: 700;
  white-space: nowrap;
}
.streak-dots {
  display: flex;
  gap: 8rpx;
  flex-shrink: 0;
}
.streak-dot {
  width: 14rpx;
  height: 48rpx;
  border-radius: 12rpx;
  background: var(--line);
}
.streak-dot.active { background: var(--blue); }

/* === Section 通用 === */
.section {
  margin-bottom: 40rpx;
}

/* === 课程卡片 === */
.course-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 20rpx;
}
.course-card {
  width: calc(50% - 10rpx);
}
.course-image {
  position: relative;
  height: 264rpx;
  overflow: hidden;
}
.course-image image {
  width: 100%;
  height: 100%;
}
.course-image::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 40%, rgba(5, 17, 42, 0.35));
}
.image-tag {
  position: absolute;
  z-index: 2;
  top: 20rpx;
  left: 20rpx;
  padding: 8rpx 16rpx;
  border-radius: var(--radius);
  color: white;
  background: rgba(15, 28, 56, 0.68);
  font-size: 20rpx;
  font-weight: 600;
}
.play-orb {
  position: absolute;
  z-index: 2;
  right: 20rpx;
  bottom: 20rpx;
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: white;
  background: var(--blue);
}
.course-copy {
  padding: 24rpx;
}
.course-copy .meta {
  margin-top: 12rpx;
  font-size: 22rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* === 图表卡片 === */
.chart-card {
  padding: 36rpx;
  position: relative;
}
.chart-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.chart-head .trend {
  position: static;
}
.chart-value {
  font-size: 44rpx;
  font-weight: 800;
  color: var(--ink);
}
.chart-value text {
  font-size: 22rpx;
  font-weight: 500;
  color: var(--muted);
  margin-left: 4rpx;
}
.chart-focus {
  margin-top: 16rpx;
  font-size: 22rpx;
  color: var(--blue);
  font-weight: 600;
}
.mini-chart {
  height: 232rpx;
  display: flex;
  align-items: flex-end;
  gap: 18rpx;
  margin-top: 20rpx;
  padding-top: 16rpx;
  border-bottom: 2rpx solid var(--line);
}
.bar-wrap {
  flex: 1;
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 14rpx;
}
.chart-bar {
  width: 100%;
  max-width: 36rpx;
  border-radius: 8rpx 8rpx 0 0;
  background: #dce6ff;
  transition: height 0.3s;
}
.chart-bar.highlight {
  background: var(--blue);
}
.chart-label {
  color: var(--muted);
  font-size: 18rpx;
  height: 20rpx;
}
.chart-label.active {
  color: var(--blue);
  font-weight: 700;
}
</style>
