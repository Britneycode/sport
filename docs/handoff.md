# 交接状态

更新于 2026-11-19。事项完成后删除对应条目。

## 待完成：HBuilderX 云端部署（代码已改好，云端未生效）

⚠️ **两端共用同一个 uniCloud 服务空间**（主人 2026-11-19 确认）⇒ 云端每个集合只有一份 schema，
**只在一端上传**即可，且**不要用「下载所有 DB Schema」**（会把云端状态拉回来覆盖本地，见 ADR 0004）。

- [ ] 上传 `sport-course.schema.json`（29 字段 + lessons + admin 可写，两端文件已一致）
- [ ] 上传 `sport-category.schema.json`（新表，admin 可写）
- [ ] 初始化 `sport-category.init_data.json`（5 个默认分类）
- [ ] 初始化/核对 `opendb-admin-menus.init_data.json`（新增课程管理三条菜单），或后台菜单管理手动核对
- [ ] 重新上传部署云对象 `sport-course`（白名单加了 lessons + 新增 getDetail 方法）
- [ ] 后台验证：课程管理菜单可见、分类页增删改、课程表单可编辑训练动作并回显
- [ ] 小程序验证：筛选条动态分类、详情页训练动作逐条展示（含图片）

## 待确认

- 后台 admin 账号的 `uni-id-users.role` 是否包含 `admin`。schema 权限用
  `'admin' in auth.role` 判定，若该账号没 admin 角色，后台写库会被拒。
  **状态：未确认**（后台能进菜单说明角色对，但写入路径尚未真机验证）。

## 静态检查（2026-11-19 新增，无需部署）

`node scripts/check-all.mjs` 已可用，覆盖 schema 四处同步、分类硬编码、云对象行为、Vue 语法。
改完代码先跑这个再看 HBuilderX 效果。检查脚本自身的边界见 `docs/decisions/0002`。

## 已知坏示范（仅记录位置，不在本次清理）

- `AI运动健身管理后台/pages/uni-stat/channel/channel.vue:310` 有 uni-admin 模板自带的 TODO（排序问题），属于模板文件，不动。
