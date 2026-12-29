#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""两段式发布：本机（跳板，不打包）-> 打包机(10.1.7.65) -> 线上机(120.27.157.65)。

参考 xiaobukuaipao / qrzd-dashboard-web 发布逻辑：
  1. sync    : 本机收集 web/（前端）+ api/（后端）+ deploy/ 等源码，rsync 镜像式同步到打包机
  2. build   : 打包机 Docker 构建前端 web/dist + 后端镜像 eval-dashboard-api:1.0
  3. ship    : 打包机 docker save | gzip | ssh -> 线上 docker load
  4. mirror  : 打包机 rsync 源码/产物 -> 线上 /opt/otherProject/evaluate-dashboard-web（保护 .env / 备份）
  5. cutover : 线上 docker-compose up -d --no-build --force-recreate 双容器
  6. nginx   : 同步 data.21weixiao.com 站点配置 + api.21weixiao.com 统计接口分流片段
  7. verify  : 双容器健康 + 镜像 ID 一致 + 本地接口 + 公网首页/资源/接口验证（失败自动回滚 nginx/dist）

用法：
  python scripts/pipeline_deploy.py                # 全流程
  python scripts/pipeline_deploy.py --dry-run      # 只看本机要同步的源码清单
  python scripts/pipeline_deploy.py --only sync    # 只做本机 -> 打包机
  python scripts/pipeline_deploy.py --only build   # 只做打包机构建（前端 + 后端镜像）
  python scripts/pipeline_deploy.py --only ship    # 复用打包机已有镜像：传输 + 切换 + nginx + 验证
  python scripts/pipeline_deploy.py --skip-build   # 跳过构建，复用打包机已有镜像/产物
  python scripts/pipeline_deploy.py --verify-only  # 只做线上验证
  python scripts/pipeline_deploy.py --status       # 查看线上容器/镜像/健康
  python scripts/pipeline_deploy.py --logs 80      # 查看线上 api 日志
