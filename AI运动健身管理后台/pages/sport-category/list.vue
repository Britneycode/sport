<template>
  <view>
    <view class="uni-header">
      <view class="uni-group">
        <input class="uni-search" type="text" v-model="query" @confirm="search" placeholder="搜索分类名称" />
        <button class="uni-button" type="default" size="mini" @click="search">搜索</button>
        <button class="uni-button" type="default" size="mini" @click="openForm('add')">新增分类</button>
      </view>
    </view>
    <view class="uni-container">
      <unicloud-db ref="udb" collection="sport-category" :where="where" page-data="replace"
        orderby="sort asc, created_at asc" :getcount="true" :page-size="50"
        v-slot:default="{ data, loading, error }" loadtime="manual" @load="onqueryload">
        <uni-table ref="table" :loading="loading" :emptyText="error.message || '没有更多数据'" border stripe>
          <uni-tr>
            <uni-th align="center" width="60">排序</uni-th>
            <uni-th align="center">分类名称</uni-th>
            <uni-th align="center">分类说明</uni-th>
            <uni-th align="center" width="120">课程数</uni-th>
            <uni-th align="center" width="140">创建时间</uni-th>
            <uni-th align="center" width="150">操作</uni-th>
          </uni-tr>
          <uni-tr v-for="(item, index) in data" :key="index">
            <uni-td align="center">{{ item.sort }}</uni-td>
            <uni-td align="center">{{ item.name }}</uni-td>
            <uni-td align="center">{{ item.description || '-' }}</uni-td>
            <uni-td align="center">{{ courseCountMap[item.name] === undefined ? '-' : courseCountMap[item.name] }}</uni-td>
            <uni-td align="center"><uni-dateformat :date="item.created_at" :threshold="[0, 0]" /></uni-td>
            <uni-td align="center">
              <view class="uni-group">
                <button class="uni-button" size="mini" type="primary" @click="openForm('edit', item)">修改</button>
                <button class="uni-button" size="mini" type="warn" @click="confirmDelete(item)">删除</button>
              </view>
            </uni-td>
          </uni-tr>
        </uni-table>
        <view class="uni-pagination-box">
          <uni-pagination show-picker :page-size="50" :current="pageCurrent" :total="pageTotal" @change="onPageChanged" />
        </view>
      </unicloud-db>
    </view>

    <uni-popup ref="formPopup" type="dialog">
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
          <button class="uni-button" size="mini" @click="closeForm">取消</button>
          <button class="uni-button" size="mini" type="primary" :disabled="submitting" @click="submitForm">
            {{ submitting ? '提交中...' : '确定' }}
          </button>
        </view>
      </view>
    </uni-popup>
  </view>
</template>

<script setup>
import { ref } from 'vue';
import { onReady } from '@dcloudio/uni-app';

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
  udb.value && udb.value.loadData({ current: e.current });
};

// 顺带统计每个分类下的课程数量，帮助删除前判断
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
  if (pagination) {
    pageTotal.value = pagination.count;
    pageCurrent.value = pagination.current;
  }
  loadCourseCounts((data || []).map((item) => item.name));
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
  formPopup.value.open();
};

const closeForm = () => {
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
    // 名称查重：同名分类会让课程筛选歧义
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
    uni.showModal({ content: err.message || '请求服务失败', showCancel: false });
  } finally {
    submitting.value = false;
  }
};

// 删除后把剩下的分类按当前顺序重排成 1,2,3…，否则会出现断号（删了 5，「拉伸」还停在 6）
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

const confirmDelete = (item) => {
  const count = courseCountMap.value[item.name];
  const content =
    count > 0
      ? `分类「${item.name}」下还有 ${count} 门课程。删除后这些课程的分类会保留原值但不再出现在筛选项里，确定删除吗？`
      : `确定删除分类「${item.name}」吗？`;
  uni.showModal({
    title: '提示',
    content,
    success: async (res) => {
      if (!res.confirm) return;
      try {
        await db.collection('sport-category').doc(item._id).remove();
        await resequence();
        uni.showToast({ title: '删除成功' });
        loadData();
      } catch (err) {
        uni.showModal({ content: err.message || '删除失败', showCancel: false });
      }
    },
  });
};

onReady(() => {
  udb.value && udb.value.loadData();
});
</script>

<style scoped>
.category-form {
  width: 420px;
  max-width: 90vw;
  padding: 20px;
  background-color: #fff;
  border-radius: 8px;
}
.category-form-title {
  margin-bottom: 16px;
  font-size: 16px;
  font-weight: 500;
  text-align: center;
}
</style>
