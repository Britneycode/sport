# 运行与验证手册（runbook）

## 0. 前置

- 本机 node 不在默认 PATH：`export PATH="/d/02/node:$PATH"`（node 22+ 均可，仅用于语法检查）。
- 所有「运行、真机效果、部署」都依赖 **HBuilderX**（Windows，已装 uni-app 插件），命令行无法替代。
- 两端改动 schema 后都需要重新上传，否则云端字段不生效。

## 1. 命令行能做的验证（改完代码先做）

```bash
cd "D:/Demo/运动健身"
export PATH="/d/02/node:$PATH"

# 一条命令跑完全部静态检查（退出码 1 = 有问题）
node scripts/check-all.mjs
```

通过时输出五行「通过」，失败时会直接写明：哪个文件、第几行、为什么错、怎么改、参照哪个文件。

单项排查时也可以只跑其中一个：

| 脚本 | 拦什么 |
|---|---|
| `node scripts/check-schema-sync.mjs` | 两端 sport-* schema 字段集分叉、任一端写权限是 false、云对象 `COURSE_FIELDS` 写了 schema 里没有的字段、后台 `COURSE_DETAIL_FIELDS` 缺字段、schema 缩进 |
| `node scripts/check-hardcode.mjs` | 写死的分类名数组、`category` 的 `enum`、残留的 `category_valuetotext` |
| `node scripts/check-cloud-object.mjs` | `sport-course` 云对象行为（getDetail 返回值、查不到返回 null、非法 id 不查库、字段白名单、getList 排序与 limit） |
| `node scripts/check-display-name.mjs` | 个人中心显示名判断（昵称为空 ≠ 未登录）+ profile 页确实接线的断言 |
| `node scripts/check-vue.mjs` | 业务 `.vue` 的每个 `<script>` 块语法（`node --check`） |
| `node scripts/check-onshow-throttle.mjs` | onShow 必须走 `throttledFetch`（防止切 tab 反复打 FC） |
| `node scripts/new-page-checklist.mjs <页面路径>` | 新增页面后跑一遍：pages.json 注册 / 登录拦截 / 云对象方法 / onShow 节流 / schema 引用，一次核对完 |

改完 schema 后如果 `check-schema-sync` 报两端不一致，跑 `node scripts/sync-schema-permission.mjs` 对齐
（它会从 git HEAD 恢复完整字段集，并把两端权限统一成 admin 可写）。

这些脚本的边界（别指望它们保证什么）：`<template>` 的语法、样式、组件是否存在、运行时行为都不查 —— 那些只能靠 HBuilderX 编译和手工点。

## 2. HBuilderX 手工验证步骤（无法自动化的部分）

每次改了 schema / init_data / 云对象后按顺序做：

1. **同步云端 schema**：**只在一端上传**。两个项目共用同一个 uniCloud 服务空间，云端每个集合只有一份
   schema，在哪端上传都会覆盖另一端 —— 而两端文件现在必须一致（见 `docs/decisions/0004`）。
   右键 `*.schema.json` →「上传 DB Schema」即可（两端文件一样，传哪端结果相同）。
   ⚠️ **不要用「下载所有 DB Schema」来同步**：它会把云端当前状态拉回来覆盖本地。
2. **灌初始数据**（仅首次或数据缺失时）：右键 `sport-category.init_data.json` →「初始化云数据库」；菜单变更后右键 `opendb-admin-menus.init_data.json` 同样初始化（或在后台「系统管理-菜单管理」手动核对三条：课程管理 / 课程列表 / 课程分类）。
3. **部署云对象**：改了 `uniCloud-aliyun/cloudfunctions/sport-course` 或 `sport-user` → 右键云函数目录 →「上传部署」。
4. **后台验证**（运行到 Chrome）：左侧应出现「课程管理」菜单；课程分类页能增删改（同名有查重提示）；课程列表的分类筛选下拉与分类表一致；新增课程可编辑训练动作（名称/时长/图片），编辑回显完整。
5. **小程序验证**（运行到微信开发者工具）：课程库筛选条出现分类表的分类；课程详情「训练流程」逐条展示 lessons（含缩略图），没配动作的课程退回三阶段；「我的」页编辑资料、退出登录链路正常。

## 3. 排障速查

| 症状 | 大概率原因 |
|---|---|
| 小程序端字段读到 undefined | 云对象 `COURSE_FIELDS` 白名单没加该字段（`check-schema-sync` 会提前拦） |
| 后台保存了分类但表单/筛选里没有 | 分类选项读 sport-category 表，先确认表里有数据且 read 权限开放 |
| 训练动作图片上传后回显丢 | image 字段形态混了（字符串 vs 对象），用 normalizeLessonImage 的兼容逻辑处理 |
| 微信登录报「获取线上账号失败」 | uni-config-center / uni-id-co 云端配置问题，HBuilderX 里右键重新上传部署这两个模块（课件方案） |
| 改了 schema 云端没生效 | 忘记「上传 DB Schema」，或只传了一端 |
