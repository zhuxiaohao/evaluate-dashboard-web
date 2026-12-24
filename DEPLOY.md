# evaluate-dashboard 独立部署手册（前端 + 后端同目录）

> 目录结构：`web/`（React + Vite 前端）+ `api/`（FastAPI 统计服务 + Worker）+ `deploy/nginx/` + `scripts/pipeline_deploy.py`
> 根 `pom.xml` 不包含本目录，与 Maven 构建完全隔离。

## 1. 机位与目录（两段式发布）

| 角色 | 地址 | 部署目录 | 说明 |
| --- | --- | --- | --- |
| 本地 | 开发机 | 本仓库 | 只做源码收集与上传（跳板），不跑前端/后端构建 |
| 打包机 | `10.1.7.65` | `/opt/otherProject/evaluate-dashboard-web` | 同时保存 `web/` + `api/`；Docker 构建前端 `web/dist` 与后端镜像 `eval-dashboard-api:1.0` |
| 线上机 | `120.27.157.65` | `/opt/otherProject/evaluate-dashboard-web` | 同时保存 `web/`（含构建产物 `web/dist`）+ `api/`，运行 API/Worker 双容器；nginx 托管 `web/dist` 并分流统计接口 |

- 前端与后端源码统一放在同一个部署根目录 `/opt/otherProject/evaluate-dashboard-web`（`web/` 与 `api/` 并列）。
- 打包机通过 `/root/.ssh/xiaobu_build` 免密登录线上机（与 xiaobukuaipao 发布共用）。
- 线上 `.env` 独立保存在部署目录，发布过程只备份不改写；另备份到 `/opt/otherProject/evaluate-dashboard-web-env/.env`。
- 线上服务器访问 MySQL 必须使用 RDS 内网 VPC 地址
  `rdszr1dg9486t8lwo9c9596-vpc-rw.mysql.rds.aliyuncs.com`（公网地址 `rdszr1dg9486t8lwo9c9qo...` 在服务器上会连接超时）；Redis 使用公网地址可连通。

## 2. 架构与职责边界

| 能力 | 归属 |
| --- | --- |
| 密码/短信/微信扫码登录、刷新 Token | `evaluate-auth`（保留） |
| `/activity/heartbeat`、`/activity/leave`、`/activity/presence` 埋点写入 | `evaluate-system`（保留） |
| 园所统计 / 智慧教学 / 活跃度 / 园长端 / 观察记录统计 / Excel 导出 | `eval-dashboard-api`（FastAPI 容器，127.0.0.1:8100） |
| 定时预聚合 / 快照回填 / DQ 对账 | `eval-dashboard-worker`（APScheduler 容器，心跳文件健康检查） |
| Sa-Token 解析与 `applyDataScope()` | `api/app/auth.py` 只读 Redis + Jackson DefaultTyping 解包 |
| FastAPI 路径前缀归一化 | `api/app/main.py` 内置 `/evaluate`、`/api`、`/system` 任意叠加剥离 |

双库：`RO_DB` 只读库负责查询与聚合拉取；`RW_DB` 负责 `stats_*` 宽表刷新及 `followUp` / `riskWebhook` 低频写。

## 3. 一键发布

在 `evaluate-dashboard/` 根目录（或 `web/` 下 `npm run publish`，已指向根脚本）：

```bash
python scripts/pipeline_deploy.py                # 全流程：源码同步 -> 构建 -> 镜像/源码传输 -> 双容器切换 -> nginx -> 验证
python scripts/pipeline_deploy.py --dry-run      # 只列出要同步的源码清单
python scripts/pipeline_deploy.py --only sync    # 只同步本机 -> 打包机
python scripts/pipeline_deploy.py --only build   # 只在打包机构建（前端 + 后端镜像）
python scripts/pipeline_deploy.py --only ship    # 复用打包机已有产物：传输 + 切换 + nginx + 验证
python scripts/pipeline_deploy.py --skip-build   # 跳过构建，复用打包机已有镜像/前端产物
python scripts/pipeline_deploy.py --verify-only  # 只做线上验证
python scripts/pipeline_deploy.py --status       # 查看线上容器/镜像/健康
python scripts/pipeline_deploy.py --logs 80      # 查看线上 API 最近 80 行日志
```

发布流程：

1. **本机 -> 打包机**：按 `.deploy.pipeline.json` 收集 `web/`、`api/`、`deploy/`、`scripts/` 等源码（排除依赖/产物/`.env`），tar.gz 上传后 rsync 镜像式覆盖到 `10.1.7.65:/opt/otherProject/evaluate-dashboard-web`。
2. **打包机构建**：
   - 前端：`docker run node:22-bookworm-slim` 挂载 `web/`，执行 `npm ci && npm run lint && npm run check:colors && npm run build`，产出 `web/dist`。
   - 后端：`docker build --network host -t eval-dashboard-api:1.0 api`（Python 3.12 + FastAPI + uvicorn + APScheduler + xlsxwriter）。
