<template>
  <view class="course-form-wrap">
    <view v-if="draftHint" class="draft-hint">
      <text class="draft-hint-text">检测到上次未提交的新增草稿</text>
      <button class="uni-button" size="mini" type="primary" @click="restoreDraft">恢复</button>
      <button class="uni-button" size="mini" @click="ignoreDraft">忽略</button>
    </view>

    <uni-forms ref="formRef" :model="formData" :rules="rules" labelWidth="100" label-align="right" validateTrigger="submit" err-show-type="undertext">
      <uni-card title="基础信息" class="form-card">
        <uni-forms-item name="title" label="课程名称" required>
          <uni-easyinput v-model="formData.title" placeholder="请输入课程名称，不超过 30 个字" :maxlength="30" trim="both" clearable />
          <text class="form-tip">展示在课程列表与移动端详情页</text>
        </uni-forms-item>
        <uni-forms-item name="category" label="课程分类">
          <uni-data-select
            v-model="formData.category"
            :localdata="categoryOptions"
            :clear="true"
            placeholder="请选择课程分类"
          />
          <text class="form-tip">分类列表在「课程分类」菜单中维护，数据库改动后自动生效</text>
        </uni-forms-item>
        <uni-forms-item name="difficulty" label="课程难度">
          <uni-data-checkbox v-model="formData.difficulty" :localdata="difficultyOptions" />
          <text class="form-tip">按会员运动基础选择，移动端可据此筛选课程</text>
        </uni-forms-item>
        <uni-forms-item name="status" label="发布状态">
          <uni-data-checkbox v-model="formData.status" :localdata="statusOptions" />
          <text class="form-tip">历史数据未设置状态时按「已上架」处理</text>
        </uni-forms-item>
        <uni-forms-item name="description" label="课程简介">
          <uni-easyinput v-model="formData.description" type="textarea" :autoHeight="true" :maxlength="200" trim="both" placeholder="用一句话说明课程内容、训练目标与适合人群" />
          <text class="form-tip">{{ descriptionLength }}/200，不填写时移动端仅展示课程名称</text>
        </uni-forms-item>
        <uni-forms-item name="cover_images" label="课程封面图" required>
          <uni-file-picker
            v-model="formData.cover_images"
            file-mediatype="image"
            mode="grid"
            return-type="array"
            :limit="3"
            :image-styles="coverStyles"
            @select="onSelectFiles"
            @fail="onUploadFail"
          >
            <view class="upload-trigger">
              <text class="upload-plus">＋</text>
              <text class="upload-text">上传图片</text>
            </view>
          </uni-file-picker>
          <text class="form-tip">点击「+」上传，建议 750×420px 的 jpg/png，单张不超过 5MB，最多 3 张，第 1 张作为列表封面</text>
        </uni-forms-item>
      </uni-card>

      <uni-card title="课程参数" class="form-card">
        <uni-forms-item name="duration" label="课程时长" required>
          <uni-easyinput v-model="formData.duration" type="number" :clearable="false" placeholder="例如 45" />
          <text class="form-tip">单位：分钟，可填 1–600</text>
        </uni-forms-item>
        <uni-forms-item name="calories" label="预计消耗" required>
          <uni-easyinput v-model="formData.calories" type="number" :clearable="false" placeholder="例如 300" />
          <text class="form-tip">单位：千卡，可填 0–5000，仅作参考值展示</text>
        </uni-forms-item>
        <uni-forms-item name="capacity" label="名额上限">
          <uni-easyinput v-model="formData.capacity" type="number" :clearable="false" placeholder="0 表示不限制" />
          <text class="form-tip">0 表示不限制名额，实际报名人数由业务端写入</text>
        </uni-forms-item>
      </uni-card>

      <uni-card title="排课信息" class="form-card">
        <uni-forms-item name="class_time" label="上课时间">
          <uni-easyinput v-model="formData.class_time" placeholder="如：周一、周三 19:00" trim="both" clearable />
        </uni-forms-item>
        <uni-forms-item name="location" label="上课地点">
          <uni-easyinput v-model="formData.location" placeholder="如：A 馆 2 号操房" trim="both" clearable />
        </uni-forms-item>
        <uni-forms-item name="teacher" label="授课老师">
          <uni-easyinput v-model="formData.teacher" placeholder="请输入老师姓名" trim="both" clearable />
        </uni-forms-item>
        <uni-forms-item name="teacher_avatar" label="教练头像">
          <uni-file-picker
            v-model="formData.teacher_avatar"
            file-mediatype="image"
            mode="grid"
            return-type="array"
            :limit="1"
            :image-styles="avatarStyles"
            @select="onSelectFiles"
            @fail="onUploadFail"
          >
            <view class="upload-trigger">
              <text class="upload-plus">＋</text>
              <text class="upload-text">上传图片</text>
            </view>
          </uni-file-picker>
          <text class="form-tip">最多 1 张正方形图片，用于移动端教练介绍</text>
        </uni-forms-item>
        <uni-forms-item name="teacher_intro" label="教练简介">
          <uni-easyinput v-model="formData.teacher_intro" type="textarea" :autoHeight="true" :maxlength="200" trim="both" placeholder="资质、授课风格等" />
        </uni-forms-item>
      </uni-card>

      <view class="form-card section-card">
        <view class="section-header" @click="showMedia = !showMedia">
          <text class="section-title">图文与视频（选填）</text>
          <text class="section-toggle">{{ showMedia ? '收起' : '展开添加' }}</text>
        </view>
        <view v-if="showMedia" class="section-body">
          <uni-forms-item name="detail_images" label="详情长图">
            <uni-file-picker
              v-model="formData.detail_images"
              file-mediatype="image"
              mode="grid"
              return-type="array"
              :limit="9"
              :image-styles="detailStyles"
              @select="onSelectFiles"
              @fail="onUploadFail"
            >
              <view class="upload-trigger">
                <text class="upload-plus">＋</text>
                <text class="upload-text">上传图片</text>
              </view>
            </uni-file-picker>
            <text class="form-tip">建议宽度 750px 的竖版长图，最多 9 张；不上传时移动端只展示课程简介</text>
          </uni-forms-item>
          <uni-forms-item name="video_url" label="演示视频">
            <uni-easyinput v-model="formData.video_url" placeholder="https:// 开头的视频外链" trim="both" clearable />
          </uni-forms-item>
        </view>
      </view>

      <view class="form-card section-card">
        <view class="section-header" @click="showExtra = !showExtra">
          <text class="section-title">运营与展示（选填）</text>
          <text class="section-toggle">{{ showExtra ? '收起' : '展开添加' }}</text>
        </view>
        <view v-if="showExtra" class="section-body">
          <uni-forms-item name="price" label="课程价格">
            <uni-easyinput v-model="formData.price" type="number" :clearable="false" placeholder="0 表示免费" />
            <text class="form-tip">单位：元，仅支持整数</text>
          </uni-forms-item>
          <uni-forms-item name="member_level" label="可见等级">
            <uni-data-checkbox v-model="formData.member_level" :localdata="memberLevelOptions" />
          </uni-forms-item>
          <uni-forms-item name="sort" label="排序权重">
            <uni-easyinput v-model="formData.sort" type="number" :clearable="false" placeholder="数字越小越靠前" />
          </uni-forms-item>
          <uni-forms-item name="tags" label="课程标签">
            <uni-easyinput v-model="formData.tags" placeholder="多个标签用逗号分隔，如：核心训练, 无器械" trim="both" clearable />
          </uni-forms-item>
          <uni-forms-item name="target_audience" label="适合人群">
            <uni-easyinput v-model="formData.target_audience" placeholder="如：零基础、久坐人群" :maxlength="100" trim="both" clearable />
          </uni-forms-item>
          <uni-forms-item name="equipment" label="所需器械">
            <uni-easyinput v-model="formData.equipment" placeholder="如：瑜伽垫、弹力带" :maxlength="100" trim="both" clearable />
          </uni-forms-item>
          <uni-forms-item name="contraindications" label="运动禁忌">
            <uni-easyinput v-model="formData.contraindications" type="textarea" :autoHeight="true" :maxlength="200" trim="both" placeholder="如：高血压、膝关节损伤者慎选" />
          </uni-forms-item>
        </view>
      </view>

      <uni-card title="训练动作" class="form-card">
        <view v-for="(lesson, index) in formData.lessons" :key="index" class="lesson-row">
          <view class="lesson-fields">
            <uni-forms-item :name="'lessons.' + index + '.name'" label="动作名称">
              <uni-easyinput v-model="lesson.name" placeholder="如：开合跳" :maxlength="30" trim="both" clearable />
            </uni-forms-item>
            <uni-forms-item :name="'lessons.' + index + '.duration'" label="时长(秒)">
              <uni-easyinput v-model="lesson.duration" type="number" placeholder="如：60" />
            </uni-forms-item>
            <uni-forms-item :name="'lessons.' + index + '.image'" label="动作图片">
              <uni-file-picker
                v-model="lesson.image"
                file-mediatype="image"
                mode="grid"
                return-type="array"
                :limit="1"
                :image-styles="avatarStyles"
                @select="onSelectFiles"
                @fail="onUploadFail"
              >
                <view class="upload-trigger">
                  <text class="upload-plus">＋</text>
                  <text class="upload-text">上传图片</text>
                </view>
              </uni-file-picker>
            </uni-forms-item>
            <uni-forms-item :name="'lessons.' + index + '.video'" label="演示视频">
              <view class="video-picker-block">
                <uni-file-picker
                  v-model="lesson.video"
                  file-mediatype="video"
                  mode="grid"
                  return-type="array"
                  :limit="1"
                  @select="onSelectVideo"
                  @fail="onUploadVideoFail"
                >
                  <view class="upload-trigger">
                    <text class="upload-plus">＋</text>
                    <text class="upload-text">上传视频</text>
                  </view>
                </uni-file-picker>
                <!-- uni-file-picker 的 video 类型只显示文件名、不能预览，这里自己渲染播放器 -->
                <view v-if="videoPreviewUrl(lesson)" class="video-preview">
                  <video class="video-preview-player" :src="videoPreviewUrl(lesson)" controls />
                  <text class="video-preview-name">{{ videoName(lesson) }}</text>
                </view>
                <text class="form-tip">选填，mp4 格式建议不超过 50MB；上传完成后可直接在此预览，小程序课程详情页可播放</text>
              </view>
            </uni-forms-item>
          </view>
          <button class="uni-button lesson-del" size="mini" type="warn" @click="removeLesson(index)">删除</button>
        </view>
        <button class="uni-button" size="mini" type="primary" plain @click="addLesson">＋ 添加动作</button>
        <text class="form-tip">按顺序展示在小程序课程详情页的「训练动作」里；图片选填</text>
      </uni-card>

      <uni-card v-if="showStats" title="数据概览（只读）" class="form-card">
        <view class="stat-row">
          <text class="stat-item">已报名：{{ formData.enrolled || 0 }}</text>
          <text class="stat-item">浏览：{{ formData.view_count || 0 }}</text>
          <text class="stat-item">收藏：{{ formData.favorite_count || 0 }}</text>
        </view>
        <view v-if="formData.created_at" class="form-tip">
          创建时间：<uni-dateformat :date="formData.created_at" :threshold="[0, 0]" />
        </view>
      </uni-card>
    </uni-forms>
  </view>
