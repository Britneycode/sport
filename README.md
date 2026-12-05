# 运动健身

uni-app 双项目：微信小程序端 + 管理后台，共用同一个 uniCloud（阿里云）服务空间。

- `运动健身/` — 微信小程序端（Vue3 `<script setup>`）
- `AI运动健身管理后台/` — uni-admin 管理后台
- `docs/` — 架构、决策记录与运维手册（先看这里）
- `scripts/` — 静态检查与打包脚本

## 环境

用 **HBuilderX** 打开并运行 / 发行；命令行只做静态检查，不能构建。

## 检查

```bash
node scripts/check-all.mjs
```

详见 `docs/runbook.md` 与 `AGENTS.md`。
