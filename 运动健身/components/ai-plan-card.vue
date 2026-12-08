<template>
  <view class="ai-card card">
    <view class="ai-head">
      <view>
        <text class="ai-title">AI 本周训练计划</text>
        <text class="ai-sub">{{ summary || '结合身体数据与周目标，自动匹配课程库' }}</text>
      </view>
      <view class="ai-btn" :class="{ disabled: loading }" @click="generate(!!plan.length)">
        {{ loading ? '编排中…' : (plan.length ? '换一版' : '一键生成') }}
      </view>
    </view>

    <view v-if="loadError" class="ai-fallback">
      <text class="ai-fallback-text">AI 教练暂不可用，请稍后再试</text>
    </view>
    <scroll-view v-else-if="plan.length" class="day-scroll" scroll-x :show-scrollbar="false">
      <view class="day-list">
        <view
          v-for="(item, idx) in plan"
          :key="item.day"
          class="day-chip"
          :class="{ today: idx === todayIdx, rest: item.rest }"
          @click="openCourse(item)"
        >
          <text class="day-name">{{ item.day }}{{ idx === todayIdx ? ' · 今天' : '' }}</text>
          <text class="day-course">{{ item.course_title }}</text>
          <text class="day-reason">{{ item.reason }}</text>
        </view>
      </view>
    </scroll-view>
  </view>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'

const aiApi = uniCloud.importObject('sport-ai', { customUI: true })
const loading = ref(false)
const summary = ref('')
const plan = ref([])
const loadError = ref(false)
const todayIdx = (new Date().getDay() + 6) % 7 // 周一=0 .. 周日=6

const generate = async (force = false) => {
  if (loading.value) return
  if (!store.userInfo?._id) {
    uni.showToast({ title: '请先登录后生成 AI 计划', icon: 'none' })
    return
  }
  loading.value = true
  try {
    const res = await aiApi.getWeeklyPlan(force)
    summary.value = res?.summary || ''
    plan.value = Array.isArray(res?.plan) ? res.plan : []
  } catch (e) {
    console.error('[sport-ai] getWeeklyPlan failed', e)
    // FC 挂了时不只弹 toast，卡片本身显示兜底文案，避免一片空白
    loadError.value = true
    uni.showToast({ title: e?.errMsg || '计划生成失败，请稍后重试', icon: 'none' })
  } finally {
    loading.value = false
  }
}

const openCourse = (item) => {
  if (!item || item.rest || !item.course_id) {
    uni.showToast({ title: '今天是主动恢复日，适当拉伸放松即可', icon: 'none' })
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
.ai-card {
  padding: 28rpx;
  margin-bottom: 24rpx;
}
.ai-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
}
.ai-title {
  display: block;
  font-size: 30rpx;
  font-weight: 700;
  color: #0f172a;
}
.ai-sub {
  display: block;
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #64748b;
}
.ai-btn {
  padding: 12rpx 24rpx;
  border-radius: 999rpx;
  background: #2563eb;
  color: #ffffff;
  font-size: 24rpx;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}
.ai-btn.disabled {
  opacity: 0.6;
}
.ai-fallback {
  margin-top: 20rpx;
  padding: 28rpx;
  border-radius: 20rpx;
  background: #f8fafc;
  border: 2rpx solid #e2e8f0;
  text-align: center;
}
.ai-fallback-text {
  font-size: 24rpx;
  color: #64748b;
}
.day-scroll {
  margin-top: 20rpx;
  width: 100%;
}
.day-list {
  display: flex;
  gap: 16rpx;
  padding-bottom: 4rpx;
}
.day-chip {
  width: 240rpx;
  flex-shrink: 0;
  padding: 20rpx;
  border-radius: 20rpx;
  background: #f8fafc;
  border: 2rpx solid #e2e8f0;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}
.day-chip.today {
  background: #eff6ff;
  border-color: #2563eb;
}
.day-chip.rest {
  opacity: 0.78;
}
.day-name {
  font-size: 22rpx;
  font-weight: 600;
  color: #2563eb;
}
.day-course {
  font-size: 26rpx;
  font-weight: 700;
  color: #0f172a;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.day-reason {
  font-size: 21rpx;
  color: #64748b;
  line-height: 1.4;
}
</style>
