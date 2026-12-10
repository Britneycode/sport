# 交接状态

更新于 2026-12-08。事项完成后删除对应条目。

## 本轮完成（2026-12-10，期中测试：个人中心 + 训练计划 + 目标成就）

- 个人中心新增身高/体重/BMI 展示与录入（`sport-body-metrics.height`，README/面板都可改）；
  历史里没填身高的记录用「最近一条有身高的记录」兜底算 BMI。
- 新增独立页 `pages/training-plan/training-plan`：多计划新增 / 编辑 / 删除 / 暂停，
  四类目标（每周次数、每周时长、每周消耗、连续打卡天数）。
- 新增云对象方法 `getTrainingPlans` / `createTrainingPlan` / `updateTrainingPlan` / `deleteTrainingPlan`，
  成就判定在完成训练、打卡、以及三个统计读接口里触发。
- 新增表 `sport-training-plans`（两端 schema 一致），`sport-body-metrics` 加 `height`。
- 首页 hero 卡 / 训练记录页计划入口 / 结训弹窗成就条 均已接线。

### 待部署（HBuilderX 手动）

- [ ] 上传 DB Schema：`sport-training-plans`（新集合）与 `sport-body-metrics`（新增 height），两端文件一致，任一端上传
- [ ] 上传部署云对象：`sport-user`（否则小程序调 `getTrainingPlans` 会报 Method not found）
- [ ] 真机验证：个人中心填身高体重 → 看 BMI；新增/编辑/删除计划；完成训练或打卡触发成就；首页与记录页入口可跳转

## 本轮完成（2026-12-08，阶段三 AI 教练接线）

- 新增云对象 `sport-ai`（每周训练计划编排 + 训后复盘点评）与 `sport-ai-plans` 表，两端 schema 一致。
- 首页已挂 `<AiPlanCard />`（hero 卡下方），课程详情页结束训练后异步拉 AI 复盘条。
- 部署步骤与.env 配置见 `docs/phase3-ai-coach-guide.md`；**注意 `sport-ai/package.json` 的 `uni-id-common`
  是 `file:` 本地依赖**（与前两个云对象的空 dependencies 不同），HBuilderX 上传部署时会装本地模块。

### 待部署（HBuilderX 手动）

- [ ] 上传 DB Schema：`sport-ai-plans`（两端文件一致，任一端上传）
- [ ] 上传部署云对象：`sport-ai`（先在 uniCloud Web 控制台配 `AI_API_KEY`，未配则走确定性兜底）
- [ ] 真机验证：首页出现 AI 计划卡 → 点「一键生成」出 7 天课表 → 结束训练后出现 AI 复盘条

## 本轮完成（2026-12-03，对照 PDF 15「运动记录小程序端页面」）

| PDF 15 要求 | 状态 |
|---|---|
| 消耗卡路里按动作累加（动作时长/课程时长×课程消耗） | **本轮新增** `logLesson` + `lessonCaloriesOf` |
| 结束训练写入：用户ID/昵称、训练日期、课程名、时长、消耗 | 已有（0.15.x 起） |
| 开始/结束时间取真实点击时刻，时长=结束-开始 | 已有（`trainMinutesOf`） |
| 首页统计（今日时长/消耗/连续打卡天数） | 已有（`getHome`） |
| 训练记录页统计（本月次数、与上月同期对比） | 已有（`getRecords`） |
| 个人中心统计（累计时长/消耗/连续天数） | 已有（`getProfile`） |
| 切页面时统计先显示 0 再跳真实值 | **本轮修复** `common/stats-cache.js` |

### 本轮改动要点

- **消耗口径变了**：以前是 `计划消耗 × 实际分钟 / 计划分钟`，挂着不动也能攒。
  现在看完一个动作视频记一条（`lesson_logs`），消耗按动作时长占比折算。
  没配 `lessons` 的课程仍走旧的比例估算，不会因为没视频就记 0。
