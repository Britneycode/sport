<template>
  <view v-if="session && session.courseId" class="active-bar" @click="onResume">
    <view class="pulse-dot"></view>
    <view class="active-copy">
      <text class="active-title">训练进行中 · {{ session.courseTitle || '运动课程' }}</text>
      <text class="active-sub">已进行 {{ elapsedMin }} 分钟，点击继续或结束保存</text>
    </view>
    <text class="active-cta">继续 →</text>
  </view>
</template>

<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  session: { type: Object, default: null }
})

const now = ref(Date.now())
let timer = null

const elapsedMin = computed(() => {
  const started = Number(props.session?.startedAt || 0)
  if (!started) return 1
  return Math.max(1, Math.floor((now.value - started) / 60000))
})

onMounted(() => {
  timer = setInterval(() => { now.value = Date.now() }, 60000)
})

onUnmounted(() => {
  if (timer) { clearInterval(timer); timer = null }
})

const onResume = () => {
  if (!props.session?.courseId) return
  uni.navigateTo({
    url: `/pages/course-detail/course-detail?id=${encodeURIComponent(props.session.courseId)}`
  })
}
</script>

<style scoped>
.active-bar {
  display: flex;
  align-items: center;
  gap: 16rpx;
  padding: 20rpx 24rpx;
  margin-bottom: 24rpx;
  border-radius: 24rpx;
  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
  color: #ffffff;
  box-shadow: 0 12rpx 28rpx rgba(37, 99, 235, 0.25);
}
.pulse-dot {
  width: 16rpx;
  height: 16rpx;
  border-radius: 50%;
  background: #4ade80;
  flex-shrink: 0;
}
.active-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.active-title {
  font-size: 26rpx;
  font-weight: 700;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.active-sub {
  font-size: 22rpx;
  opacity: 0.85;
}
.active-cta {
  font-size: 24rpx;
  font-weight: 700;
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.2);
  flex-shrink: 0;
}
</style>
