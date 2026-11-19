<template>
  <view class="uni-container">
    <course-form ref="formRef" mode="edit" :show-stats="true" draft-key="sport-course:draft:edit" />
    <view class="uni-button-group">
      <button type="primary" class="uni-button" :disabled="submitting" @click="submit">{{ submitting ? '保存中...' : '保存' }}</button>
      <button class="uni-button" :disabled="submitting" @click="goBack">返回</button>
    </view>
  </view>
</template>

<script setup>
  import { getCurrentInstance, nextTick, ref } from 'vue';
  import { onLoad } from '@dcloudio/uni-app';
  import CourseForm from './course-form.vue';
  import { COURSE_DETAIL_FIELDS } from '@/js_sdk/validator/sport-course.js';

  const db = uniCloud.database();
  const dbCollectionName = 'sport-course';
  const { proxy } = getCurrentInstance();

  const formRef = ref(null);
  const formDataId = ref('');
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

  const getDetail = (id) => {
    uni.showLoading({ title: '加载中...', mask: true });
    db.collection(dbCollectionName)
      .doc(id)
      .field(COURSE_DETAIL_FIELDS)
      .get()
      .then((res) => {
        const data = res.result.data[0];
        if (!data) {
          showTip('课程不存在或已被删除');
          return;
        }
        nextTick(() => formRef.value && formRef.value.setFormData(data));
      })
      .catch((err) => uni.showModal({ content: err.message || '请求服务失败', showCancel: false }))
      .finally(() => uni.hideLoading());
  };

  const submit = async () => {
    if (submitting.value || !formRef.value) return;
    if (!formDataId.value) {
      showTip('缺少课程 ID，请从列表重新进入');
      return;
    }
    const payload = await formRef.value.getPayload();
    if (!payload) return;

    submitting.value = true;
    uni.showLoading({ title: '保存中...', mask: true });
    try {
      await db.collection(dbCollectionName).doc(formDataId.value).update(payload);
      uni.showToast({ title: '修改成功' });
      notifyRefresh();
      setTimeout(goBack, 500);
    } catch (err) {
      uni.showModal({ content: err.message || '请求服务失败', showCancel: false });
    } finally {
      uni.hideLoading();
      submitting.value = false;
    }
  };

  onLoad((e) => {
    if (e && e.id) {
      formDataId.value = e.id;
      getDetail(e.id);
    } else {
      showTip('缺少课程 ID，请从列表重新进入');
    }
  });
</script>

<style scoped>
  .uni-button-group {
    padding: 8px 0 24px;
  }
</style>
