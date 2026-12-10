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
        <view class="icon-action" @click="scrollToCalendar">
          <sport-icon name="calendar" :size="34" color="#18181b" />
        </view>
      </view>
    </view>

    <scroll-view scroll-y class="page-scroll" :scroll-into-view="calendarAnchor" scroll-with-animation>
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

      <!-- 三列核心统计（对齐任务说明书：训练分钟 / 消耗千卡 / 连续打卡） -->
      <view class="stats-three">
        <view>
          <text class="stats-num">{{ stats.monthMinutes }}</text>
          <text class="stats-label">训练分钟</text>
        </view>
        <view>
          <text class="stats-num">{{ formatNumber(stats.monthCalories) }}</text>
          <text class="stats-label">消耗千卡</text>
        </view>
        <view>
          <text class="stats-num">{{ stats.continuousDays }}</text>
          <text class="stats-label">连续打卡</text>
        </view>
      </view>

      <!-- 训练计划目标进度联动入口 -->
      <view class="plan-link-card" @click="openTrainingPlan">
        <view class="plan-link-copy">
          <view class="plan-link-title">
            {{ stats.planSummary?.primaryPlan ? '当前计划：' + stats.planSummary.primaryPlan.title : '我的训练计划与成就' }}
          </view>
          <view class="plan-link-sub">
            {{ stats.planSummary?.activeCount
              ? `进行中 ${stats.planSummary.activeCount} 项 · 累计达成 ${stats.planSummary.achievedCount} 项成就`
              : '去制定个性化训练计划，打卡和训练后自动判定成就' }}
          </view>
        </view>
        <text class="plan-link-arrow">管理 ›</text>
      </view>

      <!-- 打卡日历 -->
      <view id="calendar-card" class="section-title">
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
            :class="{
              done: calendar.doneDates.includes(n),
              today: n === calendar.today,
              selected: n === selectedDay && n !== calendar.today
            }"
            @click="onSelectDay(n)"
          >
            <text class="date-num">{{ n }}</text>
            <view v-if="calendar.doneDates.includes(n)" class="check-mark"><sport-icon name="check" :size="20" color="#ffffff" /></view>
          </view>
        </view>
        <view v-if="selectedDayHint" class="calendar-hint">{{ selectedDayHint }}</view>
      </view>

      <!-- 最近训练 -->
      <view class="section-title">
        <view class="title-lg">最近训练</view>
        <view class="text-action" @click="toggleShowAll">
          {{ showAll ? '收起' : '查看全部' }}
          <sport-icon name="chevron-right" :size="28" color="#0f766e" />
        </view>
      </view>
      <view v-if="records.length" class="timeline">
        <view
          v-for="item in records"
          :key="item.id"
          class="record-item"
          @click="openCourse(item)"
        >
          <image
            :src="recordImageUrl(item)"
            mode="aspectFill"
            class="record-img"
            lazy-load
            @error="item.image = PLACEHOLDER_COVER"
          />
          <view class="record-item-copy">
            <view class="meta">{{ item.time }}</view>
            <view class="title-md">{{ item.name }}</view>
            <view class="meta">{{ item.desc }}</view>
          </view>
          <view class="record-check"><sport-icon name="check" :size="28" color="#0f766e" /></view>
        </view>
      </view>
      <view v-else class="empty-copy">还没有完成的训练记录，去课程详情开始一节训练吧。</view>

      <view class="bottom-placeholder"></view>
    </scroll-view>

    <!-- 底部固定打卡操作条 -->
    <view class="checkin-bar">
      <view
        class="checkin-button"
        :class="{ checked: calendar.checked, pending: checkinPending }"
        @click="toggleCheckin"
      >
        <sport-icon name="check" :size="30" color="#ffffff" />
        {{ calendar.checked ? '今日已打卡' : '完成今日打卡' }}
      </view>
    </view>
  </view>
  <undo-snackbar
    :visible="undoVisible"
    :message="undoMessage"
    :tick-key="undoTick"
    :lifted="true"
    @undo="handleUndoCheckin"
  />
</template>

