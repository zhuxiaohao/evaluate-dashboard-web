"""独立账号系统与菜单权限管理服务：基于 RW_DB MySQL + Redis。"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
from datetime import datetime
from typing import Any

from fastapi import HTTPException

from .. import db

logger = logging.getLogger("eval_dashboard.dashboard_auth")

TOKEN_TTL_SECONDS = 86400
LOGIN_FAIL_TTL_SECONDS = 900
LOGIN_FAIL_LIMIT = 5
LOGIN_USER_FAIL_LIMIT = 15
SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32

USERNAME_RE = re.compile(r"^[A-Za-z0-9._@-]{3,64}$")

MENU_CATALOG: list[dict[str, Any]] = [
    {
        "key": "overviewGroup",
        "title": "全局概览",
        "items": [
            {"key": "overview", "label": "运营总览", "description": "全盘核心指标、四大模块概况、趋势与生命周期漏斗"},
            {"key": "compare", "label": "周期数据对比", "description": "全模块同比、环比与自定义周期对比"},
        ],
    },
    {
        "key": "modulesGroup",
        "title": "核心模块使用分析",
        "items": [
            {"key": "content", "label": "四模块全景分析", "description": "童影拾光/观察记录/成长档案学期覆盖与分园四模块产出对比（智慧教学已独立下钻）"},
            {"key": "zhjx", "label": "智慧教学分析", "description": "智慧教学课程/主题/活动下钻、热榜与六维能力雷达"},
            {"key": "crossModule", "label": "四模块交叉渗透", "description": "4×4 共现渗透矩阵、模块数量分布与精准推广名单"},
            {"key": "featureHot", "label": "功能热度榜", "description": "模块与页面访问热度排行及低频功能诊断"},
        ],
    },
    {
        "key": "usersGroup",
        "title": "用户与家校参与",
        "items": [
            {"key": "activity", "label": "用户活跃与留存", "description": "日活/月活 (DAU/MAU)、留存率、分时活跃与实时在线"},
            {"key": "gardenLogin", "label": "园所登录与活跃", "description": "各园所教师与家长活跃覆盖、人天与脱敏名单"},
            {"key": "parent", "label": "家长参与分析", "description": "家长绑定率、可见记录、成长档案与分享"},
        ],
    },
    {
        "key": "gardensGroup",
        "title": "园所与区域诊断",
        "items": [
            {"key": "region", "label": "区域分析", "description": "省市区域运营表现排行、地图热力与下钻筛选"},
            {"key": "detail", "label": "园所明细台账", "description": "逐园核对健康分、登录与四模块产出"},
            {"key": "risk", "label": "风险预警与诊断", "description": "C/D 预警、健康象限诊断、健康分变动与推送规则"},
            {"key": "onboarding", "label": "新园冷启动", "description": "新开通园所 30 天激活里程碑、留存对比与停滞预警"},
            {"key": "ownerBoard", "label": "运营负责人看板", "description": "负责人名下园所健康分层、四模块产出与 D 级跟进覆盖"},
        ],
    },
    {
        "key": "systemGroup",
        "title": "大屏与系统管理",
        "items": [
            {"key": "screen", "label": "运营大屏", "description": "全屏深色投屏查看全盘运营态势"},
            {"key": "ops", "label": "数据同步与运维", "description": "日汇总同步状态、手动补算、时效与采集健康"},
            {"key": "userManage", "label": "账号与权限管理", "description": "开通独立账号、启停状态管理与分组菜单权限配置"},
        ],
    },
]

ALL_MENU_KEYS: list[str] = [
    item["key"] for group in MENU_CATALOG for item in group["items"]
]
VALID_MENU_SET: set[str] = set(ALL_MENU_KEYS)

ROLE_DEFAULT_MENUS: dict[str, list[str]] = {
    "SUPER_ADMIN": list(ALL_MENU_KEYS),
    "ADMIN": list(ALL_MENU_KEYS),
    "OPERATOR": [k for k in ALL_MENU_KEYS if k not in ("ops", "userManage")],
    "VIEWER": ["overview", "compare", "content", "region", "screen"],
    "PRINCIPAL": [],
}

VALID_ROLES: set[str] = set(ROLE_DEFAULT_MENUS.keys())
ROLE_ID_MAP: dict[str, int] = {
    "SUPER_ADMIN": 1,
    "ADMIN": 1,
    "OPERATOR": 10,
    "VIEWER": 3,
    "PRINCIPAL": 2,
}

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS stats_dashboard_user (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT '主键ID',
  username VARCHAR(64) NOT NULL COMMENT '登录账号（唯一）',
  password_hash VARCHAR(255) NOT NULL COMMENT 'scrypt加盐密码哈希',
  display_name VARCHAR(64) NOT NULL COMMENT '姓名/显示名称',
  role VARCHAR(32) NOT NULL DEFAULT 'OPERATOR' COMMENT '角色: SUPER_ADMIN/ADMIN/OPERATOR/VIEWER/PRINCIPAL',
  status TINYINT NOT NULL DEFAULT 1 COMMENT '状态: 1启用 0禁用',
  menu_permissions TEXT NOT NULL COMMENT 'JSON数组: 授权的ViewMode列表',
  organ_id BIGINT NULL COMMENT '可选: 园长角色绑定机构ID',
  garden_id BIGINT NULL COMMENT '可选: 园长角色绑定园所ID',
  remark VARCHAR(255) NOT NULL DEFAULT '' COMMENT '备注说明',
  must_change_password TINYINT NOT NULL DEFAULT 0 COMMENT '1表示首次登录强制改密',
  last_login_at DATETIME NULL COMMENT '最后登录时间',
  last_login_ip VARCHAR(64) NULL COMMENT '最后登录IP',
  created_by VARCHAR(64) NOT NULL DEFAULT '' COMMENT '创建人账号',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_dashboard_user_username (username),
  KEY idx_dashboard_user_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='智慧教育数据看板独立账号与菜单权限表'
"""


