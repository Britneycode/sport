<template>
  <view>
    <view class="uni-header">
      <view class="uni-group">
        <input
          class="uni-search"
          type="text"
          v-model="query"
          @confirm="search"
          placeholder="按 / 搜索分类名称"
        />
        <button class="uni-button" type="default" size="mini" @click="search">搜索</button>
        <button class="uni-button" type="primary" size="mini" @click="openForm('add')">
          新增分类<text class="kbd-hint kbd-hint-inverse">N</text>
        </button>
      </view>
    </view>
    <view class="uni-container">
      <unicloud-db
        ref="udb"
        collection="sport-category"
        :where="where"
        page-data="replace"
        orderby="sort asc, created_at asc"
        :getcount="true"
        :page-size="50"
        v-slot:default="{ data, loading, error }"
        loadtime="manual"
        @load="onqueryload"
      >
        <uni-table ref="table" :loading="loading" :emptyText="error.message ? '分类列表加载失败，请重试' : '暂无分类数据'" border stripe>
          <uni-tr>
            <uni-th align="center" width="70">排序</uni-th>
            <uni-th align="center">分类名称</uni-th>
            <uni-th align="center">分类说明</uni-th>
            <uni-th align="center" width="120">课程数</uni-th>
            <uni-th align="center" width="150">创建时间</uni-th>
            <uni-th align="center" width="160">操作</uni-th>
          </uni-tr>
          <uni-tr
            v-for="(item, index) in data"
            :key="item._id || index"
            :class="{ 'kbd-row-active': index === activeRowIndex }"
            @click="activeRowIndex = index"
          >
            <uni-td align="center" class="tabular-nums">{{ item.sort }}</uni-td>
            <uni-td align="center">{{ item.name }}</uni-td>
            <uni-td align="center">{{ item.description || '-' }}</uni-td>
            <uni-td align="center" class="tabular-nums">{{ courseCountMap[item.name] === undefined ? '-' : courseCountMap[item.name] }}</uni-td>
            <uni-td align="center" class="tabular-nums"><uni-dateformat :date="item.created_at" :threshold="[0, 0]" /></uni-td>
            <uni-td align="center">
              <view class="uni-group">
                <button class="uni-button" size="mini" type="default" @click.stop="openForm('edit', item)">修改</button>
                <button class="uni-button" size="mini" type="warn" @click.stop="confirmDelete(item)">删除</button>
              </view>
            </uni-td>
          </uni-tr>
        </uni-table>
        <view class="kbd-shortcut-bar">
          <text class="kbd-shortcut-item"><text class="kbd-hint">/</text> 搜索</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">J</text><text class="kbd-hint">K</text> 移动行</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">Enter</text> 编辑选中行</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">N</text> 新增分类</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">{{ modKeyLabel }}+K</text> 指令面板</text>
        </view>
        <view class="uni-pagination-box">
          <uni-pagination show-picker :page-size="50" :current="pageCurrent" :total="pageTotal" @change="onPageChanged" />
        </view>
      </unicloud-db>
    </view>

    <uni-popup ref="formPopup" type="dialog" @change="onPopupChange">
      <view class="category-form">
        <view class="category-form-title">{{ formMode === 'add' ? '新增分类' : '修改分类' }}</view>
        <uni-forms ref="formRef" :model="formData" labelWidth="80">
          <uni-forms-item label="分类名称" required>
            <uni-easyinput v-model="formData.name" placeholder="不超过 20 个字" :maxlength="20" trim="both" />
          </uni-forms-item>
          <uni-forms-item label="排序权重">
            <uni-easyinput v-model="formData.sort" type="number" placeholder="数字越小越靠前" />
          </uni-forms-item>
          <uni-forms-item label="分类说明">
            <uni-easyinput v-model="formData.description" type="textarea" :autoHeight="true" :maxlength="100" placeholder="选填" />
          </uni-forms-item>
        </uni-forms>
        <view class="uni-dialog-button-group">
          <button class="uni-button" size="mini" type="default" @click="closeForm">取消</button>
          <button class="uni-button" size="mini" type="primary" :disabled="submitting" @click="submitForm">
            {{ submitting ? '保存中...' : '保存' }}
          </button>
        </view>
      </view>
    </uni-popup>
  </view>