"""

import argparse
import base64
import fnmatch
import hashlib
import io
import json
import sys
import tarfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

for _p in (ROOT / ".workbuddy" / "pytools", ROOT / "web" / ".workbuddy" / "pytools"):
    if _p.is_dir() and str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

try:
    import paramiko
except ImportError:
    sys.exit("缺少 paramiko：请先执行 python -m pip install --target web/.workbuddy/pytools paramiko")


def _abs_key(p):
    key = Path(p)
    if not key.is_absolute():
        key = (ROOT / key).resolve()
    if not key.is_file():
        sys.exit(f"找不到 SSH 私钥：{key}")
    return str(key)


def load_configs():
    prod_path = ROOT / ".deploy.json"
    pipe_path = ROOT / ".deploy.pipeline.json"
    if not prod_path.is_file():
        sys.exit(f"找不到配置文件 {prod_path}")
    if not pipe_path.is_file():
        sys.exit(f"找不到配置文件 {pipe_path}")
    prod = json.loads(prod_path.read_text(encoding="utf-8"))
    build = json.loads(pipe_path.read_text(encoding="utf-8"))
    prod["keyPath"] = _abs_key(prod["keyPath"])
    build["keyPath"] = _abs_key(build["keyPath"])
    return build, prod


def collect_files(cfg):
    patterns = [e.strip() for e in cfg.get("exclude", []) if e.strip()]

    def is_excluded(rel):
        parts = rel.split("/")
        for pat in patterns:
            if "/" in pat.strip("/"):
                p = pat.strip("/")
                if rel == p or rel.startswith(p + "/") or fnmatch.fnmatch(rel, p):
                    return True
            else:
                if any(fnmatch.fnmatch(part, pat) for part in parts):
                    return True
                if fnmatch.fnmatch(parts[-1], pat):
                    return True
        return False

    files = []
    for name in cfg.get("syncFiles", []):
        p = ROOT / name
        if p.is_file():
            files.append(name)
    for top in cfg.get("syncDirs", []):
        base = ROOT / top
        if not base.exists():
            continue
        for p in base.rglob("*"):
            if not p.is_file():
                continue
            rel = p.relative_to(ROOT).as_posix()
            if not is_excluded(rel):
                files.append(rel)
    return sorted(set(files))


def build_tarball(files):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", compresslevel=6) as tf:
        for rel in files:
            p = ROOT / rel
            info = tf.gettarinfo(str(p), arcname=rel)
            info.uid = info.gid = 0
            info.uname = info.gname = "root"
            with open(p, "rb") as fh:
                tf.addfile(info, fh)
    buf.seek(0)
    return buf.read()


def connect(cfg):
    from ssh_hostkey import ensure_known_host

    ensure_known_host(cfg["host"], int(cfg.get("port", 22)))
    client = paramiko.SSHClient()
    client.load_system_host_keys()
    client.set_missing_host_key_policy(paramiko.RejectPolicy())
    pkey = None
    try:
        pkey = paramiko.Ed25519Key.from_private_key_file(cfg["keyPath"])
    except paramiko.SSHException:
        pkey = paramiko.RSAKey.from_private_key_file(cfg["keyPath"])
    client.connect(
        cfg["host"],
        port=int(cfg.get("port", 22)),
        username=cfg["user"],
        pkey=pkey,
        timeout=25,
        banner_timeout=25,
        auth_timeout=25,
    )
    return client


def run_remote(client, script, timeout=3600, quiet=False):
    chan = client.get_transport().open_session()
    chan.settimeout(timeout)
    b64 = base64.b64encode(script.encode("utf-8")).decode("ascii")
    chan.exec_command(f"bash -c 'eval \"$(echo {b64} | base64 -d)\"'")
    out, err = bytearray(), bytearray()
    deadline = time.time() + timeout
    while True:
        moved = False
        while chan.recv_ready():
            out += chan.recv(65536)
            moved = True
        while chan.recv_stderr_ready():
            err += chan.recv_stderr(65536)
            moved = True
        if chan.exit_status_ready() and not chan.recv_ready() and not chan.recv_stderr_ready():
            break
        if time.time() > deadline:
            chan.close()
            return -9, out.decode("utf-8", "replace"), err.decode("utf-8", "replace") + "\n<remote timeout>"
        if not moved:
            time.sleep(0.05)
    code = chan.recv_exit_status()
    o, e = out.decode("utf-8", "replace"), err.decode("utf-8", "replace")
    if not quiet:
        if o.strip():
            print(o.rstrip(), flush=True)
        if e.strip():
            print("[stderr]", e.strip()[:1500], flush=True)
    return code, o, e


def upload(client, payload, filename):
    remote_tmp = f"/tmp/{filename}"
    sftp = client.open_sftp()
    with sftp.open(remote_tmp, "wb") as f:
        f.write(payload)
    sftp.close()
    print(f"[上传] {len(payload) / 1024:.0f} KB -> {remote_tmp}", flush=True)
    return remote_tmp


def resolve_compose(cfg):
    cmd = cfg.get("composeCmd", "auto")
    if cmd and cmd != "auto":
        return cmd
    client = connect(cfg)
    try:
        _, out, _ = run_remote(
            client,
            "if docker compose version >/dev/null 2>&1; then echo 'docker compose'; "
            "elif command -v docker-compose >/dev/null 2>&1; then echo 'docker-compose'; "
            "else echo 'docker-compose'; fi\n",
            quiet=True,
        )
        return out.strip().splitlines()[-1] if out.strip() else "docker-compose"
    finally:
        client.close()


# --------------------------------------------------------------------------
# 1. 本机 -> 打包机（清理后镜像式覆盖，保护 node_modules / .env / backups）
# --------------------------------------------------------------------------
def sync_to_build(build, files, ts):
    client = connect(build)
    try:
        payload = build_tarball(files)
        tmp = upload(client, payload, f"eval-dashboard-src-{ts}.tar.gz")
        remote_dir = build["remoteDir"]
        staging = f"{remote_dir}.staging-{ts}"
        script = f"""set -e
mkdir -p "{remote_dir}" "{staging}"
tar -xzf {tmp} -C "{staging}"
rm -f {tmp}
rsync -a --delete \\
  --exclude='web/node_modules' --exclude='node_modules' --exclude='.npm-cache' \\
  --exclude='web/dist' --exclude='.env' --exclude='.deploy-backup' \\
  "{staging}/" "{remote_dir}/"
