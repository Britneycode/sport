<template>
  <view class="page">
    <!-- 自定义导航栏 -->
    <view class="nav-bar">
      <view class="nav-status-bar" :style="{ height: statusBarHeight + 'px' }"></view>
      <view class="nav-content">
        <view>
          <view class="display-title">训练记录</view>
          <view class="subtitle">每一次坚持，都值得被记录</view>
        </view>
        <view class="icon-action"><image class="icon" src="/static/icons/calendar-ink.png" /></view>
      </view>
    </view>

    <scroll-view scroll-y class="page-scroll">
      <!-- 本月训练大卡片 -->
      <view class="record-hero">
        <view>
          <view class="record-label">本月训练</view>
          <view class="record-number">{{ stats.monthCount }}<text>次</text></view>
          <view class="record-comparison">{{ stats.monthComparison }}</view>
        </view>
        <view class="ring" :style="{ background: ringBackground }">
          <view>
            <text class="ring-num">{{ stats.monthGoalPercent }}%</text>
            <text class="ring-label">月目标</text>
          </view>
        </view>
      </view>

      <!-- 四宫格统计 -->
      <view class="stats-four">
        <view>
          <text class="stats-num">{{ stats.monthMinutes }}</text>
          <text class="stats-label">训练分钟</text>
        </view>
        <view>
          <text class="stats-num">{{ formatNumber(stats.monthCalories) }}</text>
          <text class="stats-label">消耗千卡</text>
        </view>
        <view>
          <text class="stats-num">{{ stats.longestStreak }}</text>
          <text class="stats-label">最长连续</text>
        </view>
        <view>
          <text class="stats-num">{{ stats.weeklyCompleted }}</text>
          <text class="stats-label">本周完成</text>
        </view>
      </view>

      <!-- 打卡按钮 -->
      <view
        class="checkin-button"
        :class="{ checked: calendar.checked, pending: checkinPending }"
        @click="toggleCheckin"
      >
        <image class="icon" src="/static/icons/check-white.png" />
        {{ calendar.checked ? '今日已打卡' : '完成今日打卡' }}
      </view>

      <!-- 打卡日历 -->
      <view class="section-title">
        <view class="title-lg">{{ calendar.month }}月打卡</view>
        <view class="text-action">{{ calendar.year }}年{{ calendar.month }}月</view>
      </view>
      <view class="calendar-card">
        <view class="week-row">
          <text v-for="d in weekDays" :key="d">{{ d }}</text>
        </view>
        <view class="date-grid">
          <view v-for="n in calendar.leadingBlanks" :key="'blank-' + n" class="date-cell blank"></view>
          <view
            v-for="n in calendar.daysInMonth"
            :key="n"
            class="date-cell"
            :class="{ done: calendar.doneDates.includes(n), today: n === calendar.today }"
          >
            <text class="date-num">{{ n }}</text>
            <text v-if="calendar.doneDates.includes(n)" class="check-mark">✓</text>
          </view>
        </view>
      </view>

      <!-- 最近训练 -->
      <view class="section-title">
        <view class="title-lg">最近训练</view>
        <view class="text-action">云端记录</view>
      </view>
      <view v-if="records.length" class="timeline">
        <view v-for="item in records" :key="item.id" class="record-item">
          <image :src="item.image || PLACEHOLDER_COVER" mode="aspectFill" class="record-img" lazy-load @error="item.image = PLACEHOLDER_COVER" />
          <view class="record-item-copy">
            <view class="meta">{{ item.time }}</view>
            <view class="title-md">{{ item.name }}</view>
            <view class="meta">{{ item.desc }}</view>
          </view>
          <view class="record-check"><image class="icon" src="/static/icons/check-green.png" /></view>
        </view>
      </view>
      <view v-else class="empty-copy">还没有完成的训练记录，去课程详情开始一节训练吧。</view>

      <view class="bottom-placeholder"></view>
    </scroll-view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import { readStatsCache, writeStatsCache } from '@/common/stats-cache.js'