3. **镜像传输**：打包机 `docker save eval-dashboard-api:1.0 | gzip | ssh ... 'gunzip | docker load'`。
4. **源码/产物同步**：打包机 `rsync -az --delete` 到线上 `/opt/otherProject/evaluate-dashboard-web`，保护 `.env` 与 `.deploy-backup`。
5. **双容器切换**：线上 `docker-compose up -d --no-build --force-recreate eval-dashboard-api eval-dashboard-worker`；等待 API `/health` 与 Worker 心跳健康检查通过；失败自动回滚旧容器。
6. **Nginx**：同步 `deploy/nginx/data.21weixiao.com.conf` 到 `/etc/nginx/conf.d/data.21weixiao.com.conf`（root 指向 `.../web/dist`，`/api/system/*` 直连本机 8100）；同步 `deploy/nginx/api.21weixiao.com.dashboard.conf` 到 `/etc/nginx/conf.d/api.21weixiao.com.dashboard.inc` 并在 `/etc/nginx/conf.d/api.21weixiao.com-443.conf` 的 `location /evaluate/system {` 之前自动写入 `include`；`nginx -t && systemctl reload nginx`。
7. **线上验证**：双容器 healthy、线上运行镜像 ID 与打包机一致、本地接口、公网首页标题与静态资源 200、`data.21weixiao.com/api/system/*` 与 `api.21weixiao.com/evaluate/system/*` 统计接口返回 `code=200`；验证失败自动恢复 nginx 配置与旧 `web/dist`。

## 4. 配置文件与密钥

- **`.deploy.pipeline.json`**（打包机）：`host`/`remoteDir`/`image`/`nodeImage`/`npmRegistry`/`syncDirs`/`syncFiles`/`exclude`。
- **`.deploy.json`**（线上机）：`host`/`remoteDir`/`envBackupDir`/`nginxFiles`/`apiServerConf`/`apiInclude`/`healthUrl`/`publicUrl`/`verifyApiPaths`。
- SSH 密钥：本地 -> 打包机/线上机 `web/.workbuddy/deploy_ssh/id_ed25519`；打包机 -> 线上机 `/root/.ssh/xiaobu_build`；私钥不进仓库。
- 线上首次部署前需在 `/opt/otherProject/evaluate-dashboard-web/.env` 写好环境变量（可从本地 `api/.env` 复制并把 `RO_DB_HOST`/`RW_DB_HOST` 改为 VPC 内网地址）。

## 5. Nginx 与回滚

- `data.21weixiao.com` 站点：`/etc/nginx/conf.d/data.21weixiao.com.conf`，root = `/opt/otherProject/evaluate-dashboard-web/web/dist`。
- `api.21weixiao.com` 统计接口分流：`/etc/nginx/conf.d/api.21weixiao.com.dashboard.inc`（只含 location 片段，避免被 `conf.d/*.conf` 顶层 include 误加载），在 `api.21weixiao.com-443.conf` 的 `location /evaluate/system {` 前 include。
- 秒级回滚统计接口：注释 `api.21weixiao.com-443.conf` 中的 `include ...dashboard.inc;` 一行并 `nginx -t && systemctl reload nginx`，统计请求回到原 Java 上游。
- 前端产物备份在线上 `.deploy-backup/web-dist-<时间戳>.tgz`（保留最近 10 份），手动回滚：
  ```bash
  ssh root@120.27.157.65
  cd /opt/otherProject/evaluate-dashboard-web
  tar -xzf .deploy-backup/web-dist-<时间戳>.tgz -C web/dist
  ```
- 环境变量备份：`/opt/otherProject/evaluate-dashboard-web-env/.env` 与 `.deploy-backup/env-*.bak`。

## 6. 验证与本地开发

- 本地联调：在 `web/` 执行 `npm run dev`，`.env.development` 指向 `10.1.7.65:8080`（Java 网关）；本地直接跑 FastAPI 时把 `VITE_API_PROXY_TARGET` 指向 `http://127.0.0.1:8100`。
- Golden Diff（原 Java 接口逐字段对账）：
  ```bash
  cd api
  RO_DB_HOST=10.1.7.232 RO_DB_USER=weixiao RO_DB_PASSWORD=weixiao2014 \
  RW_DB_HOST=10.1.7.232 RW_DB_USER=weixiao RW_DB_PASSWORD=weixiao2014 \
  REDIS_HOST=10.1.7.232 REDIS_PASSWORD=redis REDIS_DB=13 \
  python -m pytest tests/ -q
  ```
- 线上验证：`python scripts/pipeline_deploy.py --verify-only`。
