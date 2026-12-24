"""SSH known_hosts 指纹校验：通过 ssh-keyscan 与 Paramiko 实测主机密钥双向比对后再落盘，
避免 AutoAddPolicy 无校验放行（issues/125 Q-02）。"""
import base64
import os
import subprocess
import paramiko


def ensure_known_host(host: str, port: int = 22) -> None:
    path = os.path.expanduser("~/.ssh/known_hosts")
    host_keys = paramiko.HostKeys(path) if os.path.isfile(path) else paramiko.HostKeys()
    lookup_key = host if port == 22 else f"[{host}]:{port}"
    existing = host_keys.lookup(lookup_key)
    if existing:
        return

    try:
        scan = subprocess.run(
            ["ssh-keyscan", "-p", str(port), "-t", "rsa,ecdsa,ed25519", host],
            capture_output=True,
            text=True,
            timeout=20,
            check=False,
        )
    except (OSError, subprocess.SubprocessError) as exc:
        raise SystemExit(f"无法执行 ssh-keyscan 校验 {host}:{port} 主机指纹：{exc}")

    transport = paramiko.Transport((host, port))
    try:
        transport.start_client(timeout=15)
        remote_key = transport.get_remote_server_key()
    except Exception as exc:
        raise SystemExit(f"无法读取 {host}:{port} 的 SSH 主机密钥：{exc}")
    finally:
        transport.close()

    matched = None
    for line in scan.stdout.splitlines():
        parts = line.split()
        if len(parts) < 3:
            continue
        if parts[0] not in (host, f"[{host}]:{port}"):
            continue
        try:
            key_type = parts[1]
            candidate = paramiko.RSAKey(data=base64.b64decode(parts[2])) if key_type.startswith("ssh-rsa") else paramiko.ECDSAKey(data=base64.b64decode(parts[2])) if key_type.startswith("ecdsa") else paramiko.Ed25519Key(data=base64.b64decode(parts[2]))
        except Exception:
            # 某些密钥类型（如 sk-ssh-ed25519）Paramiko 不支持解析，忽略即可
            continue
        if key_type == remote_key.get_name() and candidate.asbytes() == remote_key.asbytes():
            matched = (key_type, candidate)
            break

    if not matched:
        raise SystemExit(f"SSH 主机指纹校验失败：{host}:{port} 的 ssh-keyscan 结果与实测密钥不一致")

    os.makedirs(os.path.dirname(path), exist_ok=True)
    host_keys.add(lookup_key, matched[0], matched[1])
    host_keys.save(path)
    print(f"[SSH] 已校验并登记 {host}:{port} 主机指纹（{matched[0]}）")
