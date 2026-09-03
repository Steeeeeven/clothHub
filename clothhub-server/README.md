# ClothHub 后端

基于 Node.js + Express + SQLite 的 ClothHub API，支持衣物、头像、套装 CRUD，图片保存到本地文件（`data/uploads/`）。适合部署在树莓派上，供多终端访问。

## 环境

- Node.js 22 LTS
- 无需单独安装数据库，使用 SQLite 单文件（`data/clothhub.db`）

## 安装与运行

```bash
cd clothhub-server
npm install
npm run dev    # 开发：热重载，默认端口 3001
# 或
npm run build && npm start   # 生产
```

## 端口与数据

- 默认端口：`3001`（可通过环境变量 `PORT` 修改）
- 数据库文件：`data/clothhub.db`（首次运行自动创建）
- 图片目录：`data/uploads/avatars`、`data/uploads/clothes`
- 如需由进程管理器指定数据位置，可设置绝对路径环境变量 `CLOTHHUB_DATA_DIR`；数据库和图片会一同保存在该目录。

## API 概览

- `GET/POST /api/clothes`、`PUT/DELETE /api/clothes/:id` — 衣物
- `GET/POST /api/avatars`、`DELETE /api/avatars/:id` — 头像（POST 体为 JSON，含 base64 `imageUrl`）
- `GET/POST /api/outfits`、`PUT/DELETE /api/outfits/:id` — 套装
- `GET /api/health` — 健康检查
- 图片访问：`GET /uploads/avatars/xxx`、`GET /uploads/clothes/xxx`

## 与前端联调

前端（Vite）已配置代理：`/api`、`/uploads` 会转发到 `http://localhost:3001`。先在本目录执行 `npm run dev`，再在 `clothhub-ui` 下执行 `npm run dev`，浏览器访问前端即可。

## 部署到树莓派

1. 在树莓派上安装 Node.js，克隆项目，在 `clothhub-server` 下执行 `npm install`、`npm run build`、`npm start`（或使用 pm2/systemd）。
2. 前端构建时设置 `VITE_API_URL=http://树莓派IP:3001`，这样多终端访问同一后端，数据与图片统一存储。