def _token_redis_key(token: str) -> str:
    digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
    return f"dashboard:auth:token:{digest}"


def _user_tokens_key(user_id: int) -> str:
    return f"dashboard:auth:user_tokens:{user_id}"


def _fail_key(username: str, client_ip: str) -> str:
    safe_user = (username or "").strip().lower()
    safe_ip = (client_ip or "unknown").strip()
    return f"dashboard:auth:fail:{safe_user}:{safe_ip}"


def _fail_user_key(username: str) -> str:
    safe_user = (username or "").strip().lower()
    return f"dashboard:auth:fail_user:{safe_user}"


def _ensure_super_admin_actor(actor_role: str, target_role: str, next_role: str | None = None) -> None:
    if actor_role == "SUPER_ADMIN":
        return
    if target_role == "SUPER_ADMIN" or next_role == "SUPER_ADMIN":
        raise HTTPException(status_code=403, detail="仅超级管理员可操作超级管理员账号")


def validate_password_strength(raw: str) -> None:
    if not isinstance(raw, str) or len(raw) < 8 or len(raw) > 64:
        raise HTTPException(status_code=400, detail="密码长度须为 8~64 位")
    if not re.search(r"[A-Za-z]", raw) or not re.search(r"\d", raw):
        raise HTTPException(status_code=400, detail="密码须同时包含字母和数字")