- **`lesson_logs` 是新增字段**，两端 schema 已同步，需要重新上传 `sport-training-records` 的 DB Schema。
- **`sport-user` 云对象新增 `logLesson` 方法**，需要重新上传部署云对象，否则小程序调它会报
  `Method[logLesson] was not found`（就是 PDF 第 2 节那个报错的同款）。

### 待部署（HBuilderX 手动）

- [ ] 上传 DB Schema：`sport-training-records`（两端文件一致，任一端上传）
- [ ] 上传部署云对象：`sport-user`（含 `logLesson`）
- [ ] 真机验证：开始训练 → 看完动作视频 → 底部出现累计消耗 → 结束训练后记录里的千卡等于各动作之和

## 本轮完成（2026-11-26，对照 12/13/14 三份示例 PDF）

按 PDF 要求补齐的功能，全部通过 `node scripts/check-all.mjs`（7 项）：

| PDF | 要求 | 状态 |
|---|---|---|
| 12 | 课程分类走数据库（不再写死） | 已有 |
| 12 | 分类菜单为一级菜单 | 已有（本轮又从「课程管理」下提上来） |
| 12 | 删除分类后排序自动重排 | **本轮新增** `resequence()` |
| 12 | 新增课程分类改下拉列表 | **本轮新增** `uni-data-select` |
| 13 | 训练动作加 video 字段 | 已有 |
| 13 | 上传后能预览 | **本轮增强** 加了 `videoStyles` 缩略图 |
| 14 | 开始训练前视频按钮置灰+提示 | **本轮新增** `trainingActive` 门控 |
| 14 | 训练记录加 train_date / user_nickname | **本轮新增**（两端 schema + 云对象写入） |
| 14 | 训练记录后台管理页 + 一级菜单 | **本轮新增** `pages/sport-records/list.vue` |

### 训练记录页说明

- 汇总卡片：训练天数（按 `train_date` 去重）、总时长、总消耗。
- 列表按 `train_date desc` 排序，可搜索用户昵称/课程名。
- 新增/修改时用户昵称留空会自动从 `uni-id-users` 补，避免后台只看到一串 `_id`。
- `train_date` 存的是**归一化到当天零点**的时间戳（UTC+8），与小程序端 `startOfDay()` 对齐。

### 补充（同日晚些，自查发现的两处真问题）

1. **后台视频原来不能预览**：`uni-file-picker` 的 `file-mediatype="video"` 走的是 `upload-file.vue` 分支
   （只渲染文件名 + 删除按钮），**不读 `image-styles`、也没有预览能力**。我之前加的 `videoStyles` 是死代码。
   现在改成自己在 picker 下面渲染 `<video controls>`，地址经 `getTempFileURL` 把 `cloud://` fileID 换成临时 https。
2. **`check-course-admin.mjs` 的 `has()` 多吃了一个参数**（`(file, ...p)`），导致
   `has(...RECORD_PAGE)` 永远为假 ⇒ 训练记录页那一整块断言**从未执行**，之前的「通过」是假的。
   已修成 `(...p)`，并逐条补了红验证（contains 写法 / 集合名 / 汇总指标三条都能变红）。

3. **训练记录页的搜索改用对象式 where**：本项目 `where` 是 clientDB 表达式，`contains()` 不是合法写法。
   同时 `loadSummary` 加了 `shortcut:` 注释 —— 客户端单次最多 500 条，记录超 500 时汇总会偏低。

### 视频素材

`视频素材_可上传/` 下六个 mp4 已转成小程序最稳的组合（H.264 Baseline + yuv420p + AAC），
全部压到 **20MB 以内**（uniCloud 免费版单文件上限）：

| 文件 | 大小 | 说明 |
|---|---|---|
| 20261120_下犬式.mp4 | 7.2 MB | 原始 |
| 20261120_冥想放松.mp4 | 17.7 MB | 原始 |
| 20261120_战士一式.mp4 | 16.0 MB | 原始 |
| 20261120_坐姿前驱.mp4 | 10.1 MB | 从 38.8MB 压缩 |
| 20261120_猫牛式.mp4 | 10.0 MB | 从 49.6MB 压缩 |
| 20261120_呼吸动作.mp4 | 13.8 MB | 从 70.5MB 压缩 |

