# ClothHub Codex 工程指南

## 产品目标

ClothHub 是面向家庭共享使用的衣橱管理与 2D 穿搭模拟 Web 应用。目标运行环境包括树莓派等低功耗设备；结构化数据保存在 SQLite，图片保存在本地文件系统，多台终端通过浏览器访问同一服务。

优先保证：数据不丢失、局域网部署安全、操作简单，以及在不同屏幕尺寸上保持稳定的画布坐标。

## 当前架构

- `clothhub-ui/`：React 19 + TypeScript + Vite 单页应用。
  - `src/App.tsx` 当前集中管理页面和穿搭画布状态。
  - `src/api.ts` 是前端访问后端的边界；基础地址来自 `VITE_API_URL`。
  - 衣物、头像和套装是服务端数据；只有未保存的画布草稿存放在 `localStorage`。
  - 穿搭元素的 `x`、`y` 使用相对坐标，不要改成依赖某个屏幕像素尺寸的持久化格式。
  - 家庭成员是衣物与套装的可选归属；衣物的 `storageStatus` 和 `storageLocation` 描述其是否可用于当前穿搭。画布只显示状态为 `ACTIVE` 的可用衣物。
  - 本地规则推荐只能使用可穿衣物，并优先选择当前季节、穿着次数更少或更久未穿的单品；不能把它描述为 AI 视觉试穿。
- `clothhub-server/`：Express + SQLite。
  - `src/app.ts` 导出可测试的应用工厂，`src/index.ts` 只负责监听端口；实际路由位于 `src/routes/`。
  - 数据库初始化在 `src/db.ts`；图片目录逻辑在 `src/upload.ts` 及资源路由中。
  - 默认运行时数据目录固定为 `clothhub-server/data`；可通过绝对路径环境变量 `CLOTHHUB_DATA_DIR` 覆盖，测试必须使用临时目录。
  - 生产模式会自动托管构建后的前端；跨域来源必须通过 `CLOTHHUB_CORS_ORIGINS` 明确配置。可选 `CLOTHHUB_BASIC_AUTH` 为整个服务启用 Basic Auth。
- `clothhub-server/data/clothhub.db` 和 `clothhub-server/data/uploads/` 是本机运行时数据，不属于源码。

## 常用命令

在仓库根目录执行：

```bash
npm run dev
npm run dev:ui
npm run dev:server
npm run build
npm run build:ui
npm run build:server
npm run check
npm run start:server
```

前端额外检查：

```bash
cd clothhub-ui
npm run lint
```

`npm run check` 会依次执行 TypeScript、前端 ESLint 与前后端 Vitest 测试。每次改动后优先运行它，再运行生产构建。

## 修改约束

- 修改后端时，确认 `src/app.ts` 的应用工厂和 `src/index.ts` 的启动逻辑都保持一致。
- 不要提交、覆盖或删除本地数据库、上传图片、`.env` 或构建产物。
- 涉及数据库结构时，需要提供可重复执行的迁移或兼容初始化逻辑；不能要求用户删除现有数据库重新开始。
- 涉及图片删除时，只允许操作已验证位于受控上传目录内的文件；数据库记录与文件变更应设计失败回滚或补偿。
- API 输入必须做运行时校验，区分 400、404、409 和 500；不要仅依赖 TypeScript 类型断言或 SQLite 报错。
- 套装与套装单品的多步写入必须放在事务中。
- 新增或实质修改后端行为时必须同步增加测试，至少覆盖正常路径、典型错误输入、事务回滚和文件/数据库边界。
- 前端改动至少通过 TypeScript 构建和 ESLint；后端改动至少通过 TypeScript 构建及相关测试。
- 保持界面文案为中文；领域枚举可以在代码/API 中使用英文常量，但面向用户展示时需映射为中文。

## 当前已知基线

- MVP 已包含家庭成员、衣物收纳状态/位置、图片裁剪/擦除/魔术棒、头像上传与选择、穿搭画布、撤销/重做、图层操作，以及套装保存/另存/加载/删除。
- 前后端已有独立测试和根级 `npm run check`；测试使用临时数据目录，不能访问真实衣橱数据。
- API 已有运行时校验、套装事务、安全上传与受控图片删除；删除被套装引用的衣物必须先取得用户确认。
- 根目录和两个子项目的 lockfile 已提交，用于可复现安装。

## 历史资料

- 根 `README.md` 是当前产品说明。
- `.cursor/plans/` 是已完成方案的历史记录，不是当前待办列表。
- `.cursor/rules/backend-unit-test.mdc` 的测试意图已整合进本文件；Cursor 专用 front matter 不需要迁移。
- `CLAUDE.md` 目前含有后端入口过时描述，不应作为架构事实来源。