def hash_password(raw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(
        raw.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    dk_b64 = base64.b64encode(dk).decode("ascii")
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt_b64}${dk_b64}"


def verify_password(raw: str, stored: str) -> bool:
    if not raw or not stored:
        return False
    try:
        parts = stored.split("$")
        if len(parts) != 6 or parts[0] != "scrypt":
            return False
        n, r, p = int(parts[1]), int(parts[2]), int(parts[3])
        salt = base64.b64decode(parts[4].encode("ascii"))
        expected = base64.b64decode(parts[5].encode("ascii"))
        actual = hashlib.scrypt(
            raw.encode("utf-8"),
            salt=salt,
            n=n,
            r=r,
            p=p,
            dklen=len(expected),
        )
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def normalize_menu_permissions(role: str, raw_perms: Any) -> list[str]:
    if role == "SUPER_ADMIN":
        return list(ALL_MENU_KEYS)
    if raw_perms is None:
        return list(ROLE_DEFAULT_MENUS.get(role, []))
    if not isinstance(raw_perms, list):
        raise HTTPException(status_code=400, detail="menuPermissions 必须为字符串数组")
    cleaned: list[str] = []
    seen: set[str] = set()
    for item in raw_perms:
        if not isinstance(item, str) or item not in VALID_MENU_SET:
            raise HTTPException(status_code=400, detail=f"包含非法的菜单权限键: {item}")
        if item not in seen:
            seen.add(item)
            cleaned.append(item)
    return cleaned


def parse_permissions_json(raw: Any, role: str) -> list[str]:
    if role == "SUPER_ADMIN":
        return list(ALL_MENU_KEYS)
    if isinstance(raw, list):
        return [k for k in raw if isinstance(k, str) and k in VALID_MENU_SET]
    if isinstance(raw, str) and raw.strip():
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, list):
                return [k for k in parsed if isinstance(k, str) and k in VALID_MENU_SET]
        except ValueError:
            pass
    return []


def format_user_row(row: dict[str, Any]) -> dict[str, Any]:
    role = str(row.get("role") or "OPERATOR")
    perms = parse_permissions_json(row.get("menu_permissions"), role)
    return {
        "id": int(row["id"]),
        "username": str(row.get("username") or ""),
        "displayName": str(row.get("display_name") or ""),
        "role": role,
        "status": int(row.get("status") if row.get("status") is not None else 1),
        "menuPermissions": perms,
        "organId": int(row["organ_id"]) if row.get("organ_id") is not None else None,
        "gardenId": int(row["garden_id"]) if row.get("garden_id") is not None else None,
        "remark": str(row.get("remark") or ""),
        "mustChangePassword": bool(row.get("must_change_password")),
        "lastLoginAt": row.get("last_login_at"),
        "lastLoginIp": row.get("last_login_ip"),
        "createdBy": str(row.get("created_by") or ""),
        "createdAt": row.get("created_at"),
        "updatedAt": row.get("updated_at"),
    }


def build_session_user(user_vo: dict[str, Any]) -> dict[str, Any]:
    """构造与现有 auth.py / apply_data_scope 兼容的会话对象。"""
    role = user_vo["role"]
    rid = ROLE_ID_MAP.get(role, 3)
    organ_id = user_vo.get("organId")
    garden_id = user_vo.get("gardenId")
    return {
        "source": "dashboard",
        "id": user_vo["id"],
        "username": user_vo["username"],
        "displayName": user_vo["displayName"],
        "role": role,
        "status": user_vo["status"],
        "menuPermissions": list(user_vo["menuPermissions"]),
        "mustChangePassword": bool(user_vo.get("mustChangePassword")),
        "organId": organ_id,
        "gardenId": garden_id,
        "guest": False,
        "userInfo": {
            "userId": user_vo["id"],
            "userName": user_vo["username"],
            "nickName": user_vo["displayName"],
        },
        "currentUseRole": {"roleId": rid, "roleCode": role},
        "organInfo": {"organId": organ_id} if organ_id is not None else {},
        "gardenInfoList": [{"gardenId": garden_id}] if garden_id is not None else [],
    }


def _get_redis():
    from ..auth import get_redis

    return get_redis()