<script setup>
import UndoSnackbar from '@/components/undo-snackbar.vue'
import SportIcon from '@/components/sport-icon.vue'
import { ref, computed, onMounted, nextTick } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import { readStatsCache, throttledFetch, resetThrottle } from '@/common/stats-cache.js'
import { usePageStats } from '@/common/use-page-stats.js'
import { resolveCloudUrls, pickMediaUrl } from '@/common/media.js'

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
  continuousDays: 0,
  longestStreak: 0,
  weeklyCompleted: 0,
  planSummary: null,
  recentTotal: 0
}
// 统计走 usePageStats：首帧读缓存占位、onShow 节流拉取、成功写缓存
const { stats, loadStats: loadRecords } = usePageStats('records', EMPTY_STATS, async () => {
  const limit = showAll.value ? 50 : 5
  const data = await userApi.getRecords(limit)
  calendar.value = {
    year: data.year,
    month: data.month,
    today: data.today,
    daysInMonth: data.daysInMonth,
    leadingBlanks: data.leadingBlanks,
    doneDates: data.doneDates || [],
    checked: !!data.checked
  }
  records.value = data.recent || []
  coverUrlMap.value = await resolveCloudUrls(
    records.value.map((item) => item.image),
    coverUrlMap.value
  )
  return {
    stats: {
      monthCount: data.monthCount,
      monthMinutes: data.monthMinutes,
      monthCalories: data.monthCalories,
      monthComparison: data.monthComparison,
      monthGoalPercent: data.monthGoalPercent,
      monthGoal: data.monthGoal,
      continuousDays: data.continuousDays ?? data.longestStreak ?? 0,
      longestStreak: data.longestStreak,
      weeklyCompleted: data.weeklyCompleted,
      planSummary: data.planSummary || null,
      recentTotal: data.recentTotal ?? (data.recent || []).length
    },
    cacheStats: {
      monthCount: data.monthCount,
      monthMinutes: data.monthMinutes,
      monthCalories: data.monthCalories,
      monthComparison: data.monthComparison,
      monthGoalPercent: data.monthGoalPercent,
      monthGoal: data.monthGoal,
      continuousDays: data.continuousDays ?? data.longestStreak ?? 0,
      longestStreak: data.longestStreak,
      weeklyCompleted: data.weeklyCompleted,
      planSummary: data.planSummary || null,
      recentTotal: data.recentTotal ?? (data.recent || []).length,
      recent: (data.recent || []).slice(0, 5)
    }
  }
}, {
  onError: () => {
    uni.showToast({ title: '训练记录加载失败', icon: 'none' })
  }
})
const cached = readStatsCache('records', store.userInfo?._id) || {}
const records = ref(cached.recent || [])
const coverUrlMap = ref({})
const checkinPending = ref(false)
const showAll = ref(false)
const selectedDay = ref(now.getDate())

const ringBackground = computed(() => {
  const angle = Math.round(stats.value.monthGoalPercent * 3.6)
  return `conic-gradient(var(--orange) 0deg ${angle}deg, rgba(255, 255, 255, 0.16) ${angle}deg 360deg)`
})

const selectedDayHint = computed(() => {
  const day = selectedDay.value
  if (!day) return ''
  const done = calendar.value.doneDates.includes(day)
  const label = day === calendar.value.today ? '今天' : `${calendar.value.month}月${day}日`
  return done ? `${label} · 已完成打卡` : `${label} · 暂无打卡记录`
})

const formatNumber = (value) => Number(value || 0).toLocaleString('zh-CN')

const recordImageUrl = (item) => pickMediaUrl(item && item.image, coverUrlMap.value) || PLACEHOLDER_COVER


onShow(() => { throttledFetch('records', loadRecords) })

const onSelectDay = (day) => {
  selectedDay.value = day
}

const calendarAnchor = ref('')
const scrollToCalendar = () => {
  selectedDay.value = calendar.value.today
  calendarAnchor.value = ''
  nextTick(() => { calendarAnchor.value = 'calendar-card' })
}

const toggleShowAll = async () => {
  showAll.value = !showAll.value
  await loadRecords()
}

const openCourse = (item) => {
  if (!item || !item.courseId) return
  uni.navigateTo({ url: `/pages/course-detail/course-detail?id=${encodeURIComponent(item.courseId)}` })
}

const openTrainingPlan = () => {
  uni.navigateTo({ url: '/pages/training-plan/training-plan' })
}

const undoVisible = ref(false)
const undoMessage = ref('')
const undoTick = ref(0)
let undoTimer = null
let undoPrevChecked = null