rm -rf "{staging}"
echo "打包机源码已同步（{len(files)} 个文件）：{remote_dir}"
ls "{remote_dir}" | head -20
"""
        code, out, err = run_remote(client, script)
        if code != 0:
            sys.exit(f"同步到打包机失败，exit={code}")
    finally:
        client.close()


# --------------------------------------------------------------------------
# 2. 打包机构建：前端 web/dist + 后端镜像
# --------------------------------------------------------------------------
STATE_FILE = ROOT / ".deploy-state.json"


def compute_part_hashes(files):
    buckets = {"frontend": hashlib.sha256(), "backend": hashlib.sha256(), "nginx": hashlib.sha256()}
    for rel in sorted(files):
        norm = rel.replace("\\", "/")
        if norm.startswith("web/"):
            target = "frontend"
        elif norm.startswith("api/") or norm == "docker-compose.yml":
            target = "backend"
        elif norm.startswith("deploy/nginx/"):
            target = "nginx"
        else:
            continue
        p = ROOT / rel
        if not p.is_file():
            continue
        h = buckets[target]
        h.update(norm.encode("utf-8"))
        h.update(b"\0")
        h.update(p.read_bytes())
        h.update(b"\0")
    return {k: v.hexdigest() for k, v in buckets.items()}


def load_deploy_state():
    if not STATE_FILE.is_file():
        return None
    try:
        data = json.loads(STATE_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def save_deploy_state(hashes, mode_desc):
    payload = {
        "hashes": hashes,
        "lastMode": mode_desc,
        "updatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
    }
    STATE_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def resolve_deploy_plan(mode, hashes):
    if mode == "all":
        return True, True, True
    if mode == "frontend":
        return True, False, False
    if mode == "backend":
        return False, True, False
    prev = load_deploy_state()
    if not prev or not isinstance(prev.get("hashes"), dict):
        return True, True, True
    prev_h = prev["hashes"]
    do_fe = hashes.get("frontend") != prev_h.get("frontend")
    do_be = hashes.get("backend") != prev_h.get("backend")
    do_ng = hashes.get("nginx") != prev_h.get("nginx")
    return do_fe, do_be, do_ng


def build_all(build, do_frontend=True, do_backend=True):
    client = connect(build)
    try:
        image = build.get("image", "eval-dashboard-api:1.0")
        node_image = build.get("nodeImage", "node:22-bookworm-slim")
        registry = build.get("npmRegistry", "https://registry.npmmirror.com")
        cache_dir = build.get("npmCacheDir", "/opt/otherProject/.npm-cache")
        remote_dir = build["remoteDir"]

        if do_frontend:
            print("== 打包机构建前端（Docker node:22） ==", flush=True)
            fe_script = f"""set -eo pipefail
cd "{remote_dir}"
mkdir -p "{cache_dir}"
docker run --rm --network host \\
  -v "{remote_dir}/web:/app" \\
  -v "{cache_dir}:/npm-cache" \\
  -w /app \\
  -e npm_config_cache=/npm-cache \\
  -e npm_config_registry={registry} \\
  {node_image} bash -lc 'npm ci --no-audit --no-fund && npm run lint && npm run check:colors && npm run build' 2>&1 | tail -30
test -f "{remote_dir}/web/dist/index.html"
echo "FRONTEND_INDEX=$(ls -l "{remote_dir}/web/dist/index.html")"
ls "{remote_dir}/web/dist/assets" | head -6 || true
"""
            code, out, err = run_remote(client, fe_script, timeout=3600)
            if code != 0:
                sys.exit(f"打包机前端构建失败，exit={code}")
        else:
            print("== 跳过前端构建（仅后端改动） ==", flush=True)

        image_id = None
        if do_backend:
            print("== 打包机构建后端镜像 ==", flush=True)
            be_script = f"""set -eo pipefail
cd "{remote_dir}"
docker build --network host -t {image} api 2>&1 | tail -25
docker inspect -f 'BUILD_IMAGE_ID={{{{.Id}}}}' {image}
"""
            code, out, err = run_remote(client, be_script, timeout=3600)
            if code != 0:
                sys.exit(f"打包机后端镜像构建失败，exit={code}")
            image_id = ""
            for line in out.splitlines():
                if line.startswith("BUILD_IMAGE_ID="):
                    image_id = line.split("=", 1)[1].strip()
            if not image_id:
                sys.exit("未取到打包机镜像 ID")
            print(f"[构建完成] 后端镜像 {image}（{image_id[:19]}）", flush=True)
        else:
            print("== 跳过后端镜像构建（仅前端改动） ==", flush=True)
        return image_id
    finally:
        client.close()


# --------------------------------------------------------------------------
# 3. 线上目录初始化 / .env 备份 / 旧 dist 备份
# --------------------------------------------------------------------------
def prepare_prod(prod, ts):
    client = connect(prod)
    try:
        remote_dir = prod["remoteDir"]
        env_backup = prod.get("envBackupDir", f"{remote_dir}-env")
        script = f"""set -e
mkdir -p "{remote_dir}/.deploy-backup" "{env_backup}"
if [ ! -f "{remote_dir}/.env" ]; then
  echo "[FATAL] {remote_dir}/.env 缺失，请先部署生产环境变量文件"
  exit 2
fi
chmod 600 "{remote_dir}/.env"
cp -a "{remote_dir}/.env" "{env_backup}/.env"
chmod 600 "{env_backup}/.env"
cp -a "{remote_dir}/.env" "{remote_dir}/.deploy-backup/env-{ts}.bak"
chmod 600 "{remote_dir}/.deploy-backup/env-{ts}.bak"
if [ -d "{remote_dir}/web/dist" ]; then
  tar -czf "{remote_dir}/.deploy-backup/web-dist-{ts}.tgz" -C "{remote_dir}/web/dist" . 2>/dev/null || true
