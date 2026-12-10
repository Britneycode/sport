<template>
  <view class="uni-container">
    <course-form ref="formRef" mode="add" draft-key="sport-course:draft:add" />
    <view class="uni-button-group">
      <button type="primary" class="uni-button" :disabled="submitting" @click="submit">
        {{ submitting ? '提交中...' : '发布课程' }}<text class="kbd-hint kbd-hint-inverse">{{ modKeyLabel }}+S</text>
      </button>
      <button type="default" class="uni-button" :disabled="submitting" @click="goBack">
        返回<text class="kbd-hint">Esc</text>
      </button>
    </view>
  </view>
</template>

<script setup>
  import { getCurrentInstance, nextTick, ref } from 'vue';
  import { onHide, onLoad, onShow, onUnload } from '@dcloudio/uni-app';
  import CourseForm from './course-form.vue';
  import { COURSE_DETAIL_FIELDS } from '@/js_sdk/validator/sport-course.js';
  import { bindAdminKeys, modKeyLabel } from '@/js_sdk/uni-admin/keyboard.js';

  const db = uniCloud.database();
  const dbCollectionName = 'sport-course';
  const { proxy } = getCurrentInstance();

  const formRef = ref(null);
  const submitting = ref(false);

  const showTip = (title) => uni.showToast({ title, icon: 'none' });

  const notifyRefresh = () => {
    const channel = proxy.getOpenerEventChannel && proxy.getOpenerEventChannel();
    if (channel && channel.emit) channel.emit('refreshData');
  };

  const goBack = () => {
    uni.navigateBack({
      fail: () => uni.redirectTo({ url: '/pages/sport-course/list' }),
    });
  };

  const loadCopySource = (id) => {
    uni.showLoading({ title: '加载中...', mask: true });
    db.collection(dbCollectionName)
      .doc(id)
      .field(COURSE_DETAIL_FIELDS)
      .get()
      .then((res) => {
        const data = res.result.data[0];
        if (!data) {
          showTip('原课程不存在或已被删除');
          return;
        }
        nextTick(() => formRef.value && formRef.value.setFormData(data, { copy: true }));
      })
      .catch((err) => {
        console.error('[sport-course/add] loadCopySource failed', err);
        uni.showModal({ content: '课程数据加载失败，请重试', showCancel: false });
      })
      .finally(() => uni.hideLoading());
  };

  const submit = async () => {
    if (submitting.value || !formRef.value) return;
    const payload = await formRef.value.getPayload();
    if (!payload) return;

    submitting.value = true;
    uni.showLoading({ title: '提交中...', mask: true });
    try {
      await db.collection(dbCollectionName).add(payload);
      formRef.value.clearDraft();
      uni.showToast({ title: '新增成功' });
      notifyRefresh();
      setTimeout(goBack, 500);
    } catch (err) {
      console.error('[sport-course/add] submit failed', err);
      uni.showModal({ content: '发布失败，请稍后重试', showCancel: false });
    } finally {
      uni.hideLoading();
      submitting.value = false;
    }
  };

  let unbindKeys = null;
  const bindKeys = () =>
    bindAdminKeys({
      onSave: () => submit(),
      onEscape: () => goBack(),
    });

  onLoad((e) => {
    if (e && e.copyId) loadCopySource(e.copyId);
  });

  onShow(() => {
    unbindKeys = bindKeys();
  });

  onHide(() => {
    if (unbindKeys) {
      unbindKeys();
      unbindKeys = null;
    }
  });

  onUnload(() => {
    if (unbindKeys) {
      unbindKeys();
      unbindKeys = null;
    }
  });
</script>

<style scoped>
  .uni-button-group {
    padding: 8px 0 24px;
  }
</style>
