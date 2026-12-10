<template>
  <view v-if="visible" class="admin-undo-bar" role="status" aria-live="polite">
    <view class="admin-undo-body">
      <text class="admin-undo-msg">{{ message }}</text>
      <view class="admin-undo-actions">
        <button class="admin-undo-btn" @click="onUndo">
          撤销
          <text class="admin-undo-kbd">{{ modKeyLabel }}Z</text>
        </button>
      </view>
    </view>
    <view class="admin-undo-track">
      <view class="admin-undo-fill" :key="tickKey" :style="{ animationDuration: duration + 'ms' }"></view>
    </view>
  </view>
</template>

<script>
import { modKeyLabel } from '@/js_sdk/uni-admin/keyboard.js';

export default {
  name: 'AdminUndoBar',
  data() {
    return { modKeyLabel };
  },
  props: {
    visible: { type: Boolean, default: false },
    message: { type: String, default: '' },
    duration: { type: Number, default: 5000 },
    tickKey: { type: [Number, String], default: 0 },
  },
  emits: ['undo'],
  methods: {
    onUndo() {
      this.$emit('undo');
    },
  },
};
</script>

<style scoped>
.admin-undo-bar {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 1200;
  min-width: 320px;
  max-width: calc(100vw - 32px);
  background-color: #18181b;
  color: #ffffff;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 10px 28px rgba(24, 24, 27, 0.22);
  animation: undo-enter 200ms cubic-bezier(0.22, 1, 0.36, 1);
}

.admin-undo-body {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
}

.admin-undo-msg {
  font-size: 13px;
  line-height: 1.45;
  color: #f4f4f5;
}

.admin-undo-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.admin-undo-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: #2dd4bf;
  background-color: rgba(45, 212, 191, 0.12);
  border: 1px solid rgba(45, 212, 191, 0.28);
  border-radius: 6px;
  cursor: pointer;
}

.admin-undo-btn::after {
  border: none;
}

.admin-undo-btn:active {
  transform: scale(0.98);
}

.admin-undo-kbd {
  font-size: 11px;
  font-weight: 500;
  color: rgba(244, 244, 245, 0.72);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.admin-undo-track {
  height: 2px;
  width: 100%;
  background-color: rgba(255, 255, 255, 0.12);
}

.admin-undo-fill {
  height: 100%;
  width: 100%;
  background-color: #2dd4bf;
  transform-origin: left center;
  animation-name: undo-drain;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}

@keyframes undo-enter {
  from {
    opacity: 0;
    transform: translate(-50%, 10px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0);
  }
}

@keyframes undo-drain {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}
</style>