fi
ls -1t "{remote_dir}/.deploy-backup"/web-dist-*.tgz 2>/dev/null | tail -n +11 | xargs -r rm -f
echo "线上目录已确认：{remote_dir}"
"""
        code, out, err = run_remote(client, script)
        if code != 0:
            sys.exit(f"线上目录初始化失败，exit={code}")
    finally:
        client.close()


# --------------------------------------------------------------------------
# 4. 镜像传输 打包机 -> 线上
# --------------------------------------------------------------------------
def ship_image(build, prod):
    client = connect(build)
    try:
        ssh_key = build.get("sshKeyOnBuild", "/root/.ssh/xiaobu_build")
        image = build.get("image", "eval-dashboard-api:1.0")
        script = f"""set -o pipefail
grep -q " {prod['host']} " /root/.ssh/known_hosts 2>/dev/null || ssh-keyscan -H {prod['host']} >> /root/.ssh/known_hosts 2>/dev/null || true
echo "== 镜像传输（打包机 -> 线上，docker save | gzip | ssh | docker load） =="
docker save {image} | gzip -1 | ssh -i {ssh_key} -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15 {prod['user']}@{prod['host']} 'gunzip | docker load' > /tmp/eval-dashboard-ship.log 2>&1 || {{ cat /tmp/eval-dashboard-ship.log; exit 1; }}
tail -3 /tmp/eval-dashboard-ship.log
grep -qi 'Loaded image' /tmp/eval-dashboard-ship.log || {{ echo "[FATAL] 线上 docker load 未确认"; exit 1; }}
docker inspect -f 'BUILD_IMAGE_ID={{{{.Id}}}}' {image}
"""
        code, out, err = run_remote(client, script, timeout=3600)
        if code != 0:
            sys.exit(f"镜像传输失败，exit={code}")
        image_id = ""
        for line in out.splitlines():
            if line.startswith("BUILD_IMAGE_ID="):
                image_id = line.split("=", 1)[1].strip()
        print(f"[镜像已到线上] {image_id[:19]}", flush=True)
        return image_id
    finally:
        client.close()


# --------------------------------------------------------------------------
# 5. 源码 + 构建产物 打包机 -> 线上
# --------------------------------------------------------------------------
EXCLUDES_RSYNC = [
    "/.env",
    "/.deploy-backup",
    "/web/node_modules",
    "/node_modules",
    "/.npm-cache",
    "/dist",
    "/web/issues",
    "/web/.tmp-build",
    "__pycache__",
    "*.pyc",
    "*.pyo",
    "*.log",
    "*.tgz",
]


def mirror_build_to_prod(build, prod, do_frontend=True):
    client = connect(build)
    try:
        ssh_key = build.get("sshKeyOnBuild", "/root/.ssh/xiaobu_build")
        excludes = list(EXCLUDES_RSYNC)
        if not do_frontend:
            excludes.append("/web/dist")
        excl = " ".join(f"--exclude='{e}'" for e in excludes)
        script = f"""set -e
ssh -n -i {ssh_key} -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15 {prod['user']}@{prod['host']} 'mkdir -p "{prod["remoteDir"]}/.deploy-backup"' </dev/null
echo "== 打包机 -> 线上 rsync（web/ + api/ + 构建产物；保护 .env/.deploy-backup） =="
rsync -az --delete {excl} \\
  -e "ssh -i {ssh_key} -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15" \\
  "{build['remoteDir']}/" {prod['user']}@{prod['host']}:"{prod['remoteDir']}/" </dev/null
ssh -n -i {ssh_key} -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15 {prod['user']}@{prod['host']} \\
  'test -f "{prod["remoteDir"]}/web/dist/index.html" && test -f "{prod["remoteDir"]}/api/app/main.py" && echo "线上源码与前端产物已同步：$(ls "{prod["remoteDir"]}" | wc -l) 个顶层条目"' </dev/null
"""
        code, out, err = run_remote(client, script, timeout=1800)
        if code != 0:
            sys.exit(f"打包机 -> 线上 rsync 失败，exit={code}")
        if "线上源码与前端产物已同步" not in out:
            sys.exit("打包机 -> 线上 rsync 未确认到文件")
    finally:
        client.close()


# --------------------------------------------------------------------------
# 6. 线上切换双容器
# --------------------------------------------------------------------------
def cutover_prod(prod, ts):
    compose = resolve_compose(prod)
    client = connect(prod)
    try:
        remote_dir = prod["remoteDir"]
        service = prod.get("service", "eval-dashboard-api")
        worker = prod.get("workerService", "eval-dashboard-worker")
        cname = prod.get("containerName", service)
        wname = prod.get("workerContainerName", worker)
        health = prod["healthUrl"]
        script = f"""set -o pipefail
cd "{remote_dir}"
if [ ! -f .env ]; then echo "[FATAL] {remote_dir}/.env 缺失，拒绝切换"; exit 2; fi
mkdir -p .deploy-backup
cp -a .env .deploy-backup/env-{ts}.bak 2>/dev/null || true
chmod 600 .deploy-backup/env-{ts}.bak 2>/dev/null || true

