# AGENTS.md — 运动健身双项目（小程序 + 管理后台）

## 0. 项目速查

- 技术栈：uni-app（HBuilderX 项目，无 npm 构建链）；`运动健身/` 是微信小程序端（Vue3 `<script setup>`），`AI运动健身管理后台/` 是 uni-admin 管理后台（列表页多为 Vue2 options 写法，course-form 是 Vue3）。**两端共用同一个 uniCloud 服务空间** ⇒ 云端每个集合只有一份 schema，两端 `uniCloud-aliyun/` 下的 schema 文件必须保持一致（见 `docs/decisions/0004`）。云函数/云对象只有小程序端有。
- 核心目录：
  - `运动健身/pages/` — home / courses / course-detail / records / profile 五个业务页（全部 custom navigationStyle）
  - `运动健身/uniCloud-aliyun/cloudfunctions/` — 云对象 `sport-course`（getList，字段白名单）、`sport-user`（训练/收藏/打卡/消息等）
  - `AI运动健身管理后台/pages/sport-course/` — list / add / edit / course-form（course-form 被 add 和 edit 共用）
  - `AI运动健身管理后台/pages/sport-category/` — 课程分类管理
  - 两端 `uniCloud-aliyun/database/` — sport-* 表 schema（JSON 带注释，为 uni-app 惯例）

- 高频命令（本项目无 npm 构建链）：
  - **改完代码跑这一条**：`node scripts/check-all.mjs`（schema 同步 + 分类硬编码 + Vue 语法，退出码 1 = 有问题）
  - 单项：`node scripts/check-schema-sync.mjs` / `check-hardcode.mjs` / `check-cloud-object.mjs` / `check-display-name.mjs` / `check-vue.mjs`
  - 改完 schema 两端不一致时：`node scripts/sync-schema-permission.mjs`（对齐字段集与写权限）
  - node 不在默认 PATH：先 `export PATH="/d/02/node:$PATH"`
  - 运行 / 部署：全部在 HBuilderX 里（运行到浏览器、右键 schema「上传 DB Schema」、init_data「初始化云数据库」、云对象「上传部署」）——无法在命令行验证，见 `docs/runbook.md` §2

- 参照文件（新代码照这些写）：
  - 小程序新页面 / 改云对象：`运动健身/pages/courses/courses.vue`、`运动健身/uniCloud-aliyun/cloudfunctions/sport-course/index.obj.js`
  - 后台新管理页：`AI运动健身管理后台/pages/sport-category/list.vue`（Vue3 setup + unicloud-db + 弹窗表单）
  - 后台共用表单组件模式：`AI运动健身管理后台/pages/sport-course/course-form.vue`

- 项目红线（Do Not）：
  - 不要改两端 `uni_modules/`（插件市场组件，升级会覆盖）[仅文字]
  - 不要改 `AI运动健身管理后台/pages/demo|system|uni-stat*|error/` 与对应 mock/js_sdk 统计文件（uni-admin 模板自带，非本项目业务）[仅文字]
  - schema 缩进必须是 tab，不要整文件 JSON.stringify 往返（会炸开 diff）[脚本 check-schema-sync 检查]
  - **不要用「下载所有 DB Schema」同步**：会把云端状态拉回来覆盖本地，两端共用空间时会互相顶掉 [脚本 sync-schema-permission 修]
  - 课程分类值不写死，分类一律从 `sport-category` 表动态读（见 `docs/decisions/0001`）[脚本 check-hardcode 检查]
  - `sport-course` 新增字段必须同时进云对象 `COURSE_FIELDS` 白名单与后台 `COURSE_DETAIL_FIELDS` [脚本 check-schema-sync 检查]
  - schema 写权限必须是 admin 可写，不能是 `false`（后台用客户端直连写库，会被云端拒）[脚本 check-schema-sync 检查]

- 文档路由：
  - 架构、数据表、数据流：`docs/architecture.md`（改表结构或加页面前读）
  - 运行、验证、HBuilderX 部署步骤：`docs/runbook.md`（改完代码后读）
  - 交接与未完成事项：`docs/handoff.md`（接手工作前读）

## 1. 按需检索

- 后台某功能 → 先看 `AI运动健身管理后台/pages.json`（页面注册）+ `uniCloud-aliyun/database/opendb-admin-menus.init_data.json`（左侧菜单数据）。
- 小程序某功能 → `运动健身/pages.json`（页面 + tabBar + uniIdRouter 登录拦截）。
- 数据结构 → 两端 `uniCloud-aliyun/database/*.schema.json`（两端必须一致，任一端都是权威版）。
- 登录 / 用户态 → `运动健身/uni_modules/uni-id-pages/`（官方组件，pages.json 的 `uniIdRouter.needLogin` 列出需登录页）。

## 2. 修改与验证

- 生命周期用 `@dcloudio/uni-app` 的 `onLoad/onShow`（页面级），不是 Vue 的；云对象调用用 `uniCloud.importObject`；用户信息从 `uni_modules/uni-id-pages/common/store.js` 的 `store.userInfo` 取（原 .codebuddy 规则，继续有效）。
- 验证分两层：**静态检查**跑 `node scripts/check-all.mjs`（覆盖 schema 字段同步、云对象白名单、validator 常量、分类硬编码、Vue 语法）；**界面效果**只能在 HBuilderX 手工运行确认（runbook §2）。交付时贴命令和结果，只写「已检查」不算证据。
- 改 `sport-course` 字段后要同步 4 处（两端 schema + 云对象白名单 + validator 常量），`check-schema-sync` 会拦住漏改，报错里直接写明缺哪个字段、改哪个文件。**上传 schema 只在一端传**（两端文件一致，传哪端都一样）。
- 云端生效需 HBuilderX 手动部署（上传 schema / 初始化数据 / 上传云对象），改文件不等于生效；未部署要在交付说明里注明。

## 3. 文档、纠正与交接

- 表结构、页面或菜单变更后，更新 `docs/architecture.md` 对应小节；HBuilderX 部署步骤完成情况记入 `docs/handoff.md` 并勾掉。
- 有跨会话未完成事项（如待部署、待真机验证）写 `docs/handoff.md`，完成后删除对应条目，不追加日志。
- 关键设计决策（选型、为什么不用某方案）写 `docs/decisions/编号-标题.md`，三段式：背景 / 决定 / 后果。

## 4. 多工具说明

- 规则以本文件为唯一主源。原先两端各有一份 `.codebuddy/rules/rules.md.mdc`，内容已全部吸收进本文件 §2（生命周期、`uniCloud.importObject`、`store.userInfo` 等），那两份已在 2026-12-03 删除。CodeBuddy 若仍需规则，指向本文件即可，不要再维护副本。
- 其余工具（Claude Code / Cursor 等）同样以本文件为主源。