def issue_session(user_vo: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    token = secrets.token_urlsafe(32)
    session_user = build_session_user(user_vo)
    r = _get_redis()
    tkey = _token_redis_key(token)
    ukey = _user_tokens_key(user_vo["id"])
    r.setex(tkey, TOKEN_TTL_SECONDS, json.dumps(session_user, ensure_ascii=False, default=str))
    r.sadd(ukey, tkey)
    r.expire(ukey, TOKEN_TTL_SECONDS + 3600)
    return token, session_user


def read_session(token: str) -> dict[str, Any] | None:
    if not token:
        return None
    try:
        raw = _get_redis().get(_token_redis_key(token))
        if not raw:
            return None
        data = json.loads(raw)
        if isinstance(data, dict) and data.get("source") == "dashboard":
            return data
        return None
    except Exception as exc:
        logger.warning("Read dashboard session failed: %s", exc)
        return None


def revoke_token(token: str, grace_seconds: int = 0) -> None:
    if not token:
        return
    try:
        r = _get_redis()
        tkey = _token_redis_key(token)
        if grace_seconds > 0:
            if not r.exists(tkey):
                return
            current_ttl = r.ttl(tkey) if hasattr(r, "ttl") else -1
            if current_ttl < 0 or current_ttl > int(grace_seconds):
                r.expire(tkey, int(grace_seconds))
            return
        raw = r.get(tkey)
        r.delete(tkey)
        if raw:
            data = json.loads(raw)
            uid = data.get("id")
            if uid is not None:
                r.srem(_user_tokens_key(int(uid)), tkey)
    except Exception as exc:
        logger.warning("Revoke dashboard token failed: %s", exc)


def revoke_user_sessions(user_id: int, *, keep_token: str | None = None) -> None:
    try:
        r = _get_redis()
        ukey = _user_tokens_key(user_id)
        keep_key = _token_redis_key(keep_token) if keep_token else None
        members = r.smembers(ukey) or set()
        targets = [tkey for tkey in members if not (keep_key and tkey == keep_key)]
        if not targets:
            return
        if hasattr(r, "pipeline"):
            pipe = r.pipeline(transaction=False)
            for tkey in targets:
                pipe.delete(tkey)
                pipe.srem(ukey, tkey)
            pipe.execute()
        else:
            for tkey in targets:
                r.delete(tkey)
                r.srem(ukey, tkey)
    except Exception as exc:
        logger.warning("Revoke user sessions failed for user_id=%s: %s", user_id, exc)


def refresh_user_sessions(user_vo: dict[str, Any]) -> None:
    try:
        r = _get_redis()
        ukey = _user_tokens_key(user_vo["id"])
        members = list(r.smembers(ukey) or set())
        if not members:
            return
        payload = json.dumps(build_session_user(user_vo), ensure_ascii=False, default=str)
        if hasattr(r, "pipeline"):
            pipe = r.pipeline(transaction=False)
            for tkey in members:
                pipe.ttl(tkey)
            ttls = pipe.execute()
            write_pipe = r.pipeline(transaction=False)
            for tkey, ttl in zip(members, ttls):
                if ttl and ttl > 0:
                    write_pipe.setex(tkey, int(ttl), payload)
                else:
                    write_pipe.srem(ukey, tkey)
            write_pipe.execute()
        else:
            for tkey in members:
                ttl = r.ttl(tkey)
                if ttl and ttl > 0:
                    r.setex(tkey, int(ttl), payload)
                else:
                    r.srem(ukey, tkey)
    except Exception as exc:
        logger.warning("Refresh user sessions failed for user_id=%s: %s", user_vo["id"], exc)


def _check_login_locked(username: str, client_ip: str) -> None:
    try:
        r = _get_redis()
        ip_cnt = int(r.get(_fail_key(username, client_ip)) or 0)
        if ip_cnt >= LOGIN_FAIL_LIMIT:
            raise HTTPException(status_code=429, detail="密码错误次数过多，请 15 分钟后再试")
        user_cnt = int(r.get(_fail_user_key(username)) or 0)
        if user_cnt >= LOGIN_USER_FAIL_LIMIT:
            raise HTTPException(status_code=429, detail="该账号密码错误次数过多，请 15 分钟后再试")
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Check login lock failed: %s", exc)


def _safe_fail_subject(username: str) -> str:
    clean = (username or "").strip().lower()[:64]
    return hashlib.sha256(clean.encode("utf-8")).hexdigest()[:24]


_LUA_INCR_EXPIRE = """
local c = redis.call('INCR', KEYS[1])
if c == 1 then
    redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return c
"""


def _parse_optional_int(value: Any, field_name: str) -> int | None:
    if value in (None, ""):
        return None
    if isinstance(value, bool):
        raise HTTPException(status_code=400, detail=f"{field_name} 必须是整数")
    try:
        return int(value)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"{field_name} 必须是整数") from exc


