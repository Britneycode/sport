<template>
  <view class="page">
    <!-- 自定义导航栏 -->
    <view class="nav-bar">
      <view class="nav-status-bar" :style="{ height: statusBarHeight + 'px' }"></view>
    </view>

    <scroll-view scroll-y class="page-scroll">
      <!-- 顶部 Banner -->
      <view class="profile-banner" :style="{ paddingTop: headerTop + 'px' }">
        <view class="profile-top">
          <view class="avatar">
            <image
              :src="avatarUrl"
              mode="aspectFill"
              @error="avatarUrl = FALLBACK_AVATAR"
            />
          </view>
          <view class="profile-name-wrap">
            <view class="profile-name">{{ displayName.text }}</view>
            <view v-if="isLoggedIn" class="profile-level">{{ summary.levelTitle }} Lv.{{ summary.level }}</view>
            <view v-if="displayName.canSetNickname" class="profile-set-nickname" @click="onSetNickname">
              点此设置昵称
            </view>
          </view>
          <view class="icon-action profile-settings" @click="onSettings">
            <image class="icon" src="/static/icons/settings-white.png" />
          </view>
        </view>
        <!-- 个人信息：身高 / 体重 / BMI（点击可快速编辑） -->
        <view v-if="isLoggedIn" class="body-strip" @click="openPanel('body')">
          <view class="body-strip-item">
            <text class="body-strip-label">身高</text>
            <text class="body-strip-val">{{ summary.latestBody?.height ? summary.latestBody.height + ' cm' : '待完善' }}</text>
          </view>
          <view class="body-strip-sep"></view>
          <view class="body-strip-item">
            <text class="body-strip-label">体重</text>
            <text class="body-strip-val">{{ summary.latestBody?.weight ? summary.latestBody.weight + ' kg' : '待完善' }}</text>
          </view>
          <view class="body-strip-sep"></view>
          <view class="body-strip-item">
            <text class="body-strip-label">BMI</text>
            <text class="body-strip-val">{{ summary.latestBody?.bmi ? summary.latestBody.bmi + ' ' + summary.latestBody.bmiLabel : '点击录入' }}</text>
          </view>
        </view>
        <view v-if="isLoggedIn" class="level-progress">
          <view class="progress-copy">
            <text>距 Lv.{{ summary.level + 1 }} 还需 {{ summary.nextLevelExp }} 经验</text>
            <text class="progress-num">{{ summary.levelExp }} / {{ summary.levelTarget }}</text>
          </view>
          <view class="progress-track">
            <view class="progress-fill" :style="{ width: summary.levelProgress + '%' }"></view>
          </view>
        </view>
      </view>

      <!-- 三个统计数字卡片：累计时长 / 连续打卡天数 / 总消耗（PDF 15 §3.3） -->
      <view v-if="isLoggedIn" class="profile-numbers card">
        <view>
          <text class="big-num">{{ summary.totalMinutes }}</text>
          <text class="small-label">累计分钟</text>
        </view>
        <view>
          <text class="big-num">{{ summary.continuousDays }}</text>
          <text class="small-label">连续天数</text>
        </view>
        <view>
          <text class="big-num">{{ formatCalories(summary.totalCalories) }}</text>
          <text class="small-label">消耗千卡</text>
        </view>
      </view>

      <!-- 我的训练计划（点击进入独立训练计划页面） -->
      <view class="goal-card card" @click="openTrainingPlan">
        <view class="goal-icon"><image class="icon" src="/static/icons/target-orange.png" /></view>
        <view class="goal-copy">
          <view class="goal-title-row">
            <view class="title-md">我的训练计划</view>
            <text v-if="summary.planSummary?.achievedCount" class="goal-badge">
              ★ 已达成 {{ summary.planSummary.achievedCount }} 项
            </text>
          </view>
          <view class="meta">{{ planSubtitle }}</view>
          <view class="progress-track">
            <view class="progress-fill" :style="{ width: goalProgress + '%' }"></view>
          </view>
          <view v-if="summary.achievements && summary.achievements.length" class="profile-badges">
            <text v-for="ach in summary.achievements.slice(0, 3)" :key="ach.id" class="profile-badge-chip">
              ★ {{ ach.badgeTitle }}
            </text>
          </view>
        </view>
        <image class="icon" src="/static/icons/chevron-ink.png" />
      </view>

      <!-- 菜单列表 -->
      <view class="menu-card card">
        <view
          v-for="item in menus"
          :key="item.key"
          class="menu-row"
          @click="onMenuClick(item)"
        >
          <view class="menu-icon"><image class="icon" :src="'/static/icons/' + item.icon + '-blue.png'" /></view>
          <text class="menu-label">{{ item.label }}</text>
          <text v-if="item.value" class="menu-value">{{ item.value }}</text>
          <image class="icon" src="/static/icons/chevron-ink.png" />
        </view>
      </view>

      <!-- 退出登录 -->
      <view class="logout" @click="onLogout">
        <image class="icon" src="/static/icons/logout-red.png" />
        退出登录
      </view>

      <view class="bottom-placeholder"></view>
    </scroll-view>

    <!-- 个人中心功能面板 -->
    <view v-if="panel" class="panel-mask" @click="closePanel">
      <view class="profile-panel" @click.stop>
        <view class="panel-head">
          <view class="panel-title">{{ panel.title }}</view>
          <view class="panel-close" @click="closePanel">关闭</view>
        </view>

        <view v-if="panel.loading" class="panel-copy">正在加载…</view>

        <view v-else-if="panel.kind === 'favorites'" class="favorite-list">
          <view
            v-for="course in favoriteCourses"
            :key="course.id"
            class="favorite-row"
            @click="openFavorite(course)"
          >
            <image class="favorite-cover" :src="course.image || '/static/images/cover-placeholder.png'" mode="aspectFill" />
            <view class="favorite-copy">
              <view class="title-md">{{ course.title }}</view>
              <view class="meta">{{ course.duration ? course.duration + ' 分钟' : '课程时长待补充' }}{{ course.category ? ' · ' + course.category : '' }}</view>
            </view>
            <image class="icon" src="/static/icons/chevron-ink.png" />
          </view>
          <view v-if="!favoriteCourses.length" class="panel-empty">还没有收藏课程，去课程库挑选喜欢的课程吧。</view>
        </view>

        <view v-else-if="panel.kind === 'body'" class="body-panel">
          <view class="body-form">
            <view class="body-field">
              <text class="body-label">身高（cm）</text>
              <input v-model="bodyForm.height" class="body-input" type="digit" placeholder="例如 172" placeholder-class="body-placeholder" />
            </view>
            <view class="body-field">
              <text class="body-label">体重（kg）</text>
              <input v-model="bodyForm.weight" class="body-input" type="digit" placeholder="例如 65.5" placeholder-class="body-placeholder" />
            </view>
            <view class="body-field">
              <text class="body-label">体脂率（%）</text>
              <input v-model="bodyForm.bodyFat" class="body-input" type="digit" placeholder="可选" placeholder-class="body-placeholder" />
            </view>
            <view class="body-field">
              <text class="body-label">腰围（cm）</text>
              <input v-model="bodyForm.waist" class="body-input" type="digit" placeholder="可选" placeholder-class="body-placeholder" />
            </view>
          </view>
          <view class="panel-cta" @click="saveBodyData">保存身体数据</view>
          <view class="body-history" v-if="bodyMetrics.length">
            <view v-for="item in bodyMetrics" :key="item.id" class="body-row">
              <text class="body-date">{{ item.date }}</text>
              <text v-if="item.height !== null && item.height !== undefined" class="body-value">{{ item.height }} cm</text>
              <text class="body-value">{{ item.weight }} kg</text>
              <text v-if="item.bmi" class="body-value">BMI {{ item.bmi }}</text>
              <text v-if="item.bodyFat !== null" class="body-value">体脂 {{ item.bodyFat }}%</text>
              <text v-if="item.waist !== null" class="body-value">腰围 {{ item.waist}} cm</text>
            </view>
          </view>
          <view v-else class="panel-empty">还没有身体数据，填写后会自动保存到云端。</view>
        </view>

        <view v-else-if="panel.kind === 'notifications'" class="notice-panel">
          <view class="notice-list" v-if="messages.length">
            <view
              v-for="message in messages"
              :key="message.id"
              class="notice-row"
              :class="{ unread: !message.read }"
              @click="readMessage(message)"
            >
              <view class="notice-head">
                <view class="notice-title">{{ message.title }}</view>
                <view class="notice-time">{{ message.time }}</view>
              </view>
              <view class="notice-copy">{{ message.content }}</view>
            </view>
          </view>
          <view v-else class="panel-empty">暂无消息。完成训练或达成周目标后，系统会自动生成通知。</view>
          <view v-if="messages.length && summary.unreadCount" class="panel-cta" @click="markAllRead">全部标为已读</view>
        </view>

        <view v-else class="panel-copy">{{ panel.text }}</view>

        <view v-if="panel.ctaLabel && panel.kind !== 'body' && panel.kind !== 'notifications'" class="panel-cta" @click="onPanelAction(panel.action)">
          {{ panel.ctaLabel }}
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { store, mutations } from '@/uni_modules/uni-id-pages/common/store.js'
import { displayNameOf } from '@/common/display-name.js'
import { readStatsCache, writeStatsCache, clearStatsCache, throttledFetch, resetThrottle } from '@/common/stats-cache.js'