const showUndoBar = (msg, prevChecked) => {
  if (undoTimer) clearTimeout(undoTimer)
  undoPrevChecked = prevChecked
  undoMessage.value = msg
  undoTick.value += 1
  undoVisible.value = true
  undoTimer = setTimeout(() => {
    undoVisible.value = false
    undoPrevChecked = null
  }, 5000)
}

const handleUndoCheckin = async () => {
  if (undoPrevChecked === null) return
  const target = undoPrevChecked
  if (undoTimer) clearTimeout(undoTimer)
  undoVisible.value = false
  undoPrevChecked = null
  calendar.value.checked = target
  try {
    await userApi.setCheckin(target)
    resetThrottle()
    await loadRecords()
  } catch (e) {
    console.error('[sport-user] undo setCheckin failed', e)
    calendar.value.checked = !target
    uni.showToast({ title: '撤销失败，请重试', icon: 'none' })
  }
}

const toggleCheckin = async () => {
  if (checkinPending.value || !store.userInfo?._id) return
  const prevChecked = !!calendar.value.checked
  const nextChecked = !prevChecked
  calendar.value.checked = nextChecked
  checkinPending.value = true
  try {
    const res = await userApi.setCheckin(nextChecked)
    resetThrottle()
    await loadRecords()
    if (res && Array.isArray(res.newlyAchieved) && res.newlyAchieved.length) {
      const names = res.newlyAchieved.map(item => `「${item.badgeTitle}」`).join('、')
      uni.showModal({
        title: '打卡触发训练成就',
        content: `已解锁 ${names} 成就徽章，可在「我的训练计划」查看详情。`,
        showCancel: false
      })
    } else {
      showUndoBar(nextChecked ? '今日已打卡' : '已取消今日打卡', prevChecked)
    }
  } catch (e) {
    calendar.value.checked = prevChecked
    console.error('[sport-user] setCheckin failed', e)
    uni.showToast({ title: '打卡失败，请稍后重试', icon: 'none' })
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
.bottom-placeholder { height: 220rpx; }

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

.record-hero {
  min-height: 348rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 48rpx;
  border-radius: var(--radius);
  color: white;
  background: var(--accent);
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

.stats-three {
  display: flex;
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  padding: 36rpx 12rpx;
  margin: 32rpx 0 40rpx;
}
.stats-three view {
  flex: 1;
  text-align: center;
  border-right: 2rpx solid var(--line);
}
.stats-three view:last-child { border-right: none; }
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

.calendar-card {
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  padding: 32rpx 16rpx 24rpx;
  margin-bottom: 44rpx;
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
.date-cell.selected .date-num {
  border: 2rpx solid var(--blue);
}
.date-cell.today .date-num {
  color: white;
  background: var(--orange);
  font-weight: 700;
}
.check-mark {
  position: absolute;
  right: 8rpx;
  bottom: 8rpx;
  width: 24rpx;
  height: 24rpx;
  border-radius: 50%;
  background: var(--blue);
  color: white;
  font-size: 16rpx;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
}
.calendar-hint {
  margin-top: 20rpx;
  padding-top: 16rpx;
  border-top: 2rpx solid var(--line);
  text-align: center;
  font-size: 22rpx;
  color: var(--muted);
}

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

.checkin-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 20;
  padding: 16rpx 32rpx calc(16rpx + env(safe-area-inset-bottom));
  background: rgba(246, 248, 252, 0.96);
}
.checkin-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16rpx;
  padding: 26rpx;
  color: white;
  background: var(--orange);
  border-radius: var(--radius);
  font-size: 28rpx;
  font-weight: 700;
}
.checkin-button.checked {
  background: var(--success);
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

.plan-link-card {
  margin-top: 24rpx;
  padding: 26rpx 28rpx;
  border-radius: var(--radius);
  background: var(--surface);
  border: 2rpx solid var(--line);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}
.plan-link-copy { flex: 1; min-width: 0; }
.plan-link-title {
  font-size: 27rpx;
  font-weight: 700;
  color: var(--ink);
}
.plan-link-sub {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: var(--muted);
}
.plan-link-arrow {
  font-size: 24rpx;
  font-weight: 700;
  color: var(--blue);
  flex-shrink: 0;
}
</style>
