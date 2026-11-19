# 0004 共用服务空间 ⇒ schema 只有一份，两端必须一致

## 背景

之前把两端 `sport-course.schema.json` 当成「两份独立的表定义」：
后台管全量（29 字段 + admin 可写），小程序端只留只读子集（13 字段 + 全部 `false`）。
判断依据是「小程序端字段 ⊆ 后台端字段」，单向包含就算过。

**这个前提是错的。** 主人确认：两个项目绑的是**同一个 uniCloud 服务空间**。

## 决定

云端每个集合只有一份 schema。在任一端右键「上传 DB Schema」，另一端的版本就被顶掉。
所以两端文件必须**完全一致**，且权限统一用「admin 角色可写」。

**权威版本**：后台端那份 29 字段版（git HEAD 里），含 `lessons`，permission 为

```json
"create": "'admin' in auth.role || 'CREATE_SPORT_COURSE' in auth.permission"
```

**为什么 admin 角色能写通**：后台用 `uniCloud.database()` 客户端直连写库（不是云对象），
完全受 schema permission 约束。而 `auth.role` 就是 `uni-id-users.role` 字段（数组），
admin 登录后是 `["admin"]` —— `js_sdk/uni-admin/permission.js` 判的也是 `role.indexOf('admin') > -1`。
两边对得上。

## 后果

**踩到的实际事故**：在后台端执行「下载所有 DB Schema」，把云端（小程序端上传过的只读版）
拉下来覆盖了后台端那份 29 字段版。后果是后台的新增/修改/删除全部被云端拒绝
（`create/update/delete: false`），课程表单也存不了 `price/status/capacity` 等字段。

**现在**：
- `scripts/sync-schema-permission.mjs` 负责把两端对齐（从 git HEAD 恢复完整字段集 + 统一权限）
- `scripts/check-schema-sync.mjs` 负责拦（两端字段集分叉 / 任一端权限是 false / 白名单写了不存在的字段）
- 两端 schema 一致后，「小程序端字段 ⊆ 后台端」这个单向包含判据被替换为「两端字段集必须相同」

**纪律**：在这个项目里改任何 `sport-*.schema.json`，改完必须跑
`node scripts/sync-schema-permission.mjs`，然后**只在一端上传**（两端文件一样，上传哪端都一样）。
不要再用「下载所有 DB Schema」来同步 —— 它会把云端当前状态拉回来覆盖本地，
一旦云端是被只读版污染过的，就会再次覆盖掉正确版本。

**仍然待确认**：两端 manifest 的 appid 不同（`__UNI__0B1DB73` / `__UNI__3C343C6`），
但共用同一服务空间。appid 区分的是客户端身份，不影响 schema 归属。