</template>

<script setup>
import { ref } from 'vue';
import { onHide, onReady, onShow, onUnload } from '@dcloudio/uni-app';
import { bindAdminKeys, focusSearchSelector, modKeyLabel } from '@/js_sdk/uni-admin/keyboard.js';

const db = uniCloud.database();
const udb = ref(null);
const table = ref(null);
const formPopup = ref(null);
const formRef = ref(null);

const query = ref('');
const where = ref('');
const pageCurrent = ref(1);
const pageTotal = ref(0);
const courseCountMap = ref({});
const rowsData = ref([]);
const activeRowIndex = ref(-1);
const popupOpen = ref(false);

const formMode = ref('add');
const formData = ref({ name: '', sort: 0, description: '' });
const editingId = ref('');
const submitting = ref(false);

const search = () => {
  const q = query.value.trim();
  where.value = q ? `new RegExp(${JSON.stringify(q)}, 'i').test(name)` : '';
  loadData();
};

const loadData = () => {
  udb.value && udb.value.loadData({ clear: true });
};

const onPageChanged = (e) => {
  activeRowIndex.value = -1;
  udb.value && udb.value.loadData({ current: e.current });
};

const loadCourseCounts = async (names) => {
  if (!names.length) {
    courseCountMap.value = {};
    return;
  }
  const _ = db.command;
  try {
    const res = await db
      .collection('sport-course')
      .where({ category: _.in(names) })
      .field({ category: true })
      .limit(500)
      .get();
    const map = {};
    for (const name of names) map[name] = 0;
    for (const row of res.result.data || []) {
      if (map[row.category] !== undefined) map[row.category] += 1;
    }
    courseCountMap.value = map;
  } catch (e) {
    courseCountMap.value = {};
  }
};

const onqueryload = (data, ended, pagination) => {
  rowsData.value = data || [];
  if (activeRowIndex.value >= rowsData.value.length) {
    activeRowIndex.value = rowsData.value.length - 1;
  }
  if (pagination) {
    pageTotal.value = pagination.count;
    pageCurrent.value = pagination.current;
  }
  loadCourseCounts((data || []).map((item) => item.name));
};

const onPopupChange = (e) => {
  popupOpen.value = !!(e && e.show);
};

const openForm = (mode, item) => {
  formMode.value = mode;
  if (mode === 'edit' && item) {
    editingId.value = item._id;
    formData.value = {
      name: item.name || '',
      sort: item.sort ?? 0,
      description: item.description || '',
    };
  } else {
    editingId.value = '';
    formData.value = { name: '', sort: 0, description: '' };
  }
  popupOpen.value = true;
  formPopup.value.open();
};

const closeForm = () => {
  popupOpen.value = false;
  formPopup.value.close();
};

const submitForm = async () => {
  const name = (formData.value.name || '').trim();
  if (!name) {
    uni.showToast({ title: '请填写分类名称', icon: 'none' });
    return;
  }
  let sort = Number(formData.value.sort);
  if (!Number.isInteger(sort) || sort < 0) {
    uni.showToast({ title: '排序权重需为不小于 0 的整数', icon: 'none' });
    return;
  }
  const payload = { name, sort, description: (formData.value.description || '').trim() };

  submitting.value = true;
  try {
    const dup = await db.collection('sport-category').where({ name }).get();
    const dupRows = (dup.result.data || []).filter((row) => row._id !== editingId.value);
    if (dupRows.length) {
      uni.showToast({ title: '已存在同名分类', icon: 'none' });
      return;
    }
    if (formMode.value === 'edit') {
      await db.collection('sport-category').doc(editingId.value).update(payload);
      uni.showToast({ title: '修改成功' });
    } else {
      await db.collection('sport-category').add(payload);
      uni.showToast({ title: '新增成功' });
    }
    closeForm();
    loadData();
  } catch (err) {
    console.error('[sport-category] submitForm failed', err);
    uni.showModal({ content: '保存失败，请稍后重试', showCancel: false });
  } finally {
    submitting.value = false;
  }
};

