<template>
  <view v-if="open" class="cmd-overlay" @click="close">
    <view class="cmd-dialog" @click.stop>
      <view class="cmd-search-row">
        <text class="cmd-search-mark">{{ modKeyLabel }}</text>
        <input
          id="admin-cmd-input"
          class="cmd-input"
          type="text"
          v-model="keyword"
          placeholder="输入页面或操作（如：课程、分类、训练记录、新建）..."
          @confirm="runActive"
        />
        <text class="kbd-hint">Esc</text>
      </view>

      <scroll-view scroll-y class="cmd-list">
        <view v-if="!filteredCommands.length" class="cmd-empty">
          没有匹配的指令，试试搜索“课程”、“分类”或“记录”
        </view>
        <view
          v-for="(cmd, idx) in filteredCommands"
          :key="cmd.id"
          class="cmd-item"
          :class="{ active: idx === activeIndex }"
          @mouseenter="activeIndex = idx"
          @click="execute(cmd)"
        >
          <view class="cmd-item-main">
            <text class="cmd-item-group">{{ cmd.group }}</text>
            <text class="cmd-item-title">{{ cmd.title }}</text>
          </view>
          <text v-if="cmd.shortcut" class="kbd-hint">{{ cmd.shortcut }}</text>
        </view>
      </scroll-view>

      <view class="cmd-footer">
        <text class="cmd-foot-item">↑↓ 选择</text>
        <text class="cmd-foot-item">Enter 执行</text>
        <text class="cmd-foot-item">列表页支持 / 搜索 · J/K 选行 · N 新建 · {{ modKeyLabel }}+Z 撤销</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { modKeyLabel } from '@/js_sdk/uni-admin/keyboard.js';

const open = ref(false);
const keyword = ref('');
const activeIndex = ref(0);

const COMMANDS = [
  {
    id: 'go-dashboard',
    group: '页面',
    title: '数据看板',
    keywords: 'dashboard home 看板 首页 概览',
    shortcut: '',
    run: () => uni.reLaunch({ url: '/' }),
  },
  {
    id: 'go-courses',
    group: '页面',
    title: '课程管理列表',
    keywords: 'course 课程 列表',
    shortcut: '',
    run: () => uni.redirectTo({ url: '/pages/sport-course/list' }),
  },
  {
    id: 'go-categories',
    group: '页面',
    title: '课程分类管理',
    keywords: 'category 分类 类目',
    shortcut: '',
    run: () => uni.redirectTo({ url: '/pages/sport-category/list' }),
  },
  {
    id: 'go-records',
    group: '页面',
    title: '训练记录管理',
    keywords: 'record 训练 记录 打卡',
    shortcut: '',
    run: () => uni.redirectTo({ url: '/pages/sport-records/list' }),
  },
  {
    id: 'go-users',
    group: '页面',
    title: '用户管理',
    keywords: 'user 用户 账号',
    shortcut: '',
    run: () => uni.redirectTo({ url: '/pages/system/user/list' }),
  },
  {
    id: 'act-new-course',
    group: '操作',
    title: '发布新课程',
    keywords: 'add new course 新建 发布 课程',
    shortcut: 'N',
    run: () => uni.navigateTo({ url: '/pages/sport-course/add' }),
  },
  {
    id: 'act-new-category',
    group: '操作',
    title: '新增课程分类',
    keywords: 'add new category 新增 分类',
    shortcut: '',
    run: () => {
      const pages = getCurrentPages();
      const cur = pages[pages.length - 1];
      if (cur && cur.route === 'pages/sport-category/list') {
        uni.$emit('admin:cmd', { action: 'new-category' });
      } else {
        uni.redirectTo({
          url: '/pages/sport-category/list',
          success: () => setTimeout(() => uni.$emit('admin:cmd', { action: 'new-category' }), 260),
        });
      }
    },
  },
  {
    id: 'act-new-record',
    group: '操作',
    title: '新增训练记录',
    keywords: 'add new record 新增 记录 补录',
    shortcut: '',
    run: () => {
      const pages = getCurrentPages();
      const cur = pages[pages.length - 1];
      if (cur && cur.route === 'pages/sport-records/list') {
        uni.$emit('admin:cmd', { action: 'new-record' });
      } else {
        uni.redirectTo({
          url: '/pages/sport-records/list',
          success: () => setTimeout(() => uni.$emit('admin:cmd', { action: 'new-record' }), 260),
        });
      }
    },
  },
  {
    id: 'act-refresh',
    group: '操作',
    title: '刷新当前页面数据',
    keywords: 'refresh reload 刷新 重载',
    shortcut: 'R',
    run: () => uni.$emit('admin:cmd', { action: 'refresh' }),
  },
];