const PLACEHOLDER_COVER = '/static/images/cover-placeholder.png'
const userApi = uniCloud.importObject('sport-user', { customUI: true })

const statusBarHeight = ref(20)
onMounted(() => {
  uni.getWindowInfo({ success: (res) => { statusBarHeight.value = res.statusBarHeight || 20 } })
})

const weekDays = ['一', '二', '三', '四', '五', '六', '日']
const now = new Date()
const calendar = ref({
  year: now.getFullYear(),
  month: now.getMonth() + 1,
  today: now.getDate(),
  daysInMonth: new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(),
  leadingBlanks: (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7,
  doneDates: [],
  checked: false
})
const EMPTY_STATS = {
  monthCount: 0,
  monthMinutes: 0,
  monthCalories: 0,
  monthComparison: '与上月同期持平',
  monthGoalPercent: 0,
  monthGoal: 0,
  longestStreak: 0,
  weeklyCompleted: 0
}
// 先用上次的结果占位，避免切回页面时先闪 0 再跳成真实数字
const cached = readStatsCache('records', store.userInfo?._id) || {}
const stats = ref({ ...EMPTY_STATS, ...cached })
const records = ref(cached.recent || [])
const checkinPending = ref(false)

const ringBackground = computed(() => {
  const angle = Math.round(stats.value.monthGoalPercent * 3.6)
  return `conic-gradient(var(--orange) 0deg ${angle}deg, rgba(255, 255, 255, 0.16) ${angle}deg 360deg)`
})

const formatNumber = (value) => Number(value || 0).toLocaleString('zh-CN')

const loadRecords = async () => {
  const uid = store.userInfo?._id
  if (!uid) {
    stats.value = { ...EMPTY_STATS }
    records.value = []
    return
  }
  try {
    const data = await userApi.getRecords()
    calendar.value = {
      year: data.year,
      month: data.month,
      today: data.today,
      daysInMonth: data.daysInMonth,
      leadingBlanks: data.leadingBlanks,
      doneDates: data.doneDates || [],
      checked: !!data.checked
    }
    stats.value = {
      monthCount: data.monthCount,
      monthMinutes: data.monthMinutes,
      monthCalories: data.monthCalories,
      monthComparison: data.monthComparison,
      monthGoalPercent: data.monthGoalPercent,
      monthGoal: data.monthGoal,
      longestStreak: data.longestStreak,
      weeklyCompleted: data.weeklyCompleted
    }
    records.value = data.recent || []
    // 连 recent 一起存：切回页面时列表也不用从空再长出来
    writeStatsCache('records', uid, { ...stats.value, recent: records.value })
  } catch (e) {
    console.error('[sport-user] getRecords failed', e)
    uni.showToast({ title: e.errMsg || '训练记录加载失败', icon: 'none' })
  }
}

onShow(loadRecords)

const toggleCheckin = async () => {
  if (checkinPending.value || !store.userInfo?._id) return
  checkinPending.value = true
  try {
    await userApi.setCheckin(!calendar.value.checked)
    await loadRecords()
    uni.showToast({ title: calendar.value.checked ? '今日已打卡' : '已取消打卡', icon: 'none' })
  } catch (e) {
    console.error('[sport-user] setCheckin failed', e)
    uni.showToast({ title: e.errMsg || '打卡失败，请稍后重试', icon: 'none' })
  } finally {
    checkinPending.value = false
  }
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
  padding: 0 32rpx 0;
}
.bottom-placeholder { height: 200rpx; }

/* 导航栏 */
.nav-bar {
  background: var(--canvas);
  padding: 0 32rpx 24rpx;
}
.nav-status-bar { width: 100%; }
.nav-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 16rpx;
}
.display-title {
  font-size: 48rpx;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--ink);
  line-height: 1.25;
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
  flex-shrink: 0;
}

