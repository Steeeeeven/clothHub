# ClothHub 生产部署与维护

## 支持的运行方式

推荐使用 Node.js 22 LTS。在服务器或树莓派上，前端构建目录会由同一个 Express 服务自动托管，因此不必额外安装 Nginx。

```bash
npm ci
(cd clothhub-server && npm ci)
(cd clothhub-ui && npm ci)
npm run build
NODE_ENV=production npm run start:server
```

浏览器访问 `http://服务器地址:3001`。若希望使用 80/443 端口、HTTPS 或自定义域名，可在服务前增加 Nginx/Caddy 反向代理。

## 数据位置与权限

默认数据保存在 `clothhub-server/data`。生产环境应设置绝对路径的 `CLOTHHUB_DATA_DIR`，其中同时包含 `clothhub.db` 和 `uploads/`。运行服务的用户必须拥有该目录读写权限。

不要把数据目录放进 Git 仓库，也不要用临时目录作为生产数据目录。

## 局域网访问保护

生产模式下，未配置 `CLOTHHUB_CORS_ORIGINS` 时，浏览器仅可同域访问 API。若前端和后端分开部署，设置允许的精确来源，例如：

```bash
CLOTHHUB_CORS_ORIGINS=https://clothhub.home.arpa
```

默认设计为家庭局域网服务，禁止直接暴露到公网。若需要局域网内的基础保护，设置：

```bash
CLOTHHUB_BASIC_AUTH=family:使用长度足够的独立密码
```

浏览器会显示登录提示，并为页面、API 与图片请求一并保留凭据。生产密钥写入 `/etc/clothhub/clothhub.env`，不要提交 `.env` 文件。

## systemd（Linux / 树莓派）

复制 [clothhub.service](../deploy/clothhub.service) 到 `/etc/systemd/system/`，调整 `User`、项目路径和 Node 路径，然后执行：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now clothhub
sudo systemctl status clothhub
```

查看日志：`journalctl -u clothhub -f`。服务会处理 `SIGTERM` / `SIGINT`，先停止 HTTP 接收，再关闭 SQLite。

## 备份与恢复

在停止服务后执行备份，可获得数据库和图片的一致快照：

```bash
sudo systemctl stop clothhub
cd /opt/clothhub/clothhub-server
npm run backup -- /srv/clothhub-backups/2026-09-03
sudo systemctl start clothhub
```

恢复会覆盖当前数据，必须先停止服务并显式确认：

```bash
sudo systemctl stop clothhub
cd /opt/clothhub/clothhub-server
CLOTHHUB_RESTORE_CONFIRM=yes npm run restore -- /srv/clothhub-backups/2026-09-03
sudo systemctl start clothhub
```

建议每天备份到另一块磁盘或 NAS，并监控 `CLOTHHUB_DATA_DIR` 所在磁盘容量。备份完成后可在另一台设备使用该备份目录设置 `CLOTHHUB_DATA_DIR` 启动服务，验证衣物、头像、图片和套装关联是否齐全。