def _incr_with_ttl(r: Any, key: str, ttl: int) -> None:
    if hasattr(r, "eval"):
        r.eval(_LUA_INCR_EXPIRE, 1, key, ttl)
        return
    cnt = r.incr(key)
    if cnt == 1:
        r.expire(key, ttl)


def _record_login_failure(username: str, client_ip: str) -> None:
    try:
        r = _get_redis()
        _incr_with_ttl(r, _fail_key(username, client_ip), LOGIN_FAIL_TTL_SECONDS)
        _incr_with_ttl(r, _fail_user_key(username), LOGIN_FAIL_TTL_SECONDS)
    except Exception as exc:
        logger.warning("Record login failure failed: %s", exc)


def _clear_login_failures(username: str, client_ip: str) -> None:
    try:
        r = _get_redis()
        r.delete(_fail_key(username, client_ip))
        r.delete(_fail_user_key(username))
    except Exception:
        pass


def init_user_table_and_seed() -> None:
    """应用启动时幂等创建用户表并在空表时初始化默认超级管理员。"""
    db.execute(CREATE_TABLE_SQL, pool="rw")
    count = int(db.scalar("SELECT COUNT(*) FROM stats_dashboard_user", pool="rw", default=0) or 0)
    if count > 0:
        return
    init_user = os.environ.get("DASHBOARD_INIT_ADMIN_USER", "admin").strip() or "admin"
    env_pass = os.environ.get("DASHBOARD_INIT_ADMIN_PASS", "").strip()
    app_env = os.environ.get("APP_ENV", "").strip().lower()
    if not env_pass:
        if app_env in ("prod", "production"):
            raise RuntimeError("生产环境必须配置 DASHBOARD_INIT_ADMIN_PASS")
        init_pass = secrets.token_urlsafe(18)
        must_change = 1
    else:
        init_pass = env_pass
        raw_must = os.environ.get("DASHBOARD_INIT_ADMIN_MUST_CHANGE", "").strip().lower()
        must_change = 1 if raw_must in ("1", "true", "yes", "on") else 0
    pw_hash = hash_password(init_pass)
    perms_json = json.dumps(ALL_MENU_KEYS, ensure_ascii=False)
    db.execute(
        """
        INSERT IGNORE INTO stats_dashboard_user
          (username, password_hash, display_name, role, status, menu_permissions, remark, must_change_password, created_by)
        VALUES (%s, %s, %s, 'SUPER_ADMIN', 1, %s, '系统初始化超级管理员', %s, 'system')
        """,
        (init_user, pw_hash, "超级管理员", perms_json, must_change),
        pool="rw",
    )
    if not env_pass:
        logger.warning(
            "Initialized default SUPER_ADMIN '%s' with random temporary password (must_change_password=1); please set DASHBOARD_INIT_ADMIN_PASS or reset password immediately.",
            init_user,
        )
    else:
        logger.info("Initialized SUPER_ADMIN '%s' from environment configuration.", init_user)


def get_user_row_by_id(user_id: int) -> dict[str, Any] | None:
    return db.query_one("SELECT * FROM stats_dashboard_user WHERE id = %s", (user_id,), pool="rw")


def get_user_row_by_username(username: str) -> dict[str, Any] | None:
    return db.query_one("SELECT * FROM stats_dashboard_user WHERE username = %s", (username,), pool="rw")


def _count_enabled_super_admins(exclude_user_id: int | None = None) -> int:
    if exclude_user_id is None:
        return int(
            db.scalar(
                "SELECT COUNT(*) FROM stats_dashboard_user WHERE role = 'SUPER_ADMIN' AND status = 1",
                pool="rw",
                default=0,
            )
            or 0
        )
    return int(
        db.scalar(
            "SELECT COUNT(*) FROM stats_dashboard_user WHERE role = 'SUPER_ADMIN' AND status = 1 AND id <> %s",
            (exclude_user_id,),
            pool="rw",
            default=0,
        )
        or 0
    )