// 删除后把剩下的分类按当前顺序重排成 1,2,3…，避免出现断号
const resequence = async () => {
  const res = await db.collection('sport-category').orderBy('sort asc, created_at asc').limit(200).get();
  const rows = res.result.data || [];
  const tasks = [];
  rows.forEach((row, index) => {
    const next = index + 1;
    if (Number(row.sort) !== next) {
      tasks.push(db.collection('sport-category').doc(row._id).update({ sort: next }));
    }
  });
  if (tasks.length) await Promise.all(tasks);
};

// 高风险级联删除：若分类仍有关联课程，显式展示受影响数量并阻塞确认
const confirmDelete = (item) => {
  const count = courseCountMap.value[item.name];
  const content =
    count > 0
      ? `分类「${item.name}」下仍有 ${count} 门关联课程。删除后这些课程将不再出现在该分类筛选项中，确定删除吗？`
      : `确定删除分类「${item.name}」吗？`;
  uni.showModal({
    title: '删除分类',
    content,
    success: async (res) => {
      if (!res.confirm) return;
      try {
        await db.collection('sport-category').doc(item._id).remove();
        await resequence();
        uni.showToast({ title: '已删除' });
        loadData();
      } catch (err) {
        console.error('[sport-category] remove failed', err);
        uni.showModal({ content: '删除失败，请稍后重试', showCancel: false });
      }
    },
  });
};

let unbindKeys = null;

const bindKeys = () =>
  bindAdminKeys({
    onSearchFocus: () => focusSearchSelector(),
    onNextRow: () => {
      if (popupOpen.value || !rowsData.value.length) return;
      activeRowIndex.value = Math.min(rowsData.value.length - 1, activeRowIndex.value + 1);
    },
    onPrevRow: () => {
      if (popupOpen.value || !rowsData.value.length) return;
      activeRowIndex.value = activeRowIndex.value <= 0 ? 0 : activeRowIndex.value - 1;
    },
    onEnterRow: () => {
      if (popupOpen.value) return false;
      const item = rowsData.value[activeRowIndex.value];
      if (!item) return false;
      openForm('edit', item);
      return true;
    },
    onNew: () => {
      if (!popupOpen.value) openForm('add');
    },
    onRefresh: () => {
      if (!popupOpen.value) loadData();
    },
    onEscape: () => {
      if (popupOpen.value) {
        closeForm();
      } else {
        activeRowIndex.value = -1;
      }
    },
  });

const onCmd = (payload) => {
  if (!payload) return;
  if (payload.action === 'new-category') openForm('add');
  else if (payload.action === 'refresh') loadData();
};
uni.$on('admin:cmd', onCmd);

onShow(() => {
  unbindKeys = bindKeys();
});

onHide(() => {
  if (unbindKeys) {
    unbindKeys();
    unbindKeys = null;
  }
});

onReady(() => {
  udb.value && udb.value.loadData();
});

onUnload(() => {
  if (unbindKeys) {
    unbindKeys();
    unbindKeys = null;
  }
  uni.$off('admin:cmd', onCmd);
});
</script>

<style scoped>
.category-form {
  width: 440px;
  max-width: 90vw;
  padding: 22px;
  background-color: #ffffff;
  border: 1px solid #e4e4e7;
  border-radius: 12px;
}
.category-form-title {
  margin-bottom: 18px;
  font-size: 16px;
  font-weight: 600;
  color: #18181b;
}
</style>