const FALLBACK_AVATAR = '/static/images/avatar-placeholder.png'
const userApi = uniCloud.importObject('sport-user', { customUI: true })

const statusBarHeight = ref(20)
const headerTop = ref(60)
const userInfo = ref(store.userInfo || {})
const avatarUrl = ref(FALLBACK_AVATAR)
const isLoggedIn = computed(() => !!store.userInfo._id)
// 昵称为空 ≠ 未登录：微信小程序注册时 uni-id 拿不到昵称，见 common/display-name.js
const displayName = computed(() => displayNameOf(userInfo.value))
const createEmptySummary = () => ({
  level: 1,
  levelTitle: '活力达人',
  levelExp: 0,
  levelTarget: 500,
  nextLevelExp: 500,
  levelProgress: 0,
  totalWorkouts: 0,
  totalMinutes: 0,
  totalCalories: 0,
  continuousDays: 0,
  longestStreak: 0,
  weeklyGoal: 5,
  completedWeeklyTrainings: 0,
  favoritesCount: 0,
  favoriteCourses: [],
  unreadCount: 0,
  latestBody: null,
  planSummary: { totalCount: 0, activeCount: 0, achievedCount: 0, achievementRate: 0, primaryPlan: null },
  achievements: []
})
// 先用上次的结果占位，避免切回页面时等级/统计先闪 0 再跳成真实数字
const summary = ref({ ...createEmptySummary(), ...(readStatsCache('profile', store.userInfo?._id) || {}) })
const favoriteCourses = computed(() => summary.value.favoriteCourses || [])
const weeklyGoal = computed(() => summary.value.weeklyGoal)
const completedWeeklyTrainings = computed(() => summary.value.completedWeeklyTrainings)
const primaryPlan = computed(() => summary.value.planSummary?.primaryPlan || null)
const goalProgress = computed(() => {
  if (primaryPlan.value) return Number(primaryPlan.value.progressPercent) || 0
  return Math.min(100, Math.round((completedWeeklyTrainings.value / Math.max(1, weeklyGoal.value)) * 100))
})
const planSubtitle = computed(() => {
  if (primaryPlan.value) {
    const p = primaryPlan.value
    return `${p.title} · ${p.currentValue}/${p.targetValue} ${p.unit}`
  }
  return `每周训练 ${summary.value.weeklyGoal} 次 · 已完成 ${summary.value.completedWeeklyTrainings} 次`
})
const bodyMetrics = ref([])
const bodyForm = ref({ height: '', weight: '', bodyFat: '', waist: '' })
const messages = ref([])
const panel = ref(null)
const panelRequest = ref(0)