rollback() {{
  echo "== 回滚旧容器 =="
  docker rm -f {cname} {wname} >/dev/null 2>&1 || true
  for c in {cname} {wname}; do
    if docker ps -a --format '{{{{.Names}}}}' | grep -qx "${{c}}-old"; then
      docker rename "${{c}}-old" "$c" >/dev/null 2>&1 || true
      docker start "$c" >/dev/null 2>&1 || true
    fi
  done
}}

for c in {cname} {wname}; do
  if docker ps -a --format '{{{{.Names}}}}' | grep -qx "$c"; then
    wd=$(docker inspect -f '{{{{index .Config.Labels "com.docker.compose.project.working_dir"}}}}' "$c" 2>/dev/null || true)
    if [ "$wd" != "{remote_dir}" ]; then
      echo "旧目录容器下线并暂存：$c -> $c-old"
      docker rm -f "$c-old" >/dev/null 2>&1 || true
      docker stop "$c" >/dev/null 2>&1 || true
      docker rename "$c" "$c-old"
    fi
  fi
done

echo "== 线上启动双容器（--no-build，使用刚传输的镜像） =="
if ! {compose} up -d --no-build --force-recreate {service} {worker} > /tmp/eval-dashboard-up.log 2>&1; then
  tail -30 /tmp/eval-dashboard-up.log
  rollback
  exit 1
fi
tail -10 /tmp/eval-dashboard-up.log

echo "== 等待 API 健康检查 =="
ok=0
for i in $(seq 1 45); do
  if curl -sf -m 3 {health} >/dev/null 2>&1; then ok=1; break; fi
  sleep 2
done
if [ "$ok" != "1" ]; then
  echo "API 健康检查超时，最近日志："
  {compose} logs --tail 60 {service} 2>&1 || true
  rollback
  exit 1
fi

echo "== 等待 Worker 健康 =="
wok=0
for i in $(seq 1 45); do
  st=$(docker inspect -f '{{{{.State.Health.Status}}}}' {wname} 2>/dev/null || echo unknown)
  if [ "$st" = "healthy" ]; then wok=1; break; fi
  sleep 2
done
if [ "$wok" != "1" ]; then
  echo "Worker 健康检查超时（state=$st），最近日志："
  {compose} logs --tail 60 {worker} 2>&1 || true
  rollback
  exit 1
fi

docker rm -f {cname}-old {wname}-old >/dev/null 2>&1 || true
docker inspect -f 'API_IMAGE_ID={{{{.Image}}}}' {cname}
docker inspect -f 'WORKER_IMAGE_ID={{{{.Image}}}}' {wname}
curl -s -m 5 {health}; echo
"""
        code, out, err = run_remote(client, script, timeout=900)
        if code != 0:
            sys.exit(f"线上切换失败，exit={code}")
    finally:
        client.close()


# --------------------------------------------------------------------------
# 7. Nginx 配置同步（data 站点 + api 统计接口分流 include）
# --------------------------------------------------------------------------
def install_nginx(prod, ts):
    client = connect(prod)
    try:
        api_conf = prod["apiServerConf"]
        include_line = prod["apiInclude"]
        anchor = prod["apiAnchor"]
        uploads = []
        for item in prod["nginxFiles"]:
            local = ROOT / item["local"]
            if not local.is_file():
                sys.exit(f"找不到本地 nginx 配置：{local}")
            tmp = upload(client, local.read_bytes(), f"eval-nginx-{local.name}.{ts}")
            uploads.append((tmp, item["dest"]))

        cmds = [f'set -e']
        for tmp, dest in uploads:
            cmds.append(
                f"""mkdir -p "$(dirname "{dest}")"
if [ -f "{dest}" ]; then
  cp -a "{dest}" "{dest}.deploy-bak-{ts}"
  if cmp -s "{tmp}" "{dest}"; then
    echo "nginx 配置无变化：{dest}"
    rm -f "{tmp}"
  else
    cp -f "{tmp}" "{dest}"
    rm -f "{tmp}"
    echo "nginx 配置已更新：{dest}"
  fi
else
  cp -f "{tmp}" "{dest}"
  rm -f "{tmp}"
  echo "nginx 配置已安装：{dest}"
fi"""
            )

        # 在 api.21weixiao.com server 块中确保 include 行存在
        cmds.append(
            f"""cp -a "{api_conf}" "{api_conf}.deploy-bak-{ts}"
if grep -Fq '{include_line}' "{api_conf}"; then
  echo "api server include 已存在"
else
  python3 - <<'PY'
from pathlib import Path
p = Path({api_conf!r})
text = p.read_text(encoding="utf-8")
line = {include_line!r}
anchor = {anchor!r}
if line not in text:
    idx = text.find(anchor)
    if idx < 0:
        raise SystemExit("找不到 nginx 插入锚点：" + anchor)
    # 找到锚点所在行的行首
    line_start = text.rfind("\\n", 0, idx) + 1
    text = text[:line_start] + "    " + line + "\\n" + text[line_start:]
    p.write_text(text, encoding="utf-8")
    print("已写入 api include：" + line)