⚠️ 猫牛式、坐姿前驱原始视频**没有音轨**（压完音频 1kb/s），不是压缩丢的。


## 本轮修复（2026-12-03，三步）

### ① 后台新增训练记录 100% 失败 → 已修
`sport-training-records` 的 schema `required` 含 `course_id`，而后台提交的 payload 没有它，
clientDB 直连写库必然被云端拒。已在 `pages/sport-records/list.vue` 加课程下拉 +
`course_id` 校验与提交；`check-course-admin.mjs` 补了对应断言（删掉 `course_id` 会红）。

### ② 课程发布状态不生效 + 列表排序/上限 → 已修
`sport-course` 云对象 `getList` 原来没有 where 条件，草稿/已下架课程照常展示；
`getDetail` 也能凭 id 直接打开下架课程。现在两处都按
`status nin ['草稿','已下架']` 过滤（用 nin 而非 eq，历史数据无 status 时按已上架处理）。
排序改为 `sort asc, created_at desc`，上限 100 → 200。

### ③ 私有集合读权限收口 → 已修
`READ` 原本一律 `true`，等于任何客户端都能 get() 拉全站用户的体重体脂/训练记录/消息。
现在只有 `sport-course` / `sport-category` 公开，其余 6 张表为
`'admin' in auth.role || doc.user_id == auth.uid`。
admin 分支必不可少 —— 后台就是 clientDB 直连读这些表，少了它后台列表会空。

### 顺带修掉的两个脚本 bug（本次踩出来的）
- **`sync-schema-permission.mjs` 会冲掉未提交字段**：`restoreAdminCourse()` 在
  「字段集已完整」分支 `return original`（git HEAD 原文），主流程拿它写文件
  ⇒ 手工加的 `lessons.video` 被静默覆盖。改为返回当前工作树 `raw`。
  新增 `check-schema-sync-safety.mjs` 守着（在临时 git 仓库里验证，不碰真实文件）。
- **同一脚本每次跑都给 permission 块多叠一层 tab**：重建块时按 `hit[1]` 重新对齐
  而内容又自带一层。改成「就地替换四个值」，现在连跑多次 md5 不变（幂等）。

### 待部署（我读不到云端，按主人实际操作）
1. 上传 `sport-course` / `sport-training-records` / 其余 sport-* 的 schema（只从一端传）
2. 重新部署 `sport-course` 云对象（getList/getDetail 改了过滤与排序）


## 待完成：云端部署（2026-11-26）

菜单侧已就绪（主人 2026-11-26 确认：已新增「训练记录」一级菜单、已删除中文标识的残留菜单行）。
以下三项我无法读取云端，状态以主人实际操作为准：

1. 上传 `sport-course` / `sport-training-records` 两个 schema（只从一端传）
2. 重新部署 `sport-user` 云对象（`startTraining` 改了）
3. 后台给课程动作传 mp4，验证预览与小程序播放

## 历史：训练动作视频上线三步（2026-11-26）

代码已改完并通过 `node scripts/check-all.mjs`（新增 `check-lesson-video.mjs` 守着三处链路）。**要真能播，云端还有三件事**：

1. **上传两端 schema**：`sport-course.schema.json` 的 `lessons.items.properties` 新增了 `video` 字段。
   两端已同步改好，但**只从一端上传**（共用同一空间，见上方警告）。
2. **重新上传部署云对象 `sport-course`**：白名单是 `lessons: true` 整数组透传，源码没变，
   但如果云端跑的是旧版本仍建议重传一次确认。
3. **后台进「课程管理 → 课程列表 → 编辑」给某个动作传一段 mp4**，然后到小程序课程详情页点该动作行验证真能播放。

### 实现要点