const menus = computed(() => [
  {
    key: 'favorites',
    icon: 'book',
    label: '我的收藏',
    value: summary.value.favoritesCount ? `${summary.value.favoritesCount} 节课程` : '暂无收藏'
  },
  {
    key: 'plan',
    icon: 'calendar',
    label: '我的训练计划',
    value: summary.value.planSummary?.totalCount
      ? `共 ${summary.value.planSummary.totalCount} 项 · 达成 ${summary.value.planSummary.achievedCount} 项`
      : `${summary.value.weeklyGoal} 次/周`
  },
  {
    key: 'body',
    icon: 'chart',
    label: '身高与身体数据',
    value: summary.value.latestBody
      ? `${summary.value.latestBody.height ? summary.value.latestBody.height + 'cm / ' : ''}${summary.value.latestBody.weight}kg`
      : '待完善'
  },
  {
    key: 'notifications',
    icon: 'bell',
    label: '消息通知',
    value: summary.value.unreadCount ? `${summary.value.unreadCount} 条未读` : '暂无未读'
  },
  { key: 'help', icon: 'help', label: '帮助与反馈', value: '' }
])

const formatCalories = (value) => {
  const number = Number(value) || 0
  if (number >= 1000) {
    const compact = Math.round(number / 100) / 10
    return `${compact}k`
  }
  return String(number)
}