PY
fi
echo "== nginx -t =="
nginx -t 2>&1
systemctl reload nginx
echo "nginx reloaded"
"""
        )
        code, out, err = run_remote(client, "\n".join(cmds))
        if code != 0:
            sys.exit(f"nginx 配置同步失败，exit={code}")
    finally:
        client.close()


def rollback_nginx(prod, ts):
    client = connect(prod)
    try:
        api_conf = prod["apiServerConf"]
        cmds = ["set -e"]
        for item in prod["nginxFiles"]:
            dest = item["dest"]
            cmds.append(
                f"""if [ -f "{dest}.deploy-bak-{ts}" ]; then
  cp -f "{dest}.deploy-bak-{ts}" "{dest}"
  echo "恢复 nginx：{dest}"
elif [ -f "{dest}" ]; then
  rm -f "{dest}"
  echo "移除新增 nginx：{dest}"
fi"""
            )
        cmds.append(
            f"""if [ -f "{api_conf}.deploy-bak-{ts}" ]; then
  cp -f "{api_conf}.deploy-bak-{ts}" "{api_conf}"
  echo "恢复 nginx：{api_conf}"
fi
nginx -t 2>&1 && systemctl reload nginx
echo "nginx 已回滚并重载"
"""
        )
        code, out, err = run_remote(client, "\n".join(cmds))
        if code != 0:
            print(f"[警告] nginx 回滚失败，exit={code}：{err[:500]}", flush=True)
    finally:
        client.close()


def rollback_dist(prod, ts):
    client = connect(prod)
    try:
        remote_dir = prod["remoteDir"]
        script = f"""set -e
cd "{remote_dir}"
if [ -f ".deploy-backup/web-dist-{ts}.tgz" ]; then
  rm -rf web/dist.rollback
  mkdir -p web/dist.rollback
  tar -xzf ".deploy-backup/web-dist-{ts}.tgz" -C web/dist.rollback
  rm -rf web/dist.old
  mv web/dist web/dist.old 2>/dev/null || true
  mv web/dist.rollback web/dist
  rm -rf web/dist.old
  echo "已回滚 web/dist"
fi
"""
        code, out, err = run_remote(client, script, timeout=300)
        if code != 0:
            print(f"[警告] dist 回滚失败，exit={code}", flush=True)
    finally:
        client.close()


# --------------------------------------------------------------------------
# 8. 线上验证
# --------------------------------------------------------------------------
def verify_prod(prod, expected_image_id=None):
    compose = resolve_compose(prod)
    client = connect(prod)
    try:
        resolve = prod.get("verifyResolve", "").strip()
        resolve_arg = f"--resolve data.21weixiao.com:443:{resolve} --resolve api.21weixiao.com:443:{resolve}" if resolve else ""
        title = prod.get("expectedTitle", "")
        cname = prod.get("containerName", "eval-dashboard-api")
        wname = prod.get("workerContainerName", "eval-dashboard-worker")
        api_paths = prod.get("verifyApiPaths", [])

        script = f"""set -o pipefail
cd "{prod['remoteDir']}"
echo "== 容器状态 =="
{compose} ps
echo "== 镜像 ID =="
docker inspect {cname} --format 'API_IMAGE_ID={{{{.Image}}}} STATUS={{{{.State.Status}}}} HEALTH={{{{if .State.Health}}}}{{{{.State.Health.Status}}}}{{{{end}}}}'
docker inspect {wname} --format 'WORKER_IMAGE_ID={{{{.Image}}}} STATUS={{{{.State.Status}}}} HEALTH={{{{if .State.Health}}}}{{{{.State.Health.Status}}}}{{{{end}}}}'
echo "== 本地健康检查 =="
curl -sf -m 5 {prod['healthUrl']}; echo
echo "== 本地统计接口（应返回 code=200） =="
curl -s -m 20 'http://127.0.0.1:8100/organ/statistics/funnel/open' | head -c 160; echo
curl -s -m 20 'http://127.0.0.1:8100/system/activity/stat/summary/open' | head -c 120; echo
echo "== 公网首页标题（强制解析目标机） =="
curl -s -m 15 {resolve_arg} {prod['publicUrl']} | grep -oE '<title>[^<]*</title>' | head -1 || true
echo "== 公网首页资源可达性 =="
for a in $(curl -s -m 15 {resolve_arg} {prod['publicUrl']} | grep -oE './assets/[A-Za-z0-9_.-]+\\.(js|css)' | sort -u); do
  path="${{a#.}}"
  code=$(curl -s -o /dev/null -w '%{{http_code}}' -m 20 {resolve_arg} "{prod['publicUrl'].rstrip('/')}$path")
  echo "ASSET $path $code"