def login_with_password(username: str, password: str, client_ip: str) -> dict[str, Any]:
    uname = (username or "").strip()
    if not uname or not password:
        raise HTTPException(status_code=400, detail="请输入账号和密码")
    _check_login_locked(uname, client_ip)
    row = get_user_row_by_username(uname)
    if not row or not verify_password(password, str(row.get("password_hash") or "")):
        _record_login_failure(uname, client_ip)
        raise HTTPException(status_code=401, detail="账号或密码错误")
    if int(row.get("status") if row.get("status") is not None else 0) != 1:
        raise HTTPException(status_code=403, detail="该账号已被禁用，请联系管理员")
    _clear_login_failures(uname, client_ip)
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    db.execute(
        "UPDATE stats_dashboard_user SET last_login_at = %s, last_login_ip = %s WHERE id = %s",
        (now_str, (client_ip or "")[:64], int(row["id"])),
        pool="rw",
    )
    row["last_login_at"] = now_str
    row["last_login_ip"] = (client_ip or "")[:64]
    user_vo = format_user_row(row)
    token, _ = issue_session(user_vo)
    return {"token": token, "expiresIn": TOKEN_TTL_SECONDS, "user": user_vo}


def change_own_password(user_id: int, old_password: str, new_password: str, current_token: str | None) -> dict[str, Any]:
    row = get_user_row_by_id(user_id)
    if not row:
        raise HTTPException(status_code=404, detail="账号不存在")
    if not verify_password(old_password, str(row.get("password_hash") or "")):
        raise HTTPException(status_code=400, detail="原密码不正确")
    validate_password_strength(new_password)
    if verify_password(new_password, str(row.get("password_hash") or "")):
        raise HTTPException(status_code=400, detail="新密码不能与原密码相同")
    db.execute(
        "UPDATE stats_dashboard_user SET password_hash = %s, must_change_password = 0 WHERE id = %s",
        (hash_password(new_password), user_id),
        pool="rw",
    )
    row["must_change_password"] = 0
    user_vo = format_user_row(row)
    revoke_user_sessions(user_id, keep_token=current_token)
    refresh_user_sessions(user_vo)
    return user_vo


def list_users(
    *,
    keyword: str = "",
    role: str = "",
    status: int | None = None,
    page_num: int = 1,
    page_size: int = 20,
) -> dict[str, Any]:
    where: list[str] = ["1=1"]
    args: list[Any] = []
    kw = (keyword or "").strip()
    if kw:
        where.append("(username LIKE %s OR display_name LIKE %s)")
        like = f"%{kw}%"
        args.extend([like, like])
    role_clean = (role or "").strip()
    if role_clean:
        where.append("role = %s")
        args.append(role_clean)
    if status in (0, 1):
        where.append("status = %s")
        args.append(status)
    where_sql = " AND ".join(where)
    total = int(db.scalar(f"SELECT COUNT(*) FROM stats_dashboard_user WHERE {where_sql}", tuple(args), pool="rw", default=0) or 0)
    summary_row = db.query_one(
        """
        SELECT
          COUNT(*) AS totalCount,
          SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS enabledCount,
          SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS disabledCount,
          SUM(CASE WHEN role IN ('SUPER_ADMIN', 'ADMIN') THEN 1 ELSE 0 END) AS adminCount
        FROM stats_dashboard_user
        """,
        pool="rw",
    ) or {}
    p_num = max(1, int(page_num or 1))
    p_size = min(100, max(1, int(page_size or 20)))
    offset = (p_num - 1) * p_size
    rows = db.query(
        f"SELECT * FROM stats_dashboard_user WHERE {where_sql} ORDER BY id DESC LIMIT %s OFFSET %s",
        tuple([*args, p_size, offset]),
        pool="rw",
    )
    return {
        "rows": [format_user_row(r) for r in rows],
        "total": total,
        "summary": {
            "totalCount": int(summary_row.get("totalCount") or 0),
            "enabledCount": int(summary_row.get("enabledCount") or 0),
            "disabledCount": int(summary_row.get("disabledCount") or 0),
            "adminCount": int(summary_row.get("adminCount") or 0),
        },
        "stats": {
            "total": int(summary_row.get("totalCount") or 0),
            "activeCount": int(summary_row.get("enabledCount") or 0),
            "disabledCount": int(summary_row.get("disabledCount") or 0),
            "adminCount": int(summary_row.get("adminCount") or 0),
        },
    }


