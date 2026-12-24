# 前端部署说明（已并入前后端统一发布）

前端 `web/` 与后端 `api/` 现统一部署在同一个目录 `/opt/otherProject/evaluate-dashboard-web`，发布脚本位于项目根目录：

- 根目录文档：[../DEPLOY.md](../DEPLOY.md)
- 发布脚本：`../scripts/pipeline_deploy.py`
- 配置文件：根目录 `.deploy.json`（线上机 120.27.157.65）、`.deploy.pipeline.json`（打包机 10.1.7.65）

在 `web/` 下仍可直接执行：

```bash
npm run publish                       # 等价于 python ../scripts/pipeline_deploy.py
npm run publish -- --dry-run          # 查看要同步的前后端源码清单
npm run publish -- --only sync        # 只同步源码到打包机
npm run publish -- --only build       # 打包机构建前端 web/dist + 后端镜像
npm run publish -- --only ship        # 复用打包机产物：传输 + 双容器切换 + nginx + 验证
npm run publish -- --verify-only      # 只做线上验证
```

要点：
- 打包机 `10.1.7.65:/opt/otherProject/evaluate-dashboard-web` 构建前端 `web/dist` 与后端镜像 `eval-dashboard-api:1.0`。
- 线上机 `120.27.157.65:/opt/otherProject/evaluate-dashboard-web` 同时保存 `web/`（含 `web/dist`）与 `api/`，运行 `eval-dashboard-api` + `eval-dashboard-worker` 双容器。
- Nginx 站点 root 已指向 `.../web/dist`；`api.21weixiao.com` 统计接口通过 `/etc/nginx/conf.d/api.21weixiao.com.dashboard.inc` 分流到本机 8100。
- 旧 `scripts/deploy_remote.py` 与 `scripts/pipeline_deploy.py` 保留为兼容入口，均转调根脚本；旧 `web/.deploy*.json` 已移除。
