<template>
  <view v-if="session && session.courseId" class="active-bar" @click="onResume">
    <view class="active-copy">
      <text class="active-title">{{ session.courseTitle || '运动课程' }}</text>
      <text class="active-sub tabular">已进行 {{ elapsedMin }} 分钟 · 点击继续跟练</text>
    </view>
    <view class="active-cta">
      <sport-icon name="play" :size="26" color="#091312" />
      <text class="active-cta-text">继续</text>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import SportIcon from '@/components/sport-icon.vue'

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
  justify-content: space-between;
  gap: 20rpx;
  padding: 16rpx 16rpx 16rpx 28rpx;
  margin-bottom: 24rpx;
  border-radius: 24rpx;
  background: var(--dark-canvas);
  border: 1px solid var(--dark-line);
  color: var(--dark-ink);
}
.active-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.active-title {
  font-size: 28rpx;
  font-weight: 600;
  color: var(--dark-ink);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.active-sub {
  font-size: 24rpx;
  color: var(--dark-muted);
}
.active-cta {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  min-height: 72rpx;
  padding: 0 24rpx;
  border-radius: 12rpx;
  background: var(--dark-accent);
  flex-shrink: 0;
}
.active-cta-text {
  font-size: 26rpx;
  font-weight: 600;
  color: #091312;
}
</style>