def create_user(payload: dict[str, Any], operator_username: str, actor_role: str = "SUPER_ADMIN") -> dict[str, Any]:
    username = str(payload.get("username") or "").strip()
    if not USERNAME_RE.match(username):
        raise HTTPException(status_code=400, detail="登录账号格式不合法（3~64 位字母、数字或 . _ @ -）")
    password = str(payload.get("password") or "")
    validate_password_strength(password)
    display_name = str(payload.get("displayName") or "").strip()
    if not display_name:
        raise HTTPException(status_code=400, detail="请输入姓名/显示名称")
    role = str(payload.get("role") or "OPERATOR").strip()
    if role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail="非法的角色类型")
    _ensure_super_admin_actor(actor_role, role)
    if get_user_row_by_username(username):
        raise HTTPException(status_code=400, detail="该登录账号已存在")
    perms = normalize_menu_permissions(role, payload.get("menuPermissions"))
    organ_id = _parse_optional_int(payload.get("organId"), "机构 ID")
    garden_id = _parse_optional_int(payload.get("gardenId"), "园所 ID")
    remark = str(payload.get("remark") or "").strip()[:255]
    must_change = 1 if payload.get("mustChangePassword", False) else 0
    db.execute(
        """
        INSERT INTO stats_dashboard_user
          (username, password_hash, display_name, role, status, menu_permissions, organ_id, garden_id, remark, must_change_password, created_by)
        VALUES (%s, %s, %s, %s, 1, %s, %s, %s, %s, %s, %s)
        """,
        (
            username,
            hash_password(password),
            display_name[:64],
            role,
            json.dumps(perms, ensure_ascii=False),
            organ_id,
            garden_id,
            remark,
            must_change,
            operator_username[:64],
        ),
        pool="rw",
    )
    created = get_user_row_by_username(username)
    if not created:
        raise HTTPException(status_code=500, detail="创建账号后查询失败")
    return format_user_row(created)


def update_user_profile(
    user_id: int,
    payload: dict[str, Any],
    operator_id: int,
    actor_role: str = "SUPER_ADMIN",
) -> dict[str, Any]:
    row = get_user_row_by_id(user_id)
    if not row:
        raise HTTPException(status_code=404, detail="账号不存在")
    current_role = str(row.get("role") or "OPERATOR")
    next_role = str(payload.get("role") if payload.get("role") is not None else current_role).strip()
    if next_role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail="非法的角色类型")
    _ensure_super_admin_actor(actor_role, current_role, next_role)
    if current_role == "SUPER_ADMIN" and next_role != "SUPER_ADMIN":
        if int(row["id"]) == operator_id:
            raise HTTPException(status_code=400, detail="禁止降权当前登录账号本身")
        if _count_enabled_super_admins(exclude_user_id=user_id) == 0:
            raise HTTPException(status_code=400, detail="禁止降权最后一个启用态超级管理员")
    current_username = str(row.get("username") or "")
    next_username = str(payload.get("username") if payload.get("username") is not None else current_username).strip()
    if not USERNAME_RE.match(next_username):
        raise HTTPException(status_code=400, detail="登录账号格式不合法（3~64 位字母、数字或 . _ @ -）")
    if next_username != current_username:
        existing = get_user_row_by_username(next_username)
        if existing and int(existing["id"]) != user_id:
            raise HTTPException(status_code=400, detail="该登录账号已存在")
    display_name = str(payload.get("displayName") if payload.get("displayName") is not None else row.get("display_name") or "").strip()
    if not display_name:
        raise HTTPException(status_code=400, detail="请输入姓名/显示名称")
    remark = str(payload.get("remark") if payload.get("remark") is not None else row.get("remark") or "").strip()[:255]
    organ_id = _parse_optional_int(
        payload["organId"] if "organId" in payload else row.get("organ_id"), "机构 ID"
    )
    garden_id = _parse_optional_int(
        payload["gardenId"] if "gardenId" in payload else row.get("garden_id"), "园所 ID"
    )
    perms_sql = ""
    extra_args: list[Any] = []
    if next_role == "SUPER_ADMIN":
        perms_sql = ", menu_permissions = %s"
        extra_args.append(json.dumps(ALL_MENU_KEYS, ensure_ascii=False))
    db.execute(
        f"""
        UPDATE stats_dashboard_user
        SET username = %s, display_name = %s, role = %s, organ_id = %s, garden_id = %s, remark = %s{perms_sql}
        WHERE id = %s
        """,
        tuple(
            [
                next_username,
                display_name[:64],
                next_role,
                organ_id,
                garden_id,
                remark,
                *extra_args,
                user_id,
            ]
        ),
        pool="rw",
    )
    updated = format_user_row(get_user_row_by_id(user_id) or row)
    refresh_user_sessions(updated)
    return updated


