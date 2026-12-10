<template>
  <view class="plan-sheet card">
    <view v-if="loadError" class="degraded-banner">
      <view class="degraded-left">
        <sport-icon name="alert" :size="30" color="#b45309" />
        <text class="degraded-text">当前暂无法更新个性化排期</text>
      </view>
      <view class="degraded-retry" @click="generate(true)">重试更新</view>
    </view>

    <view class="plan-body">
      <view class="plan-head">
        <view class="plan-head-copy">
          <text class="plan-title">本周训练安排</text>
          <text class="plan-sub">{{ summary || '根据你的身体数据与周目标生成每日课程' }}</text>
        </view>
        <view class="plan-regen" :class="{ disabled: loading }" @click="generate(!!plan.length)">
          <sport-icon name="refresh" :size="26" color="#18181b" />
          <text>{{ loading ? '生成中' : (plan.length ? '重新生成' : '生成计划') }}</text>
        </view>
      </view>

      <view v-if="loading && !plan.length" class="skel-stack">
        <view class="skel-row"></view>
        <view class="skel-row short"></view>
      </view>

      <view v-else-if="plan.length" class="day-list">
        <view
          v-for="item in visiblePlan"
          :key="item.day"
          class="day-row"
          :class="{ today: item._idx === todayIdx, rest: item.rest }"
          @click="openCourse(item)"
        >
          <view class="day-main">
            <view class="day-top">
              <text class="day-label">{{ item.day }}{{ item._idx === todayIdx ? ' · 今日' : '' }}</text>
              <text class="day-course">{{ item.course_title }}</text>
            </view>
            <text v-if="item.reason" class="day-reason">{{ item.reason }}</text>
          </view>
          <sport-icon
            v-if="!item.rest && item.course_id"
            name="chevron-right"
            :size="30"
            color="#71717a"
          />
        </view>

        <view v-if="plan.length > 2" class="expand-trigger" @click="expanded = !expanded">
          <text class="expand-text">{{ expanded ? '收起至近期安排' : `展开全部 ${plan.length} 天排期` }}</text>
          <sport-icon :name="expanded ? 'chevron-up' : 'chevron-down'" :size="28" color="#0f766e" />
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import SportIcon from '@/components/sport-icon.vue'

const aiApi = uniCloud.importObject('sport-ai', { customUI: true })
const loading = ref(false)
const summary = ref('')
const plan = ref([])
const loadError = ref(false)
const expanded = ref(false)
const todayIdx = (new Date().getDay() + 6) % 7

const indexedPlan = computed(() =>
  plan.value.map((item, idx) => ({ ...item, _idx: idx }))
)

const visiblePlan = computed(() => {
  if (expanded.value || indexedPlan.value.length <= 2) return indexedPlan.value
  const todayItem = indexedPlan.value.find(i => i._idx === todayIdx)
  const nextItem = indexedPlan.value.find(i => i._idx > todayIdx) || indexedPlan.value[0]
  const picked = []
  if (todayItem) picked.push(todayItem)
  if (nextItem && nextItem !== todayItem) picked.push(nextItem)
  return picked.length ? picked : indexedPlan.value.slice(0, 2)
})

const generate = async (force = false) => {
  if (loading.value) return
  if (!store.userInfo?._id) {
    uni.showToast({ title: '请先登录后生成本周计划', icon: 'none' })
    return
  }
  loading.value = true
  loadError.value = false
  try {
    const res = await aiApi.getWeeklyPlan(force)
    summary.value = res?.summary || ''
    plan.value = Array.isArray(res?.plan) ? res.plan : []
  } catch (e) {
    console.error('[sport-ai] getWeeklyPlan failed', e)
    loadError.value = true
    uni.showToast({ title: '计划更新失败，请稍后重试', icon: 'none' })
  } finally {
    loading.value = false
  }
}

const openCourse = (item) => {
  if (!item || item.rest || !item.course_id) {
    uni.showToast({ title: '今日为恢复日，适当拉伸放松即可', icon: 'none' })
    return
  }
  uni.navigateTo({
    url: `/pages/course-detail/course-detail?id=${encodeURIComponent(item.course_id)}`
  })
}

onMounted(() => {
  if (store.userInfo?._id) generate(false)
})
</script>

<style scoped>
.plan-sheet {
  margin-bottom: 24rpx;
}
.degraded-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  padding: 18rpx 28rpx;
  background: var(--warn-soft);
  border-bottom: 1px solid #fde68a;
}
.degraded-left {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex: 1;
  min-width: 0;
}
.degraded-text {
  font-size: 24rpx;
  color: var(--warn);
}
.degraded-retry {
  font-size: 24rpx;
  font-weight: 600;
  color: var(--warn);
  padding: 8rpx 18rpx;
  border-radius: 10rpx;
  background: #ffffff;
  border: 1px solid #f59e0b;
  flex-shrink: 0;
}
.plan-body {
  padding: 28rpx;
}
.plan-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
}
.plan-head-copy {
  flex: 1;
  min-width: 0;
}
.plan-title {
  display: block;
  font-size: 32rpx;
  font-weight: 600;
  color: var(--ink);
}
.plan-sub {
  display: block;
  margin-top: 6rpx;
  font-size: 26rpx;
  color: var(--ink-secondary);
}
.plan-regen {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  min-height: 68rpx;
  padding: 0 22rpx;
  border-radius: 12rpx;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink);
  font-size: 24rpx;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
}
.plan-regen.disabled {
  opacity: 0.55;
}
.skel-stack {
  margin-top: 24rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.skel-row {
  height: 32rpx;
  width: 100%;
  border-radius: 8rpx;
  background: var(--well);
}
.skel-row.short {
  width: 68%;
}
.day-list {
  margin-top: 20rpx;
  border-top: 1px solid var(--line);
}
.day-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  padding: 22rpx 0;
  border-bottom: 1px solid var(--line);
}
.day-row:last-of-type {
  border-bottom: none;
}
.day-row.rest {
  opacity: 0.72;
}
.day-main {
  flex: 1;
  min-width: 0;
}
.day-top {
  display: flex;
  align-items: baseline;
  gap: 14rpx;
}
.day-label {
  font-size: 24rpx;
  font-weight: 600;
  color: var(--muted);
  flex-shrink: 0;
}
.day-row.today .day-label {
  color: var(--accent);
}
.day-course {
  font-size: 28rpx;
  font-weight: 600;
  color: var(--ink);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.day-reason {
  display: block;
  margin-top: 6rpx;
  font-size: 24rpx;
  color: var(--ink-secondary);
  line-height: 1.5;
}
.expand-trigger {
  margin-top: 12rpx;
  padding-top: 16rpx;
  border-top: 1px solid var(--line);
  display: inline-flex;
  align-items: center;
  gap: 6rpx;
}
.expand-text {
  font-size: 26rpx;
  font-weight: 600;
  color: var(--accent);
}
</style>
