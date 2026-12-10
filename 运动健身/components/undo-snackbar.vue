<template>
  <view v-if="visible" class="undo-wrap" :class="{ lifted }">
    <view class="undo-inner">
      <text class="undo-msg">{{ message }}</text>
      <view class="undo-btn" @click="onUndo">{{ actionText }}</view>
    </view>
    <view class="undo-bar-track">
      <view class="undo-bar-fill" :key="tickKey"></view>
    </view>
  </view>
</template>

<script setup>
defineProps({
  visible: { type: Boolean, default: false },
  message: { type: String, default: '' },
  actionText: { type: String, default: '撤销' },
  lifted: { type: Boolean, default: false },
  tickKey: { type: Number, default: 0 }
})

const emit = defineEmits(['undo'])
const onUndo = () => emit('undo')
</script>

<style scoped>
.undo-wrap {
  position: fixed;
  left: 24rpx;
  right: 24rpx;
  bottom: calc(28rpx + env(safe-area-inset-bottom));
  z-index: 950;
  background: #18181b;
  color: #ffffff;
  border-radius: 20rpx;
  overflow: hidden;
}
.undo-wrap.lifted {
  bottom: calc(156rpx + env(safe-area-inset-bottom));
}
.undo-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20rpx;
  padding: 22rpx 28rpx;
}
.undo-msg {
  flex: 1;
  min-width: 0;
  font-size: 26rpx;
  line-height: 1.45;
  color: #f4f4f5;
}
.undo-btn {
  flex-shrink: 0;
  font-size: 26rpx;
  font-weight: 600;
  color: #2dd4bf;
  padding: 8rpx 12rpx;
}
.undo-bar-track {
  width: 100%;
  height: 4rpx;
  background: #27272a;
}
.undo-bar-fill {
  height: 100%;
  width: 100%;
  background: #2dd4bf;
  transform-origin: left center;
  animation: undoCountdown 5000ms linear forwards;
}
@keyframes undoCountdown {
  from { transform: scaleX(1); }
  to { transform: scaleX(0); }
}
</style>