const loadProfileState = async () => {
  userInfo.value = store.userInfo || {}
  avatarUrl.value = userInfo.value.avatar_file?.url || FALLBACK_AVATAR
  if (!isLoggedIn.value) {
    summary.value = createEmptySummary()
    return
  }
  try {
    const data = await userApi.getProfile()
    summary.value = { ...summary.value, ...data }
    writeStatsCache('profile', store.userInfo._id, summary.value)
  } catch (e) {
    console.error('[sport-user] getProfile failed', e)
    uni.showToast({ title: e.errMsg || '个人数据加载失败', icon: 'none' })
  }
}

const loadBodyMetrics = async () => {
  try {
    const { list } = await userApi.getBodyMetrics(10)
    bodyMetrics.value = list || []
  } catch (e) {
    console.error('[sport-user] getBodyMetrics failed', e)
    uni.showToast({ title: e.errMsg || '身体数据加载失败', icon: 'none' })
  }
}

const loadMessages = async () => {
  try {
    const { list, unreadCount } = await userApi.getMessages(30)
    messages.value = list || []
    summary.value = { ...summary.value, unreadCount }
  } catch (e) {
    console.error('[sport-user] getMessages failed', e)
    uni.showToast({ title: e.errMsg || '消息加载失败', icon: 'none' })
  }
}

onMounted(() => {
  let menuTop = 0
  try {
    if (typeof uni.getMenuButtonBoundingClientRect === 'function') {
      const menu = uni.getMenuButtonBoundingClientRect()
      if (menu && menu.bottom) menuTop = menu.bottom + 8
    }
  } catch (e) {}
  uni.getWindowInfo({
    success: (res) => {
      statusBarHeight.value = res.statusBarHeight || 20
      if (!menuTop) headerTop.value = statusBarHeight.value + 44
    }
  })
  if (menuTop) headerTop.value = menuTop
})

// 60 秒内重复切回不重复打云函数（配额保护）
onShow(() => { throttledFetch('profile', loadProfileState) })

// 登录成功后强制刷新：onShow 被节流挡住时，靠这个事件保证能看到最新登录态
uni.$on('uni-id-pages-login-success', () => {
  resetThrottle()
  loadProfileState()
})

