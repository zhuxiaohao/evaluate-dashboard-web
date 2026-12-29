"""企业微信 / 钉钉 / 飞书 Markdown 卡片推送与幂等去重。"""
from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import time
from urllib.parse import quote_plus

import requests

from ..auth import get_redis, map_redis_key, validate_webhook_url
from ..config import settings

logger = logging.getLogger("eval_dashboard.notifier")


def _acquire_push_dedup_key(dedup_key: str, ttl_seconds: int = 43200) -> bool:
    """分布式幂等锁：同一周期内仅推送一次，Redis 不可用时放行由单 worker 兜底。"""
    try:
        r = get_redis()
        return bool(r.set(map_redis_key(f"notify:dedup:{dedup_key}"), "1", nx=True, ex=ttl_seconds))
    except Exception:
        return True


def _release_push_dedup_key(dedup_key: str) -> None:
    """发送彻底失败时释放去重锁，避免后续重试被长期吞掉。"""
    try:
        get_redis().delete(map_redis_key(f"notify:dedup:{dedup_key}"))
    except Exception:
        logger.warning("release webhook dedup key failed: %s", dedup_key, exc_info=True)


def _sign_dingtalk_url(url: str, secret: str) -> str:
    """为启用加签的钉钉机器人 Webhook 追加 timestamp 与 HMAC-SHA256 sign 参数。"""
    if not secret:
        return url
    timestamp = str(round(time.time() * 1000))
    string_to_sign = f"{timestamp}\n{secret}".encode()
    sign = quote_plus(base64.b64encode(hmac.new(secret.encode("utf-8"), string_to_sign, hashlib.sha256).digest()))
    sep = "&" if "?" in url else "?"
    return f"{url}{sep}timestamp={timestamp}&sign={sign}"


def build_markdown_payload(url: str, title: str, markdown_body: str) -> dict:
    """按 Webhook 域名自动构建飞书、钉钉或企业微信富文本卡片载荷。"""
    lower = (url or "").lower()
    if "feishu" in lower or "larksuite" in lower:
        return {
            "msg_type": "interactive",
            "card": {
                "header": {
                    "title": {"tag": "plain_text", "content": title},
                    "template": "blue",
                },
                "elements": [{"tag": "markdown", "content": markdown_body}],
            },
        }
    if "dingtalk" in lower:
        return {
            "msgtype": "markdown",
            "markdown": {"title": title, "text": f"### {title}\n\n{markdown_body}"},
        }
    return {
        "msgtype": "markdown",
        "markdown": {"content": f"### {title}\n{markdown_body}"},
    }


def _is_webhook_ack_ok(resp: requests.Response) -> bool:
    """校验 Webhook 响应：HTTP 2xx、可解析 JSON 且业务错误码（errcode/code/StatusCode）为 0 或缺失。"""
    if not (200 <= resp.status_code < 300):
        return False
    try:
        payload = resp.json()
    except Exception:
        logger.warning("webhook returned non-JSON HTTP %s", resp.status_code)
        return False
    if not isinstance(payload, dict):
        return True
    for code_key, msg_key in (("errcode", "errmsg"), ("code", "msg"), ("StatusCode", "StatusMessage")):
        if code_key not in payload:
            continue
        raw_code = payload.get(code_key)
        try:
            code_value = int(raw_code)
        except (TypeError, ValueError):
            code_value = None
        if code_value != 0:
            logger.warning(
                "webhook rejected: %s=%s %s=%s", code_key, raw_code, msg_key, payload.get(msg_key)
            )
            return False
    return True


def send_markdown_digest(
    title: str,
    markdown_body: str,
    *,
    dedup_key: str | None = None,
    webhook_url: str | None = None,
    webhook_secret: str | None = None,
) -> bool:
    """发送 Markdown 播报卡片，带可选 Redis 去重锁、5s 超时与最多 1 次重试。"""
    url = (webhook_url or settings.digest_webhook_url or settings.alert_webhook_url or "").strip()
    if not url:
        return False
    try:
        validate_webhook_url(url)
    except Exception as exc:
        logger.warning("webhook rejected: %s", exc)
        return False
    if dedup_key and not _acquire_push_dedup_key(dedup_key):
        return False
    secret = settings.digest_webhook_secret if webhook_secret is None else webhook_secret
    target_url = _sign_dingtalk_url(url, secret) if "dingtalk" in url.lower() else url
    payload = build_markdown_payload(url, title, markdown_body)
    for attempt in range(2):
        try:
            resp = requests.post(target_url, json=payload, timeout=5, allow_redirects=False)
            if _is_webhook_ack_ok(resp):
                return True
        except Exception:
            if attempt == 1:
                logger.warning("webhook push failed after retry", exc_info=True)
        if attempt == 0:
            time.sleep(1)
    if dedup_key:
        _release_push_dedup_key(dedup_key)
    return False
