"""环境变量配置：RO_DB 只读库 / RW_DB 可写库 / Redis / 鉴权 / 调度开关。"""
from __future__ import annotations

import os
from dataclasses import dataclass, field


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default)


def _env_int(name: str, default: int) -> int:
    try:
        return int(_env(name, str(default)))
    except ValueError:
        return default


def _env_bool(name: str, default: bool = False) -> bool:
    return _env(name, "1" if default else "0").strip().lower() in ("1", "true", "yes", "on")


@dataclass(frozen=True)
class DBConfig:
    host: str
    port: int
    user: str
    password: str
    database: str
    # 建议配额：workers * pool_size < RDS_max_connections * 0.7
    pool_size: int = 12
    charset: str = "utf8mb4"
    connect_timeout: int = 10
    read_timeout: int = 60

    @property
    def dsn(self) -> dict:
        return {
            "host": self.host,
            "port": self.port,
            "user": self.user,
            "password": self.password,
            "database": self.database,
            "charset": self.charset,
            "connect_timeout": self.connect_timeout,
            "read_timeout": self.read_timeout,
        }


@dataclass(frozen=True)
class Settings:
    ro_db: DBConfig
    rw_db: DBConfig
    redis_host: str
    redis_port: int
    redis_password: str
    redis_db: int
    redis_key_prefix: str
    auth_callback_url: str
    cors_origins: tuple[str, ...]
    run_scheduler: bool
    bind: str
    port: int
    cache_maxsize: int = 512
    cache_ttl_seconds: int = 60
    # 在线集合窗口（与 OnlinePresenceKeys.WINDOW_SECONDS 一致）
    online_window_seconds: int = 90
    enable_cache_warmup: bool = False
    cache_warmup_interval_seconds: int = 600
    alert_webhook_url: str = ""
    digest_webhook_url: str = ""
    digest_webhook_secret: str = ""
    digest_enabled: bool = False
    daily_risk_push_time: str = "09:00"
    weekly_digest_day_of_week: str = "mon"
    weekly_digest_time: str = "09:30"
    dashboard_public_url: str = "https://data.21weixiao.com"
    slow_sql_ms: int = 500
    enable_api_docs: bool = False
    rate_limit_enabled: bool = True
    rate_limit_export_per_min: int = 10
    rate_limit_admin_per_min: int = 5
    rate_limit_open_per_min: int = 60
    rate_limit_default_per_min: int = 180
    # 仅这些直连来源的 X-Real-IP / X-Forwarded-For 可被信任（防止伪造头绕过限流）
    trusted_proxies: tuple[str, ...] = ("127.0.0.1", "::1")
    # 旧宽表 -> 新 stats_* 表名映射（上线切换时 RENAME TABLE）
    wide_table_map: dict[str, str] = field(default_factory=lambda: {
        "sys_organ_module_daily_stat": "stats_organ_module_daily",
        "sys_teacher_daily_stat": "stats_teacher_daily",
        "sys_user_daily_active": "stats_user_daily_active",
        "sys_parent_engagement_daily_stat": "stats_parent_engagement_daily",
        "sys_zhjx_usage_daily_stat": "stats_zhjx_usage_daily",
        "sys_zhjx_usage_hourly_stat": "stats_zhjx_usage_hourly",
    })


def load_settings() -> Settings:
    host = _env("RO_DB_HOST", _env("DB_HOST"))
    rw_host = _env("RW_DB_HOST", host)
    db_name = _env("RO_DB_NAME", _env("DB_NAME", "evaluate"))
    cors_raw = _env("CORS_ORIGINS", "")
    return Settings(
        ro_db=DBConfig(
            host=host,
            port=_env_int("RO_DB_PORT", _env_int("DB_PORT", 3306)),
            user=_env("RO_DB_USER", _env("DB_USER")),
            password=_env("RO_DB_PASSWORD", _env("DB_PASSWORD")),
            database=db_name,
            pool_size=_env_int("RO_DB_POOL_SIZE", 12),
            charset=_env("RO_DB_CHARSET", _env("DB_CHARSET", "utf8mb4")),
        ),
        rw_db=DBConfig(
            host=rw_host,
            port=_env_int("RW_DB_PORT", _env("DB_PORT", 3306)),
            user=_env("RW_DB_USER", _env("DB_USER")),
            password=_env("RW_DB_PASSWORD", _env("DB_PASSWORD")),
            database=_env("RW_DB_NAME", db_name),
            pool_size=_env_int("RW_DB_POOL_SIZE", 4),
            charset=_env("RW_DB_CHARSET", _env("DB_CHARSET", "utf8mb4")),
        ),
        redis_host=_env("REDIS_HOST"),
        redis_port=_env_int("REDIS_PORT", 6379),
        redis_password=_env("REDIS_PASSWORD"),
        redis_db=_env_int("REDIS_DB", 15),
        redis_key_prefix=_env("REDIS_KEY_PREFIX", ""),
        auth_callback_url=_env("AUTH_CALLBACK_URL", ""),
        cors_origins=tuple(x.strip() for x in cors_raw.split(",") if x.strip()),
        run_scheduler=_env_bool("RUN_SCHEDULER", False),
        bind=_env("BIND", "127.0.0.1"),
        port=_env_int("PORT", 8100),
        cache_maxsize=_env_int("CACHE_MAXSIZE", 512),
        cache_ttl_seconds=_env_int("CACHE_TTL_SECONDS", 60),
        online_window_seconds=_env_int("ONLINE_WINDOW_SECONDS", 90),
        enable_cache_warmup=_env_bool("ENABLE_CACHE_WARMUP", False),
        cache_warmup_interval_seconds=max(60, _env_int("CACHE_WARMUP_INTERVAL_SECONDS", 600)),
        alert_webhook_url=_env("ALERT_WEBHOOK_URL", "").strip(),
        digest_webhook_url=_env("DIGEST_WEBHOOK_URL", "").strip(),
        digest_webhook_secret=_env("DIGEST_WEBHOOK_SECRET", "").strip(),
        digest_enabled=_env_bool("DIGEST_ENABLED", False),
        daily_risk_push_time=_env("DAILY_RISK_PUSH_TIME", "09:00").strip() or "09:00",
        weekly_digest_day_of_week=_env("WEEKLY_DIGEST_DAY_OF_WEEK", "mon").strip() or "mon",
        weekly_digest_time=_env("WEEKLY_DIGEST_TIME", "09:30").strip() or "09:30",
        dashboard_public_url=(_env("DASHBOARD_PUBLIC_URL", "https://data.21weixiao.com").strip() or "https://data.21weixiao.com").rstrip("/"),
        slow_sql_ms=max(50, _env_int("SLOW_SQL_MS", 500)),
        enable_api_docs=_env_bool("ENABLE_API_DOCS", False),
        rate_limit_enabled=_env_bool("RATE_LIMIT_ENABLED", True),
        rate_limit_export_per_min=max(1, _env_int("RATE_LIMIT_EXPORT_PER_MIN", 10)),
        rate_limit_admin_per_min=max(1, _env_int("RATE_LIMIT_ADMIN_PER_MIN", 5)),
        rate_limit_open_per_min=max(1, _env_int("RATE_LIMIT_OPEN_PER_MIN", 60)),
        rate_limit_default_per_min=max(1, _env_int("RATE_LIMIT_DEFAULT_PER_MIN", 180)),
        trusted_proxies=tuple(x.strip() for x in _env("TRUSTED_PROXIES", "127.0.0.1,::1").split(",") if x.strip()),
    )


settings = load_settings()