const onSettings = () => {
  if (!isLoggedIn.value) {
    uni.navigateTo({ url: '/uni_modules/uni-id-pages/pages/login/login-withoutpwd' })
    return
  }
  uni.navigateTo({ url: '/uni_modules/uni-id-pages/pages/userinfo/userinfo' })
}

// 引导去设置昵称：userinfo 页里点「昵称」即可填写
const onSetNickname = () => {
  if (!isLoggedIn.value) return
  uni.navigateTo({ url: '/uni_modules/uni-id-pages/pages/userinfo/userinfo' })
}

const onGoalClick = () => {
  uni.showModal({
    title: '调整每周训练目标',
    content: String(weeklyGoal.value),
    editable: true,
    placeholderText: '请输入 1 到 14 之间的次数',
    success: async (res) => {
      if (!res.confirm) return
      const nextGoal = Number.parseInt(res.content, 10)
      if (!Number.isInteger(nextGoal) || nextGoal < 1 || nextGoal > 14) {
        uni.showToast({ title: '请输入 1 到 14 之间的次数', icon: 'none' })
        return
      }
      try {
        await userApi.saveWeeklyGoal(nextGoal)
        summary.value = { ...summary.value, weeklyGoal: nextGoal }
        uni.showToast({ title: '训练目标已更新', icon: 'none' })
      } catch (e) {
        console.error('[sport-user] saveWeeklyGoal failed', e)
        uni.showToast({ title: e.errMsg || '训练目标保存失败', icon: 'none' })
      }
    }
  })
}

const openPanel = async (kind) => {
  const request = ++panelRequest.value
  if (kind === 'favorites') {
    panel.value = { kind, title: '我的收藏', loading: true }
    await loadProfileState()
    if (request !== panelRequest.value) return
    panel.value = {
      kind,
      title: '我的收藏',
      loading: false,
      text: favoriteCourses.value.length ? `共 ${favoriteCourses.value.length} 节收藏课程。` : '',
      ctaLabel: favoriteCourses.value.length ? '' : '浏览课程库',
      action: 'courses'
    }
    return
  }
  if (kind === 'body') {
    bodyForm.value = {
      height: summary.value.latestBody?.height ? String(summary.value.latestBody.height) : '',
      weight: summary.value.latestBody?.weight ? String(summary.value.latestBody.weight) : '',
      bodyFat: '',
      waist: ''
    }
    panel.value = { kind, title: '身高与身体数据', loading: true }
    await loadBodyMetrics()
    if (request !== panelRequest.value) return
    panel.value = { kind, title: '身高与身体数据', loading: false }
    return
  }
  if (kind === 'notifications') {
    panel.value = { kind, title: '消息通知', loading: true }
    await loadMessages()
    if (request !== panelRequest.value) return
    panel.value = { kind, title: '消息通知', loading: false }
    return
  }
  const content = {
    plan: {
      title: '训练计划',
      text: `当前目标是每周训练 ${weeklyGoal.value} 次，本周已完成 ${completedWeeklyTrainings.value} 次。调整目标后会同步保存到云端。`,
      ctaLabel: '调整目标',
      action: 'goal'
    },
    help: {
      title: '帮助与反馈',
      text: '遇到课程或训练记录问题，请联系场馆工作人员，并提供发生问题的日期和课程名称。'
    }
  }[kind]
  panel.value = { kind, ...content, ctaLabel: content.ctaLabel || '', action: content.action || '' }
}

const closePanel = () => {
  panelRequest.value++
  panel.value = null
}

const openFavorite = (course) => {
  closePanel()
  uni.navigateTo({ url: `/pages/course-detail/course-detail?id=${encodeURIComponent(course.id)}` })
}

const onPanelAction = async (action) => {
  closePanel()
  await nextTick()
  if (action === 'goal') {
    onGoalClick()
  } else if (action === 'records') {
    uni.switchTab({ url: '/pages/records/records' })
  } else if (action === 'courses') {
    uni.switchTab({ url: '/pages/courses/courses' })
  }
}