def update_user_permissions(
    user_id: int,
    menu_permissions: Any,
    actor_role: str = "SUPER_ADMIN",
) -> dict[str, Any]:
    row = get_user_row_by_id(user_id)
    if not row:
        raise HTTPException(status_code=404, detail="账号不存在")
    role = str(row.get("role") or "OPERATOR")
    _ensure_super_admin_actor(actor_role, role)
    perms = normalize_menu_permissions(role, menu_permissions)
    db.execute(
        "UPDATE stats_dashboard_user SET menu_permissions = %s WHERE id = %s",
        (json.dumps(perms, ensure_ascii=False), user_id),
        pool="rw",
    )
    updated = format_user_row(get_user_row_by_id(user_id) or row)
    refresh_user_sessions(updated)
    return updated


def update_user_status(
    user_id: int,
    status: int,
    operator_id: int,
    actor_role: str = "SUPER_ADMIN",
) -> dict[str, Any]:
    if status not in (0, 1):
        raise HTTPException(status_code=400, detail="状态值仅支持 0 或 1")
    row = get_user_row_by_id(user_id)
    if not row:
        raise HTTPException(status_code=404, detail="账号不存在")
    _ensure_super_admin_actor(actor_role, str(row.get("role") or ""))
    if status == 0:
        if user_id == operator_id:
            raise HTTPException(status_code=400, detail="禁止禁用当前登录账号本身")
        if str(row.get("role") or "") == "SUPER_ADMIN" and _count_enabled_super_admins(exclude_user_id=user_id) == 0:
            raise HTTPException(status_code=400, detail="禁止禁用最后一个启用态超级管理员")
    db.execute("UPDATE stats_dashboard_user SET status = %s WHERE id = %s", (status, user_id), pool="rw")
    if status == 0:
        revoke_user_sessions(user_id)
    return format_user_row(get_user_row_by_id(user_id) or row)


def reset_user_password(
    user_id: int,
    new_password: str,
    must_change_password: bool = True,
    actor_role: str = "SUPER_ADMIN",
) -> dict[str, Any]:
    row = get_user_row_by_id(user_id)
    if not row:
        raise HTTPException(status_code=404, detail="账号不存在")
    _ensure_super_admin_actor(actor_role, str(row.get("role") or ""))
    validate_password_strength(new_password)
    db.execute(
        "UPDATE stats_dashboard_user SET password_hash = %s, must_change_password = %s WHERE id = %s",
        (hash_password(new_password), 1 if must_change_password else 0, user_id),
        pool="rw",
    )
    revoke_user_sessions(user_id)
    return format_user_row(get_user_row_by_id(user_id) or row)


def delete_user(user_id: int, operator_id: int, actor_role: str = "SUPER_ADMIN") -> None:
    row = get_user_row_by_id(user_id)
    if not row:
        raise HTTPException(status_code=404, detail="账号不存在")
    _ensure_super_admin_actor(actor_role, str(row.get("role") or ""))
    if user_id == operator_id:
        raise HTTPException(status_code=400, detail="禁止删除当前登录账号本身")
    if str(row.get("role") or "") == "SUPER_ADMIN" and _count_enabled_super_admins(exclude_user_id=user_id) == 0:
        raise HTTPException(status_code=400, detail="禁止删除最后一个启用态超级管理员")
    db.execute("DELETE FROM stats_dashboard_user WHERE id = %s", (user_id,), pool="rw")
    revoke_user_sessions(user_id)