done
echo "== data 域名同源统计接口 =="
curl -s -m 20 {resolve_arg} "{prod['publicUrl'].rstrip('/')}/api/system/organ/statistics/funnel/open" | head -c 160; echo
echo "== api 域名统计分流（应返回 code=200） =="
"""
        for p in api_paths:
            script += f"printf 'API_PATH {p} => '; curl -s -m 20 {resolve_arg} '{prod['apiPublicUrl'].rstrip('/')}{p}' | head -c 140; echo\n"
        code, out, err = run_remote(client, script, timeout=300)
        if code != 0:
            sys.exit(f"线上验证脚本执行失败，exit={code}")

        # 校验镜像 ID
        if expected_image_id:
            ids = []
            for line in out.splitlines():
                if line.startswith("API_IMAGE_ID=") or line.startswith("WORKER_IMAGE_ID="):
                    ids.append(line.split("ID=", 1)[1].split()[0].strip())
            if not ids or not all(i == expected_image_id for i in ids):
                sys.exit(f"线上运行镜像 {[i[:19] for i in ids]} != 打包机镜像 {expected_image_id[:19]}")
            print(f"[一致] 线上双容器镜像 = 打包机镜像 {expected_image_id[:19]}", flush=True)

        if title and title not in out:
            sys.exit(f"线上首页未发现预期标题「{title}」")

        # 校验资源全部 200
        asset_lines = [l for l in out.splitlines() if l.startswith("ASSET ")]
        bad_assets = [l for l in asset_lines if not l.endswith(" 200")]
        if not asset_lines or bad_assets:
            sys.exit(f"首页静态资源校验失败：{bad_assets or '未解析到资源'}")

        # 校验本地与公网接口返回 code 200
        bad_api = []
        for line in out.splitlines():
            if line.startswith("API_PATH ") or line.startswith("=本地") or line.startswith("本地"):
                pass
        api_lines = []
        capture = False
        for line in out.splitlines():
            if "本地统计接口" in line or "api 域名统计分流" in line or "data 域名同源统计接口" in line:
                capture = True
                continue
            if line.startswith("=="):
                capture = False
                continue
            if capture and ("code" in line or "PATH " in line):
                api_lines.append(line)
        for line in api_lines:
            if '"code":200' not in line and '"code": 200' not in line:
                bad_api.append(line)
        if bad_api:
            sys.exit("线上统计接口返回异常：\n" + "\n".join(bad_api[:6]))
        print(f"[通过] 验证完成：容器健康、镜像一致、首页资源 {len(asset_lines)} 项、接口全部 200", flush=True)
    finally:
        client.close()


def ship_with_verify(build, prod, ts, do_frontend=True, do_backend=True, do_nginx=True):
    nginx_touched = False
    dist_touched = False
    try:
        prepare_prod(prod, ts)
        expected = ship_image(build, prod) if do_backend else None
        if do_frontend:
            dist_touched = True
        mirror_build_to_prod(build, prod, do_frontend=do_frontend)
        if do_backend:
            cutover_prod(prod, ts)
        else:
            print("== 跳过容器重启（仅前端/静态资源改动，零中断切换） ==", flush=True)
        if do_nginx:
            nginx_touched = True
            install_nginx(prod, ts)
        else:
            print("== 跳过 Nginx 配置同步（无变更） ==", flush=True)
        verify_prod(prod, expected)
    except SystemExit as exc:
        print(f"[回滚] 发布/验证失败：{exc}", flush=True)
        try:
            if nginx_touched:
                rollback_nginx(prod, ts)
            if dist_touched:
                rollback_dist(prod, ts)
        finally:
            raise
    except Exception as exc:
        print(f"[回滚] 发布/验证异常：{exc}", flush=True)
        try:
            if nginx_touched:
                rollback_nginx(prod, ts)
            if dist_touched:
                rollback_dist(prod, ts)
        finally:
            raise


def show_status(prod):
    compose = resolve_compose(prod)
    client = connect(prod)
    try:
        script = f"""cd "{prod['remoteDir']}" 2>/dev/null || exit 0