const saveBodyData = async () => {
  const rawHeight = String(bodyForm.value.height ?? '').trim()
  if (rawHeight) {
    const height = Number(rawHeight)
    if (!Number.isFinite(height) || height < 80 || height > 250) {
      uni.showToast({ title: '请输入 80 到 250 cm 的身高', icon: 'none' })
      return
    }
  }
  const weight = Number(bodyForm.value.weight)
  if (!Number.isFinite(weight) || weight < 20 || weight > 300) {
    uni.showToast({ title: '请输入 20 到 300 kg 的体重', icon: 'none' })
    return
  }
  try {
    await userApi.saveBodyMetric(bodyForm.value)
    bodyForm.value = { height: rawHeight, weight: '', bodyFat: '', waist: '' }
    resetThrottle()
    await loadBodyMetrics()
    await loadProfileState()
    uni.showToast({ title: '身高与体重已保存', icon: 'none' })
  } catch (e) {
    console.error('[sport-user] saveBodyMetric failed', e)
    uni.showToast({ title: e.errMsg || '身体数据保存失败', icon: 'none' })
  }
}

const readMessage = async (message) => {
  if (message.read) return
  try {
    const { unreadCount } = await userApi.markMessageRead(message.id)
    message.read = true
    summary.value = { ...summary.value, unreadCount }
  } catch (e) {
    console.error('[sport-user] markMessageRead failed', e)
    uni.showToast({ title: e.errMsg || '消息状态更新失败', icon: 'none' })
  }
}

const markAllRead = async () => {
  try {
    await userApi.markAllMessagesRead()
    messages.value = messages.value.map(item => ({ ...item, read: true }))
    summary.value = { ...summary.value, unreadCount: 0 }
  } catch (e) {
    console.error('[sport-user] markAllMessagesRead failed', e)
    uni.showToast({ title: e.errMsg || '消息状态更新失败', icon: 'none' })
  }
}

const openTrainingPlan = () => {
  if (!isLoggedIn.value) {
    uni.navigateTo({ url: '/uni_modules/uni-id-pages/pages/login/login-withoutpwd' })
    return
  }
  uni.navigateTo({ url: '/pages/training-plan/training-plan' })
}

const onMenuClick = (item) => {
  if (item.key === 'plan') {
    openTrainingPlan()
    return
  }
  openPanel(item.key)
}

const onLogout = () => {
  uni.showModal({
    title: '提示',
    content: '确定要退出登录吗？',
    success: async (res) => {
      if (!res.confirm) return
      // 走 uni-id-pages 官方注销：吊销服务端 token、清理本地登录态并跳转登录页
      await mutations.logout()
      userInfo.value = {}
      avatarUrl.value = FALLBACK_AVATAR
      summary.value = createEmptySummary()
      // 统计缓存按 uid 分开存，这里一并清掉，换号登录不会看到上一个人的数字
      clearStatsCache()
    }
  })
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
}
.bottom-placeholder { height: 200rpx; }

/* 导航栏 */
.nav-bar {
  background: transparent;
  padding: 0 32rpx;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 10;
}
.nav-status-bar { width: 100%; }

