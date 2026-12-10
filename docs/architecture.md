# 架构说明

## 两个端

| 端 | 位置 | 形态 | 用户 |
|---|---|---|---|
| 小程序端 | `运动健身/` | uni-app Vue3 `<script setup>`，微信端为主 | 普通用户（uni-id-pages 微信免密登录） |
| 管理后台 | `AI运动健身管理后台/` | uni-admin 3.0.2 模板，H5/桌面 | 管理员（uni-id 账号密码登录） |

两端各自带完整 `uniCloud-aliyun/`（云函数、schema、init_data），为**两套文件、同一逻辑数据库**：改表结构必须同步改两边，且都要在 HBuilderX 里右键「上传 DB Schema」。两端 manifest 的 appid 不同（小程序 `__UNI__0B1DB73`、后台 `__UNI__3C343C6`），若要共享数据需绑定到同一个 uniCloud 服务空间（**待确认**，见 handoff.md）。

## 数据流

### 读课程 / 分类（用户侧）
```
pages/courses → uniCloud.importObject('sport-course').getList()      (白名单字段)
pages/course-detail → 同上（有 id 走 getDetail(id) 精确取单门；无 id 才退回 getList 取第一门）
分类筛选条 → uniCloud.database().collection('sport-category')     (直连，read: true)
```

### 训练 / 收藏 / 打卡（用户侧）
```
uniCloud.importObject('sport-user').<method>
```
云对象方法清单见 `sport-user/index.obj.js`：getHome / getRecords / getProfile / toggleFavorite / getCourseState / saveWeeklyGoal / setCheckin / startTraining / logLesson / finishTraining / saveBodyMetric / getTrainingPlans / createTrainingPlan / updateTrainingPlan / deleteTrainingPlan 等。所有方法先经 `ensureUser` 取当前登录用户。

**训练消耗的口径**（PDF 15）：消耗不按挂机时长估算，而是按看过的动作累加。
一个动作的消耗 = 动作时长 / 课程时长 × 课程消耗（`lessonCaloriesOf`）。
课程详情页视频播完（`@ended`）调 `logLesson(recordId, index)` 记一条，
时长取课程 `lessons[].duration`（不接受客户端传值，否则能被刷）；
同一动作序号只保留一条，回看不多算。`finishTraining` 有动作明细就按明细求和，
没有配动作的课程才退回原来的时长比例估算。

### 训练计划与目标成就（用户侧）

```
个人中心「我的训练计划」/ 首页 hero 卡 / 训练记录页计划入口
  → uni.navigateTo('/pages/training-plan/training-plan')
  → sport-user.getTrainingPlans()           列表 + 进度 + 成就
  → sport-user.createTrainingPlan / updateTrainingPlan / deleteTrainingPlan
```

- 一个用户可有多条计划，按 `goal_type` 分四类：`weekly_count`（每周次数）、`weekly_minutes`（每周时长）、
  `weekly_calories`（每周消耗）、`streak_days`（连续打卡天数）；`status` 只有 `active` / `paused`。
- **成就判定**在 `evaluateAndPersistPlanAchievements`：把当期指标与目标比，达标且本周期没发过
  （`achieved_period_key`）就写 `achieved_at` + 发一条 `sport-messages`（type=goal，period_key 带计划 id 去重）。
  触发点：完成训练、打卡，以及 getHome / getRecords / getProfile / 计划 CRUD。
- **读接口里的判定必须能降级**：首页/记录/个人中心用 `safeEvaluatePlans` 包一层，
  计划表没部署或写失败时返回空 summary，不能让这两个页面整体报错。
- **成就墙按 `achieved_at` 算（曾经达成即保留）**，`summary.periodAchievedCount` 才是「本周期达标数」；
  两套口径不要混用，否则周频类成就会在跨周期后整墙清零。
- `sport-training-goals.weekly_target` 由 `resyncWeeklyGoal` 对齐到「最新的活跃 weekly_count 计划」，
  没有这样的计划时回落到默认值 —— 首页 hero 卡的「本周计划」仍读它，保持向后兼容。

**统计首帧**：首页 / 训练记录 / 个人中心的统计来自云对象，`onShow` 里的请求是异步的，
页面重建时先渲染初始值会闪一排 0。`common/stats-cache.js` 把请求成功的结果按
`scope + uid` 缓存，页面拿它当初始值，请求回来照常覆盖。换号登录互相看不到对方统计，
退出登录时清空。

`sport-course` 云对象只有两个方法，都不需要登录：`getList()`（列表，limit 100，按 created_at 升序）、`getDetail(courseId)`（按 _id 精确取单门，查不到返回 `{course: null}`）。两者共用同一份 `COURSE_FIELDS` 白名单。

### 后台课程 / 分类管理
```
pages/sport-course|sport-category → <unicloud-db> 组件直连集合（uni-admin 登录态）
```
不走云对象。表单校验规则在 `js_sdk/validator/sport-course.js`（schema2code 生成的 validator + 手写的 COURSE_*_FIELDS 字段常量）。

### 左侧菜单
`uniCloud-aliyun/database/opendb-admin-menus.init_data.json`（种子数据）→ 云端 opendb-admin-menus 表 → `components/uni-data-menu` 按 parent_id 建树。改菜单 = 改种子文件 + HBuilderX 初始化云数据库（或后台「系统管理-菜单管理」手动加）。

## 数据表（`sport-*`，schema 在两端 `uniCloud-aliyun/database/`）

| 表 | 用途 | 关键字段 |
|---|---|---|
| sport-course | 课程主表 | title、duration、calories、category（字符串，值来自 sport-category）、lessons（训练动作数组：name/duration/image） |
| sport-category | 课程分类 | name（查重靠应用层）、sort、description |
| sport-training-records | 训练记录 | user_id、course_id、起止时间、duration_minutes、calories、lesson_logs（动作明细：index/name/seconds/calories） |
| sport-training-goals | 每周目标（首页 hero 卡口径） | user_id、weekly_target |
| sport-training-plans | 训练计划与成就 | user_id、title、goal_type、target_value、status、note、achieved_at、achieved_period_key |
| sport-body-metrics | 身体数据（身高取最近一条有值的记录兜底） | user_id、height/weight/bodyFat/waist，BMI 由 height+weight 现场算 |
| sport-favorites | 收藏 | user_id、course_id |
| sport-checkins | 打卡 | user_id、date |
| sport-messages | 站内消息 | user_id、read |

uni-id 官方表（uni-id-users 等）按 uni-id-pages 规范，不改。

## 关键约定

- **课程分类动态化**：分类值存字符串，选项由 sport-category 表驱动；后台表单/列表筛选、小程序筛选条共 4 处读它。schema 里的 category 没有 enum（写过一次硬编码 enum，改分类要改 4 处代码，已废）。决策详情见 `docs/decisions/0001-训练动作数组与动态分类.md`。
- **训练动作内嵌**：lessons 数组直接挂在课程文档上（不走关联表），理由见同一决策文档。
- **图片**：上传存 uniCloud fileID 对象（`{url, fileID}`），读取侧兼容纯 url 字符串（历史数据）。后台列表用 `getTempFileURL` 换临时链接；小程序端 `lessonImageUrl` 取 url/path。
- **登录拦截**：小程序 pages.json 的 `uniIdRouter.needLogin` 列出需登录页（home/records/profile/training-plan/userinfo）；后台由 uni-admin 框架统一处理。
- **计划列表上限**：`MAX_PLANS = 20`，列表按 `limit(50)` 取，上限必须小于列表 limit，否则超出部分会从列表消失、用户再也删不掉。