/* 本月训练大卡片 */
.record-hero {
  min-height: 348rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 48rpx;
  border-radius: var(--radius);
  color: white;
  background: linear-gradient(120deg, var(--blue-dark), var(--blue));
  position: relative;
  overflow: hidden;
  margin-top: 24rpx;
}
.record-label {
  font-size: 26rpx;
  opacity: 0.75;
}
.record-number {
  font-size: 80rpx;
  font-weight: 800;
  margin: 8rpx 0;
  line-height: 1;
}
.record-number text {
  font-size: 26rpx;
  font-weight: 500;
  margin-left: 8rpx;
}
.record-comparison {
  font-size: 22rpx;
  color: #bfcef8;
}

/* 圆环进度 */
.ring {
  width: 200rpx;
  height: 200rpx;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.ring::after {
  content: '';
  position: absolute;
  inset: 24rpx;
  border-radius: 50%;
  background: var(--blue);
}
.ring > view {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.ring-num {
  font-size: 42rpx;
  font-weight: 700;
  color: white;
}
.ring-label {
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.7);
  margin-top: 4rpx;
}

/* 四宫格统计 */
.stats-four {
  display: flex;
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  padding: 36rpx 12rpx;
  margin: 32rpx 0 48rpx;
}
.stats-four view {
  flex: 1;
  text-align: center;
  border-right: 2rpx solid var(--line);
}
.stats-four view:last-child { border-right: none; }
.stats-num {
  display: block;
  font-size: 36rpx;
  font-weight: 700;
  color: var(--ink);
}
.stats-label {
  display: block;
  color: var(--muted);
  font-size: 22rpx;
  margin-top: 8rpx;
}

/* Section title */
.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24rpx;
}
.section-title .title-lg {
  font-size: 38rpx;
  font-weight: 800;
  color: var(--ink);
}
.section-title .text-action {
  color: var(--blue);
  font-size: 24rpx;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 4rpx;
}

/* 日历 */
.calendar-card {
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  padding: 32rpx 16rpx;
  margin-bottom: 48rpx;
}
.week-row {
  display: flex;
  text-align: center;
  margin-bottom: 24rpx;
}
.week-row text {
  flex: 1;
  color: var(--muted);
  font-size: 22rpx;
}
.date-grid {
  display: flex;
  flex-wrap: wrap;
  padding: 0 8rpx;
}
.date-cell {
  width: calc(100% / 7);
  aspect-ratio: 1 / 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  position: relative;
}
.date-num {
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  font-size: 24rpx;
}
.date-cell.done .date-num {
  color: var(--blue);
  background: var(--blue-soft);
  font-weight: 700;
}
.date-cell.today .date-num {
  color: white;
  background: var(--orange);
  font-weight: 700;
}
.date-cell.today.check-mark {
  display: none;
}

/* 时间线 */
.timeline {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}
.record-item {
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 24rpx;
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
}
.record-img {
  width: 144rpx;
  height: 120rpx;
  border-radius: var(--radius);
  flex-shrink: 0;
}
.record-item-copy { flex: 1; min-width: 0; }
.record-item-copy .title-md {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--ink);
  margin: 8rpx 0;
}
.meta {
  color: var(--muted);
  font-size: 24rpx;
}
.record-check {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: var(--success);
  background: #eafaf4;
  flex-shrink: 0;
}

/* 打卡按钮 */
.checkin-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16rpx;
  margin: 0 0 48rpx;
  padding: 26rpx;
  color: white;
  background: var(--orange);
  border-radius: var(--radius);
  font-size: 28rpx;
  font-weight: 700;
  box-shadow: 0 16rpx 44rpx rgba(255, 122, 26, 0.25);
}
.checkin-button.checked {
  background: var(--success);
  box-shadow: 0 16rpx 44rpx rgba(33, 183, 122, 0.25);
}
.checkin-button.pending {
  opacity: 0.7;
}
.empty-copy {
  padding: 48rpx 24rpx;
  text-align: center;
  color: var(--muted);
  font-size: 24rpx;
  line-height: 1.7;
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
}
</style>