- 后台表单：每个训练动作多一个「演示视频」`uni-file-picker`（`file-mediatype="video"`，限 1 个，>50MB 提示）。
- 存储形状：`lessons[].video = { url, fileID }`，与 `image` 一致；兼容旧的裸字符串。
- 小程序：动作行可点击 → 弹层 `<video>` 播放；有视频的动作用蓝色播放图标，无视频仍是灰色。
- **cloud:// 必须换临时链接**：`lessonVideoUrl()` 走 `getTempFileURL`，和图片共用 `lessonUrlMap`。

⚠️ **文件大小**：uniCloud 免费版单文件上限 20MB 左右，50MB 只是前端提示值，真超了会传失败。
⚠️ **格式**：小程序 `<video>` 只保证 mp4(H.264) 稳；webm/mov 不保证，传到后台前先转码。

## 待完成：课程分类菜单调整后的云端同步

⚠️ **「课程分类」已从二级菜单提为一级菜单**（2026-11-26 改了 `opendb-admin-menus.init_data.json`：
`parent_id` 清空、`sort` 150→151、补图标 `admin-icons-manager-tag`）。
⚠️ **云端那份菜单数据还是旧的** —— 要在 HBuilderX 里重新上传 `opendb-admin-menus` 的初始化数据
（或直接后台「菜单管理」里把「课程分类」的父级清空），管理界面才会真变一级。

## 待完成：云端部署与最终提交流程

⚠️ **两端共用同一个 uniCloud 服务空间**（`mp-e1f02a05-b0f2-4f37-b16d-2644531f2e0e`）⇒ 云端每个集合只有一份 schema，
**只在一端上传**即可，且**不要用「下载所有 DB Schema」**（会把云端状态拉回来覆盖本地，见 ADR 0004）。

- [x] `sport-category` 集合与 5 条默认分类已在云端存在（2026-11-23 JQL 查询确认）
- [x] 已通过 HBuilderX CLI 上传 `sport-course.schema.json` 与 `sport-category.schema.json` 到云端空间
- [x] 已通过 JQL 向云端 `opendb-admin-menus` 插入并核验三条课程管理菜单（`course_management`、`course_list`、`course_category`）
- [x] 已通过 HBuilderX CLI 重新上传部署云对象 `sport-course`（含 `lessons` 白名单与 `getDetail`）
- [x] 已登录管理后台验证并截取「课程管理」菜单、课程分类列表/新增弹窗/删除保护提示、课程列表与课程表单（动态分类+训练动作）共 6 张界面截图，并嵌入过程记录 Word 文档
- [ ] （可选）待云函数额度恢复后，在小程序端补充为课程配置 `lessons` 后的动作图展示及 `userinfo` 修改昵称截图
- [ ] 按实际学号信息生成最终提交包并上传浙师云盘：
  - `python scripts/build-report-docx.py --seq <序号> --student-id <学号> --name <姓名>`
  - `python scripts/package-assignment.py --seq <序号> --student-id <学号> --name <姓名>`

## 已确认的前提（2026-11-19）

- **admin 账号的 `role` 里确实有 `admin`**（主人确认）。两条依赖它的链路都通：
  - schema 写权限 `'admin' in auth.role` → 后台能新增/修改/删除
  - 菜单过滤 `components/uni-data-menu/uni-data-menu.vue` 的 `if (!role.includes('admin'))`
    → admin 跳过全部过滤，所有菜单可见（包括 `permission: []` 的课程管理三条）

## 静态检查（2026-11-19 新增，无需部署）

`node scripts/check-all.mjs` 已可用，覆盖 schema 四处同步、分类硬编码、云对象行为、Vue 语法。
改完代码先跑这个再看 HBuilderX 效果。检查脚本自身的边界见 `docs/decisions/0002`。

## 已知坏示范（仅记录位置，不在本次清理）

- `AI运动健身管理后台/pages/uni-stat/channel/channel.vue:310` 有 uni-admin 模板自带的 TODO（排序问题），属于模板文件，不动。
