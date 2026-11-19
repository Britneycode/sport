# 交接状态

更新于 2026-11-19。事项完成后删除对应条目。

## 待完成：HBuilderX 云端部署（代码已改好，云端未生效）

以下改动已在文件中，但**云端还是旧状态**，需要在 HBuilderX 里操作（详见 `docs/runbook.md` §2）：

- [ ] 两端上传 `sport-course.schema.json`（新增 lessons 字段）
- [ ] 两端上传 `sport-category.schema.json`（新表）
- [ ] 初始化 `sport-category.init_data.json`（5 个默认分类）
- [ ] 初始化/核对 `opendb-admin-menus.init_data.json`（新增课程管理三条菜单），或后台菜单管理手动核对
- [ ] 重新上传部署云对象 `sport-course`（白名单加了 lessons）
- [ ] 后台验证：课程管理菜单可见、分类页增删改、课程表单可编辑训练动作并回显
- [ ] 小程序验证：筛选条动态分类、详情页训练动作逐条展示（含图片）

## 待确认

- 两端 manifest appid 不同（小程序 `__UNI__0B1DB73`、后台 `__UNI__3C343C6`）。若两端实际没绑同一个 uniCloud 服务空间，则共享数据（课程、分类）不会互通，需在 HBuilderX 里把两端绑到同一空间。**状态：未确认。**

## 静态检查（2026-11-19 新增，无需部署）

`node scripts/check-all.mjs` 已可用，覆盖 schema 四处同步、分类硬编码、Vue 语法。
改完代码先跑这个再看 HBuilderX 效果。检查脚本自身的边界见 `docs/decisions/0002`。

## 已知坏示范（仅记录位置，不在本次清理）

- `AI运动健身管理后台/pages/uni-stat/channel/channel.vue:310` 有 uni-admin 模板自带的 TODO（排序问题），属于模板文件，不动。
- 云对象 `sport-course.getList` 目前全表拉取后前端再 find（详情页没有 getDetail 接口）。课程量小暂可接受，量上来后应在云对象加 `getDetail(courseId)`。
