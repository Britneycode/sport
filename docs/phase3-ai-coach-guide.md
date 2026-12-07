# 阶段三：AI 教练云对象部署与接线指南

## 1. HBuilderX 云端部署（3 步）

1. **上传 DB Schema（只从一端传）**：`sport-ai-plans.schema.json` 已双端完全一致，在 HBuilderX 右键任一端的该文件 →「上传 DB Schema」。
2. **上传部署云对象**：右键 `运动健身/uniCloud-aliyun/cloudfunctions/sport-ai` →「上传部署」。
   > ⚠️ 本云对象的 `package.json` 用 `file:` 引用本地 `uni-id-common`（与 sport-course/sport-user 的空
   > dependencies 不同），首次上传 HBuilderX 会先安装本地依赖，耗时稍长属正常。
3. **配置环境变量（可选）**：在 uniCloud Web 控制台 → 云函数/云对象 → `sport-ai` → 环境变量添加：
   - `AI_API_KEY`：DeepSeek 或阿里云百炼 API Key
   - `AI_BASE_URL`（可选，默认 `https://api.deepseek.com/v1/chat/completions`）
   - `AI_MODEL`（可选，默认 `deepseek-chat`）
   > 未配置 `AI_API_KEY` 或接口超时（12s）时会自动切换确定性兜底算法，不报错、不开天窗。

## 2. 小程序端 2 处极简接线

1. **首页 `运动健身/pages/home/home.vue`**：引入并放置 `<AiPlanCard />`：
   ```js
   import AiPlanCard from '@/components/ai-plan-card.vue'
   ```
2. **课程详情页 `运动健身/pages/course-detail/course-detail.vue`**：在 `finishTraining` 成功打开战报卡后，异步拉取 AI 教练点评：
   ```js
   const aiApi = uniCloud.importObject('sport-ai', { customUI: true })
   aiLoading.value = true
   aiApi.reviewWorkout(record.id)
     .then((res) => { aiComment.value = res?.comment || '' })
     .finally(() => { aiLoading.value = false })
   ```