const filteredCommands = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  if (!q) return COMMANDS;
  return COMMANDS.filter(
    (c) =>
      c.title.toLowerCase().includes(q) ||
      c.group.toLowerCase().includes(q) ||
      c.keywords.toLowerCase().includes(q)
  );
});

watch(filteredCommands, () => {
  activeIndex.value = 0;
});

const focusInput = () => {
  // #ifdef H5
  nextTick(() => {
    const el = document.querySelector('#admin-cmd-input input, input#admin-cmd-input');
    if (el && typeof el.focus === 'function') el.focus();
  });
  // #endif
};

const show = () => {
  open.value = true;
  keyword.value = '';
  activeIndex.value = 0;
  // #ifdef H5
  if (typeof window !== 'undefined') window.__SPORT_CMD_PALETTE_OPEN__ = true;
  // #endif
  focusInput();
};

const close = () => {
  open.value = false;
  // #ifdef H5
  if (typeof window !== 'undefined') window.__SPORT_CMD_PALETTE_OPEN__ = false;
  // #endif
};

const toggle = () => {
  if (open.value) close();
  else show();
};

const execute = (cmd) => {
  if (!cmd) return;
  close();
  cmd.run();
};

const runActive = () => {
  // keydown 已执行过一次；keyup 的 @confirm 不应再执行
  if (!open.value) return;
  const list = filteredCommands.value;
  if (list.length) execute(list[activeIndex.value] || list[0]);
};

// #ifdef H5
const onGlobalKeyDown = (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    toggle();
    return;
  }
  if (!open.value) return;

  if (e.key === 'Escape') {
    e.preventDefault();
    e.stopImmediatePropagation();
    close();
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    const len = filteredCommands.value.length;
    if (len) activeIndex.value = (activeIndex.value + 1) % len;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    const len = filteredCommands.value.length;
    if (len) activeIndex.value = (activeIndex.value - 1 + len) % len;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    runActive();
  }
};
// #endif

onMounted(() => {
  // #ifdef H5
  if (typeof window !== 'undefined') window.addEventListener('keydown', onGlobalKeyDown);
  // #endif
});

onBeforeUnmount(() => {
  // #ifdef H5
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onGlobalKeyDown);
    window.__SPORT_CMD_PALETTE_OPEN__ = false;
  }
  // #endif
});

defineExpose({ show, close, toggle });
</script>

<style scoped>
.cmd-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background-color: rgba(24, 24, 27, 0.36);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 12vh;
}

.cmd-dialog {
  width: 560px;
  max-width: calc(100vw - 32px);
  background-color: #ffffff;
  border: 1px solid #e4e4e7;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 18px 48px rgba(24, 24, 27, 0.16);
  animation: cmd-enter 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.cmd-search-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid #e4e4e7;
}

.cmd-search-mark {
  font-size: 14px;
  font-weight: 600;
  color: #0f766e;
}

.cmd-input {
  flex: 1;
  font-size: 14px;
  color: #18181b;
  height: 24px;
}

.cmd-list {
  max-height: 340px;
  padding: 6px;
}

.cmd-empty {
  padding: 28px 16px;
  text-align: center;
  font-size: 13px;
  color: #71717a;
}

.cmd-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color 120ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.cmd-item.active {
  background-color: #f0fdfa;
}

.cmd-item-main {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cmd-item-group {
  font-size: 11px;
  font-weight: 500;
  color: #52525b;
  background-color: #f1f3f5;
  padding: 2px 6px;
  border-radius: 4px;
}

.cmd-item.active .cmd-item-group {
  color: #0f766e;
  background-color: #ccfbf1;
}

.cmd-item-title {
  font-size: 14px;
  font-weight: 500;
  color: #18181b;
}

.cmd-footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 10px 16px;
  background-color: #f7f8fa;
  border-top: 1px solid #e4e4e7;
  font-size: 12px;
  color: #71717a;
}

@keyframes cmd-enter {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(0.98);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