</template>

<script setup>
  import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
  import { validator } from '@/js_sdk/validator/sport-course.js';

  const props = defineProps({
    draftKey: { type: String, default: 'sport-course:draft:add' },
    mode: { type: String, default: 'add' },
    showStats: { type: Boolean, default: false },
  });

  const formRef = ref(null);
  const showMedia = ref(false);
  const showExtra = ref(false);
  const draftHint = ref(null);

  const categoryOptions = ref([]);

  const loadCategories = async () => {
    try {
      const res = await uniCloud
        .database()
        .collection('sport-category')
        .orderBy('sort asc, created_at asc')
        .limit(100)
        .get();
      categoryOptions.value = (res.result.data || []).map((item) => ({ value: item.name, text: item.name }));
    } catch (e) {
      // 分类表还没建好时退回空列表，不阻塞课程编辑
      categoryOptions.value = [];
    }
  };
  const difficultyOptions = [
    { value: '入门', text: '入门' },
    { value: '初级', text: '初级' },
    { value: '中级', text: '中级' },
    { value: '高级', text: '高级' },
  ];
  const statusOptions = [
    { value: '草稿', text: '草稿' },
    { value: '已上架', text: '已上架' },
    { value: '已下架', text: '已下架' },
  ];
  const memberLevelOptions = [
    { value: '全部用户', text: '全部用户' },
    { value: '普通会员', text: '普通会员' },
    { value: 'VIP会员', text: 'VIP会员' },
  ];
  const coverStyles = { width: '120px', height: '90px' };
  const detailStyles = { width: '100px', height: '100px' };
  const avatarStyles = { width: '90px', height: '90px' };

  // tags 在表单中是逗号分隔的字符串（提交时才转数组），因此按字符串规则校验
  const formFields = [
    'title', 'description', 'cover_images', 'detail_images', 'duration', 'calories',
    'difficulty', 'class_time', 'location', 'teacher', 'category', 'status', 'sort',
    'capacity', 'target_audience', 'contraindications', 'equipment', 'teacher_avatar',
    'teacher_intro', 'video_url', 'price', 'member_level', 'tags',
  ];
  const rules = Object.fromEntries(Object.entries(validator).filter(([key]) => formFields.includes(key)));

  const createFormData = () => ({
    title: '',
    description: '',
    cover_images: [],
    detail_images: [],
    difficulty: '',
    status: '已上架',
    duration: null,
    calories: null,
    class_time: '',
    location: '',
    teacher: '',
    category: '',
    capacity: 0,
    target_audience: '',
    contraindications: '',
    equipment: '',
    tags: '',
    teacher_avatar: [],
    teacher_intro: '',
    video_url: '',
    price: 0,
    member_level: '全部用户',
    sort: 0,
    enrolled: 0,
    view_count: 0,
    favorite_count: 0,
    lessons: [],
    created_at: null,
  });

  const formData = ref(createFormData());
  const descriptionLength = computed(() => (formData.value.description || '').length);

  const showTip = (title) => uni.showToast({ title, icon: 'none' });
  // 兼容历史数据：图片数组里可能存的是 url 字符串
  const isUploading = (file) => {
    if (!file) return false;
    if (typeof file === 'string') return false;
    return !file.fileID && !/^https?:\/\//.test(file.url || '');
  };
  const normalizeFiles = (files = []) => (files || []).map((file) => {
    if (typeof file === 'string') return { url: file };
    const { status, uuid, cloudPath, ...rest } = file;
    return rest;
  });

  // ---------- 图片链路 ----------
  const onSelectFiles = (e) => {
    const oversize = (e.tempFiles || []).filter((file) => (file.size || 0) > 5 * 1024 * 1024);
    if (oversize.length) showTip('单张图片建议不超过 5MB');
  };
  // ---------- 视频链路（训练动作演示视频） ----------
  const onSelectVideo = (e) => {
    const oversize = (e.tempFiles || []).filter((file) => (file.size || 0) > 50 * 1024 * 1024);
    if (oversize.length) showTip('单个视频建议不超过 50MB');
  };
  const onUploadFail = () => {
    uni.showModal({ content: '图片上传失败，请检查网络或压缩后重试', showCancel: false });
  };
  const onUploadVideoFail = () => {
    uni.showModal({ content: '视频上传失败，请检查网络或换较小文件重试', showCancel: false });
  };

  // ---------- 草稿 ----------
  let suppressDraft = false;
  let draftTimer = null;

  const buildDraftData = () => {
    const data = JSON.parse(JSON.stringify(formData.value));
    ['cover_images', 'detail_images', 'teacher_avatar'].forEach((key) => {
      data[key] = (data[key] || []).filter((file) => !isUploading(file));
    });
    if (Array.isArray(data.lessons)) {
      data.lessons = data.lessons.map((lesson) => ({
        ...lesson,
        image: normalizeLessonMedia(lesson.image).filter((file) => !isUploading(file)),
        video: normalizeLessonMedia(lesson.video).filter((file) => !isUploading(file)),
      }));
    }
    return data;
  };

  const saveDraft = () => {
    if (props.mode !== 'add' || suppressDraft) return;
    try {
      uni.setStorageSync(props.draftKey, buildDraftData());
    } catch (e) {}
  };

  watch(
    formData,
    () => {
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, 800);
    },
    { deep: true }
  );

  const restoreDraft = () => {
    if (!draftHint.value) return;
    suppressDraft = true;
    formData.value = { ...createFormData(), ...draftHint.value };
    draftHint.value = null;
    nextTick(() => {
      suppressDraft = false;
    });
  };

  const ignoreDraft = () => {
    try {
      uni.removeStorageSync(props.draftKey);
    } catch (e) {}
    draftHint.value = null;
  };

  onMounted(() => {
    loadCategories();
    if (props.mode !== 'add') return;
    try {
      const cached = uni.getStorageSync(props.draftKey);
      if (cached && typeof cached === 'object' && Object.keys(cached).length) {
        draftHint.value = cached;
      }
    } catch (e) {}
  });

  onUnmounted(() => clearTimeout(draftTimer));

  // ---------- 对外接口 ----------
  const setFormData = (data = {}, options = {}) => {
    suppressDraft = true;
    const merged = { ...createFormData(), ...data };
    if (options.copy) {
      draftHint.value = null;
      merged.title = `${merged.title || ''}（副本）`;
      merged.created_at = null;
      merged.enrolled = 0;
      merged.view_count = 0;
      merged.favorite_count = 0;
      delete merged._id;
    }
    const lessons = (Array.isArray(merged.lessons) ? merged.lessons : []).map((lesson) => ({
      name: lesson.name || '',
      duration: lesson.duration ?? null,
      image: normalizeLessonMedia(lesson.image),
      video: normalizeLessonMedia(lesson.video),
    }));
    formData.value = {
      ...merged,
      lessons,
      tags: Array.isArray(merged.tags) ? merged.tags.join('、') : merged.tags || '',
      status: merged.status || '已上架',
      member_level: merged.member_level || '全部用户',
    };
    showMedia.value = !!(merged.detail_images && merged.detail_images.length) || !!merged.video_url;
    showExtra.value = !!(merged.price || merged.sort || merged.tags || merged.target_audience || merged.equipment || merged.contraindications);
    nextTick(() => {
      suppressDraft = false;
    });
  };

  const clearDraft = () => {
    clearTimeout(draftTimer);
    ignoreDraft();
  };

  // 训练动作的图片/视频在库里统一存 {url, fileID} 对象；兼容旧的 url 字符串
  const normalizeLessonMedia = (media) => {
    if (!media) return [];
    if (typeof media === 'string') return [{ url: media }];
    return Array.isArray(media) ? media : [media];
  };

  // ---------- 训练动作视频预览 ----------
  // uni-file-picker 的 video 类型只渲染文件名、点了没反应，
  // PDF 要求「上传后能预览」，所以自己用 <video> 播。
  // cloud:// fileID 必须换成临时 https 地址，浏览器才播得了。
  const videoUrlMap = ref({});

  const firstMedia = (media) => normalizeLessonMedia(media)[0] || null;

  const resolveVideoUrls = async () => {
    const fileIds = [];
    for (const lesson of formData.value.lessons || []) {
      const v = firstMedia(lesson.video);
      const id = v && v.fileID;
      if (typeof id === 'string' && id.startsWith('cloud://') && !videoUrlMap.value[id]) {
        fileIds.push(id);
      }
    }
    if (!fileIds.length) return;
    try {
      const res = await uniCloud.getTempFileURL({ fileList: [...new Set(fileIds)] });
      const next = { ...videoUrlMap.value };
      for (const file of res.fileList || []) {
        if (file && file.fileID && file.tempFileURL) next[file.fileID] = file.tempFileURL;
      }
      videoUrlMap.value = next;
    } catch (e) {
      // 拿不到临时地址时退回用原 url，至少不会白屏
    }
  };

  // 上传完成 / 回填 / 复制课程后都会改 lessons，统一在这里补地址
  watch(
    () => (formData.value.lessons || []).map((l) => firstMedia(l.video)?.fileID || '').join('|'),
    () => {
      resolveVideoUrls();
    },
  );

  const videoPreviewUrl = (lesson) => {
    const v = firstMedia(lesson && lesson.video);
    if (!v) return '';
    if (v.fileID && videoUrlMap.value[v.fileID]) return videoUrlMap.value[v.fileID];
    const raw = v.url || v.path || '';
    // cloud:// 还没换到临时地址时不播；本地 blob/temp 和 http 可以直接播
    return /^cloud:\/\//.test(raw) ? '' : raw;
  };

  const videoName = (lesson) => {
    const v = firstMedia(lesson && lesson.video);
    return (v && (v.name || v.url || '')) || '';
  };

  const addLesson = () => {
    formData.value.lessons.push({ name: '', duration: null, image: [], video: [] });
  };

  const removeLesson = (index) => {
    formData.value.lessons.splice(index, 1);
  };

  const buildLessons = (errors) => {
    const out = [];
    (formData.value.lessons || []).forEach((lesson, index) => {
      const name = (lesson.name || '').trim();
      const hasDuration = lesson.duration !== null && lesson.duration !== '' && lesson.duration !== undefined;
      const images = normalizeLessonMedia(lesson.image);
      const videos = normalizeLessonMedia(lesson.video);
      if (!name) {
        if (hasDuration || images.length > 0 || videos.length > 0) {
          errors.push(`第 ${index + 1} 个动作请填写动作名称`);
        }
        return;
      }
      const duration = Number(lesson.duration);
      if (!Number.isInteger(duration) || duration < 1) {
        errors.push(`第 ${index + 1} 个动作「${name}」的时长需为不小于 1 的整数（秒）`);
        return;
      }
      if (images.some(isUploading)) {
        errors.push(`第 ${index + 1} 个动作「${name}」的图片仍在上传`);
        return;
      }
      if (videos.some(isUploading)) {
        errors.push(`第 ${index + 1} 个动作「${name}」的视频仍在上传`);
        return;
      }
      const item = { name, duration };
      const normalized = normalizeFiles(images)[0];
      if (normalized) item.image = normalized;
      const normalizedVideo = normalizeFiles(videos)[0];
      if (normalizedVideo) item.video = normalizedVideo;
      out.push(item);
    });
    return out;
  };

  const toNonNegativeInt = (value, label, errors) => {
    if (value === null || value === '' || value === undefined) return 0;
    const num = Number(value);
    if (!Number.isInteger(num) || num < 0) {
      errors.push(`${label}需为不小于 0 的整数`);
      return 0;
    }
    return num;
  };

  const buildPayload = () => {
    const form = formData.value;
    const errors = [];
    if (!form.cover_images || !form.cover_images.length) {
      showTip('请至少上传 1 张课程封面图');
      return null;
    }
    const allFiles = [...(form.cover_images || []), ...(form.detail_images || []), ...(form.teacher_avatar || [])];
    if (allFiles.some(isUploading)) {
      showTip('图片仍在上传，请稍候再提交');
      return null;
    }
    const duration = Number(form.duration);
    const calories = Number(form.calories);
    if (form.duration === null || form.duration === '' || !Number.isInteger(duration) || duration < 1 || duration > 600) {
      showTip('课程时长请输入 1–600 之间的整数');
      return null;
    }
    if (form.calories === null || form.calories === '' || !Number.isInteger(calories) || calories < 0 || calories > 5000) {
      showTip('预计消耗请输入 0–5000 之间的整数');
      return null;
    }
    const videoUrl = (form.video_url || '').trim();
    if (videoUrl && !/^https?:\/\//.test(videoUrl)) errors.push('演示视频需填写 http(s) 开头的链接');
    const tags = (form.tags || '')
      .split(/[,，、]/)
      .map((tag) => tag.trim())
      .filter(Boolean);
    if (tags.length > 10) errors.push('课程标签最多 10 个');
    const capacity = toNonNegativeInt(form.capacity, '名额上限', errors);
    const price = toNonNegativeInt(form.price, '课程价格', errors);
    const sort = toNonNegativeInt(form.sort, '排序权重', errors);
    const lessons = buildLessons(errors);
    if (errors.length) {
      showTip(errors[0]);
      return null;
    }
    return {
      title: (form.title || '').trim(),
      description: (form.description || '').trim(),
      cover_images: normalizeFiles(form.cover_images),
      detail_images: normalizeFiles(form.detail_images),
      difficulty: form.difficulty || '',
      status: form.status || '已上架',
      duration,
      calories,
      class_time: (form.class_time || '').trim(),
      location: (form.location || '').trim(),
      teacher: (form.teacher || '').trim(),
      category: form.category || '',
      capacity,
      target_audience: (form.target_audience || '').trim(),
      contraindications: (form.contraindications || '').trim(),
      equipment: (form.equipment || '').trim(),
      tags,
      teacher_avatar: normalizeFiles(form.teacher_avatar),
      teacher_intro: (form.teacher_intro || '').trim(),
      video_url: videoUrl,
      price,
      member_level: form.member_level || '全部用户',
      sort,
      lessons,
      // enrolled / view_count / favorite_count / created_at 为只读字段，不在此提交
    };
  };

  const getPayload = async () => {
    try {
      await formRef.value.validate();
    } catch (e) {
      showTip('请检查必填项与输入内容');
      return null;
    }
    return buildPayload();
  };

  defineExpose({ setFormData, getPayload, clearDraft });
</script>

<style scoped>
  .course-form-wrap {
    max-width: 860px;
  }

  .draft-hint {
    display: flex;
    align-items: center;
    padding: 10px 14px;
    margin-bottom: 12px;
    border: 1px solid #f0d9a8;
    border-radius: 6px;
    background-color: #fff9e8;
  }

  .draft-hint-text {
    flex: 1;
    font-size: 13px;
    color: #8a6d3b;
  }

  .form-card {
    margin-bottom: 12px;
  }

  .form-tip {
    display: block;
    margin-top: 6px;
    font-size: 12px;
    line-height: 1.6;
    color: #8a8f99;
  }

  .section-card {
    border: 1px solid #ebeef5;
    border-radius: 6px;
    background-color: #fff;
  }

  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    cursor: pointer;
  }

  .section-title {
    font-size: 15px;
    font-weight: 500;
  }

  .section-toggle {
    font-size: 13px;
    color: #2979ff;
  }

  .section-body {
    padding: 4px 18px 16px;
  }

  .upload-trigger {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
  }

  .upload-plus {
    font-size: 26px;
    line-height: 1;
    color: #c0c4cc;
  }

  .upload-text {
    margin-top: 4px;
    font-size: 12px;
    color: #8a8f99;
  }

  .lesson-row {
    display: flex;
    align-items: flex-start;
    padding: 10px 0;
    border-bottom: 1px dashed #ebeef5;
  }

  .lesson-fields {
    flex: 1;
    min-width: 0;
  }

  .video-picker-block {
    width: 100%;
  }

  /* 自己渲染的视频预览：uni-file-picker 的 video 分支不带预览能力 */
  .video-preview {
    margin-top: 8px;
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }
  .video-preview-player {
    width: 240px;
    height: 135px;
    border-radius: 6px;
    background: #000;
    flex-shrink: 0;
  }
  .video-preview-name {
    font-size: 12px;
    color: #8a8f99;
    word-break: break-all;
  }

  .lesson-del {
    margin-left: 8px;
  }

  .stat-row {
    display: flex;
    flex-wrap: wrap;
    padding-bottom: 8px;
  }

  .stat-item {
    margin-right: 24px;
    font-size: 13px;
    color: #5a5f69;
  }
</style>