/* 顶部 Banner */
.profile-banner {
  margin: 0 -32rpx;
  padding: 24rpx 40rpx 108rpx;
  border-radius: 0;
  color: white;
  background: linear-gradient(120deg, #12399a, var(--blue));
}
.profile-top {
  display: flex;
  align-items: center;
  gap: 28rpx;
  margin-top: 16rpx;
}
.avatar {
  width: 136rpx;
  height: 136rpx;
  border-radius: 50%;
  overflow: hidden;
  border: 6rpx solid rgba(255, 255, 255, 0.35);
  flex-shrink: 0;
}
.avatar image {
  width: 100%;
  height: 100%;
}
.profile-name-wrap { flex: 1; min-width: 0; }
.profile-name {
  font-size: 46rpx;
  font-weight: 800;
}
.profile-level {
  display: inline-flex;
  padding: 8rpx 16rpx;
  margin-top: 12rpx;
  border-radius: var(--radius);
  background: rgba(255, 255, 255, 0.14);
  font-size: 20rpx;
}
.profile-set-nickname {
  margin-top: 10rpx;
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.82);
  text-decoration: underline;
}
.profile-settings {
  width: 88rpx;
  height: 88rpx;
  color: white;
  background: rgba(255, 255, 255, 0.12);
  border: 2rpx solid rgba(255, 255, 255, 0.16);
  flex-shrink: 0;
}
.level-progress {
  margin-top: 48rpx;
  max-width: 600rpx;
}
.progress-copy {
  display: flex;
  justify-content: space-between;
  font-size: 22rpx;
  margin-bottom: 16rpx;
  color: rgba(255, 255, 255, 0.82);
}
.progress-num {
  font-weight: 700;
}
.level-progress .progress-track {
  background: rgba(255, 255, 255, 0.16);
}
.level-progress .progress-fill {
  background: var(--orange);
}

/* 数字统计卡片 */
.profile-numbers {
  display: flex;
  padding: 48rpx 24rpx;
  margin: -60rpx 0 40rpx;
  position: relative;
  box-shadow: 0 16rpx 64rpx rgba(28, 53, 105, 0.12);
}
.profile-numbers view {
  flex: 1;
  text-align: center;
  border-right: 2rpx solid var(--line);
}
.profile-numbers view:last-child { border-right: none; }
.big-num {
  display: block;
  font-size: 44rpx;
  font-weight: 800;
  color: var(--ink);
}
.small-label {
  display: block;
  color: var(--muted);
  font-size: 22rpx;
  margin-top: 8rpx;
}

/* 目标卡片 */
.goal-card {
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 32rpx;
  margin-bottom: 40rpx;
}
.goal-icon {
  width: 92rpx;
  height: 92rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: var(--orange);
  background: var(--orange-soft);
  flex-shrink: 0;
}
.goal-copy { flex: 1; min-width: 0; }
.title-md {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--ink);
}
.meta {
  color: var(--muted);
  font-size: 24rpx;
}
.goal-copy .meta {
  margin: 10rpx 0 20rpx;
  font-size: 24rpx;
}

/* 菜单 */
.menu-card {
  margin-bottom: 40rpx;
}
.menu-row {
  display: flex;
  align-items: center;
  gap: 24rpx;
  min-height: 120rpx;
  padding: 0 36rpx;
  border-bottom: 2rpx solid var(--line);
  font-size: 26rpx;
}
.menu-row:last-child { border-bottom: none; }
.menu-icon {
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: var(--blue);
  background: var(--blue-soft);
  flex-shrink: 0;
}
.menu-label {
  flex: 1;
  font-weight: 600;
  color: var(--ink);
}
.menu-value {
  color: var(--muted);
  font-size: 22rpx;
  max-width: 240rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 退出登录 */
.logout {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16rpx;
  padding: 30rpx;
  color: #d94b4b;
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  font-size: 26rpx;
  font-weight: 600;
}

/* 个人中心功能面板 */
.panel-mask {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: flex-end;
  background: rgba(8, 23, 58, 0.42);
}
.profile-panel {
  width: 100%;
  max-height: 72vh;
  padding: 36rpx 32rpx calc(32rpx + env(safe-area-inset-bottom));
  border-radius: 28rpx 28rpx 0 0;
  background: var(--surface);
  overflow-y: auto;
}
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24rpx;
}
.panel-title {
  font-size: 34rpx;
  font-weight: 800;
  color: var(--ink);
}
.panel-close {
  color: var(--muted);
  font-size: 24rpx;
  padding: 12rpx;
}
.panel-copy {
  padding: 8rpx 0 24rpx;
  color: #54627d;
  font-size: 26rpx;
  line-height: 1.8;
}
.panel-empty {
  padding: 36rpx 0;
  color: var(--muted);
  font-size: 24rpx;
  line-height: 1.7;
}
.panel-cta {
  margin-top: 16rpx;
  padding: 24rpx;
  border-radius: var(--radius);
  color: white;
  background: var(--blue);
  text-align: center;
  font-size: 26rpx;
  font-weight: 700;
}
.favorite-list {
  display: flex;
  flex-direction: column;
}
.favorite-row {
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 20rpx 0;
  border-bottom: 2rpx solid var(--line);
}
.favorite-row:last-child { border-bottom: none; }
.favorite-cover {
  width: 112rpx;
  height: 84rpx;
  border-radius: var(--radius);
  flex-shrink: 0;
}
.favorite-copy { flex: 1; min-width: 0; }
.favorite-copy .meta { margin-top: 8rpx; font-size: 22rpx; }