echo "== 目录 =="; pwd; ls -la | head -20
echo "== 容器 =="
{compose} ps 2>/dev/null || docker ps -a --format 'table {{{{.Names}}}}\\t{{{{.Image}}}}\\t{{{{.Status}}}}' | grep -E 'eval-dashboard|NAMES'
echo "== 镜像 =="
docker images --format '{{{{.Repository}}}}:{{{{.Tag}}}} {{{{.ID}}}} {{{{.Size}}}}' | grep -E 'eval-dashboard|REPOSITORY' || true
echo "== 健康 =="
curl -s -m 5 {prod['healthUrl']}; echo
curl -s -m 10 http://127.0.0.1:8100/organ/statistics/funnel/open | head -c 160; echo
"""
        code, out, err = run_remote(client, script)
        if err.strip():
            print("[stderr]", err.strip()[:800])
    finally:
        client.close()


def show_logs(prod, n=80):
    compose = resolve_compose(prod)
    client = connect(prod)
    try:
        script = f'cd "{prod["remoteDir"]}" && {compose} logs --tail={int(n)} {prod.get("service", "eval-dashboard-api")} 2>&1\n'
        _, out, err = run_remote(client, script)
        if err.strip():
            print("[stderr]", err.strip()[:800])
    finally:
        client.close()


def main():
    ap = argparse.ArgumentParser(description="evaluate-dashboard 两段式发布（本机跳板 -> 打包机 -> 线上）")
    ap.add_argument("--dry-run", action="store_true", help="只列出本机要同步的源码文件与自动识别的发布范围")
    ap.add_argument("--mode", choices=["auto", "frontend", "backend", "all"], default="auto", help="发布范围（默认 auto 自动按改动判断）")
    ap.add_argument("--only", choices=["sync", "build", "ship"], help="只执行到某一段")
    ap.add_argument("--skip-build", action="store_true", help="复用打包机已有镜像/前端产物")
    ap.add_argument("--verify-only", action="store_true", help="只做线上验证")
    ap.add_argument("--status", action="store_true", help="查看线上容器与目录状态")
    ap.add_argument("--logs", type=int, metavar="N", help="查看线上 api 最近 N 行日志")
    args = ap.parse_args()

    build, prod = load_configs()

    if args.status:
        show_status(prod)
        return
    if args.logs is not None:
        show_logs(prod, args.logs)
        return

    files = collect_files(build)
    hashes = compute_part_hashes(files)
    do_fe, do_be, do_ng = resolve_deploy_plan(args.mode, hashes)
    scope_parts = [name for name, flag in (("frontend", do_fe), ("backend", do_be), ("nginx", do_ng)) if flag]
    mode_desc = "+".join(scope_parts) if scope_parts else "none"
    print(f"[清单] {len(files)} 个源码文件", flush=True)
    print(
        f"[计划] mode={args.mode} -> 实际发布范围: {mode_desc} (frontend={do_fe}, backend={do_be}, nginx={do_ng})",
        flush=True,
    )
    print(
        f"[路径] 本机(跳板,不打包) -> 打包机 {build['user']}@{build['host']}:{build['remoteDir']} "
        f"-> 线上 {prod['user']}@{prod['host']}:{prod['remoteDir']}",
        flush=True,
    )
    if args.dry_run:
        return

    ts = time.strftime("%Y%m%d-%H%M%S")

    if args.verify_only:
        verify_prod(prod)
        return

    if not do_fe and not do_be and not do_ng:
        print("[跳过] 前后端与 Nginx 均无变更，无需发布（如需强制发布请加 --mode all）", flush=True)
        return

    if args.only != "ship":
        print("\n[1/7] 本机 -> 打包机 源码同步（web/ + api/ 同目录）", flush=True)
        sync_to_build(build, files, ts)
        if args.only == "sync":
            print("[完成] 已同步到打包机（未构建）", flush=True)
            return

    if args.only == "build":
        print(f"\n[2/7] 打包机构建（{mode_desc}）", flush=True)
        build_all(build, do_frontend=do_fe, do_backend=do_be)
        print("[完成] 打包机构建完成", flush=True)
        return

    if args.only == "ship":
        print("\n[2/7] 复用打包机已有镜像与前端产物（--only ship）", flush=True)
    elif args.skip_build:
        print("\n[2/7] 跳过构建，复用打包机已有镜像与前端产物", flush=True)
    else:
        print(f"\n[2/7] 打包机构建（{mode_desc}）", flush=True)
        build_all(build, do_frontend=do_fe, do_backend=do_be)

    print("\n[3/7] 线上目录初始化 / .env 与旧 dist 备份", flush=True)
    if do_be:
        print("\n[4/7] 镜像传输 打包机 -> 线上", flush=True)
    else:
        print("\n[4/7] 跳过镜像传输（无后端改动）", flush=True)
    print("\n[5/7] 源码与构建产物同步 打包机 -> 线上", flush=True)
    if do_be:
        print("\n[6/7] 线上切换双容器 + nginx 分流", flush=True)
    else:
        print("\n[6/7] 仅更新前端静态产物（零容器重启）", flush=True)
    print("\n[7/7] 线上验证（失败自动回滚）", flush=True)
    ship_with_verify(build, prod, ts, do_frontend=do_fe, do_backend=do_be, do_nginx=do_ng)
    save_deploy_state(hashes, mode_desc)
    print(f"\n[完成] 发布成功（{mode_desc}）：https://data.21weixiao.com/", flush=True)


if __name__ == "__main__":
    main()