/* 身体数据面板 */
.body-panel { padding-bottom: 8rpx; }
.body-form {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
  margin: 8rpx 0 24rpx;
}
.body-field { display: flex; flex-direction: column; gap: 10rpx; }
.body-label { color: var(--ink); font-size: 24rpx; font-weight: 600; }
.body-input {
  height: 80rpx;
  padding: 0 24rpx;
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  background: var(--canvas);
  color: var(--ink);
  font-size: 26rpx;
}
.body-placeholder { color: var(--muted); font-size: 24rpx; }
.body-history {
  margin-top: 28rpx;
  border-top: 2rpx solid var(--line);
  padding-top: 12rpx;
}
.body-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12rpx;
  padding: 16rpx 0;
  border-bottom: 2rpx solid var(--line);
  font-size: 23rpx;
}
.body-row:last-child { border-bottom: none; }
.body-date { color: var(--muted); min-width: 190rpx; }
.body-value { color: var(--ink); font-weight: 600; }

/* 消息面板 */
.notice-panel { padding-bottom: 8rpx; }
.notice-list { display: flex; flex-direction: column; }
.notice-row {
  padding: 22rpx 0;
  border-bottom: 2rpx solid var(--line);
}
.notice-row:last-child { border-bottom: none; }
.notice-row.unread .notice-title { color: var(--blue); }
.notice-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}
.notice-title {
  flex: 1;
  min-width: 0;
  color: var(--ink);
  font-size: 26rpx;
  font-weight: 700;
}
.notice-time { color: var(--muted); font-size: 20rpx; flex-shrink: 0; }
.notice-copy {
  margin-top: 10rpx;
  color: #54627d;
  font-size: 24rpx;
  line-height: 1.7;
}

/* 个人信息身高/体重/BMI 条 */
.body-strip {
  margin-top: 28rpx;
  padding: 20rpx 24rpx;
  border-radius: var(--radius);
  background: rgba(255, 255, 255, 0.14);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.body-strip-item {
  flex: 1;
  text-align: center;
}
.body-strip-sep {
  width: 2rpx;
  height: 44rpx;
  background: rgba(255, 255, 255, 0.22);
}
.body-strip-label {
  display: block;
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.78);
}
.body-strip-val {
  display: block;
  margin-top: 6rpx;
  font-size: 26rpx;
  font-weight: 700;
  color: #ffffff;
}
.goal-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12rpx;
}
.goal-badge {
  font-size: 20rpx;
  font-weight: 700;
  color: #059669;
  background: #ecfdf5;
  padding: 4rpx 14rpx;
  border-radius: 999rpx;
}
.profile-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 10rpx;
  margin-top: 14rpx;
}
.profile-badge-chip {
  font-size: 20rpx;
  font-weight: 600;
  color: var(--blue);
  background: var(--blue-soft);
  padding: 4rpx 12rpx;
  border-radius: 999rpx;
}
</style>
