"""调度器告警 Webhook、Markdown 播报载荷、加签、Redis 去重锁与并发重入保护测试。"""
from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import scheduler  # noqa: E402
from app.config import settings  # noqa: E402
from app.services import notifier  # noqa: E402


def test_send_alert_webhook_payloads_and_empty_url():
    fake_post = MagicMock()
    with patch("requests.post", fake_post):
        object.__setattr__(settings, "alert_webhook_url", "")
        scheduler._send_alert_webhook("标题", "内容")
        fake_post.assert_not_called()

        object.__setattr__(settings, "alert_webhook_url", "https://open.feishu.cn/open-apis/bot/v2/hook/test")
        scheduler._send_alert_webhook("飞书告警", "详情")
        assert fake_post.call_args.kwargs["json"]["msg_type"] == "text"
        assert fake_post.call_args.kwargs["timeout"] == 3

        object.__setattr__(settings, "alert_webhook_url", "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k")
        scheduler._send_alert_webhook("企微告警", "详情")
        assert fake_post.call_args.kwargs["json"]["msgtype"] == "text"

        object.__setattr__(settings, "alert_webhook_url", "https://oapi.dingtalk.com/robot/send?access_token=t")
        scheduler._send_alert_webhook("钉钉告警", "详情")
        assert fake_post.call_args.kwargs["json"]["msgtype"] == "text"
        object.__setattr__(settings, "alert_webhook_url", "")


def test_notifier_markdown_payloads_and_dingtalk_sign():
    feishu = notifier.build_markdown_payload("https://open.feishu.cn/hook/abc", "日报", "**内容**")
    assert feishu["msg_type"] == "interactive"
    assert feishu["card"]["elements"][0]["tag"] == "markdown"

    ding = notifier.build_markdown_payload("https://oapi.dingtalk.com/robot/send?access_token=1", "周报", "**内容**")
    assert ding["msgtype"] == "markdown"
    assert "### 周报" in ding["markdown"]["text"]

    wecom = notifier.build_markdown_payload("https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=1", "告警", "正文")
    assert wecom["msgtype"] == "markdown"
    assert "### 告警" in wecom["markdown"]["content"]

    signed = notifier._sign_dingtalk_url("https://oapi.dingtalk.com/robot/send?access_token=1", "SECsecret")
    assert "timestamp=" in signed and "sign=" in signed


def test_notifier_dedup_prevents_duplicate_send():
    resp = MagicMock(status_code=200)
    fake_redis = MagicMock()
    fake_redis.set.side_effect = [True, False]
    with (
        patch.object(notifier, "get_redis", return_value=fake_redis),
        patch("requests.post", return_value=resp) as post_mock,
    ):
        object.__setattr__(settings, "digest_webhook_url", "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=k")
        assert notifier.send_markdown_digest("日报", "正文", dedup_key="daily_risk:2026-12-24") is True
        assert notifier.send_markdown_digest("日报", "正文", dedup_key="daily_risk:2026-12-24") is False
        assert post_mock.call_count == 1
        object.__setattr__(settings, "digest_webhook_url", "")


def test_notifier_and_scheduler_reject_ssrf_webhook_urls():
    """非白名单 / 非 HTTPS 地址必须在 requests.post 前被拒绝。"""
    bad_urls = (
        "http://127.0.0.1:8080/hook",
        "http://169.254.169.254/",
        "https://evil.example.com/hook",
        "https://open.feishu.cn.evil.com/hook",
    )
    with patch("requests.post") as post_mock:
        for bad in bad_urls:
            assert notifier.send_markdown_digest("告警", "正文", webhook_url=bad) is False
            object.__setattr__(settings, "alert_webhook_url", bad)
            scheduler._send_alert_webhook("标题", "内容")
        post_mock.assert_not_called()
        object.__setattr__(settings, "alert_webhook_url", "")


def test_job_refresh_today_skips_when_lock_held():
    assert scheduler._refresh_lock.acquire(blocking=False)
    try:
        with patch.object(scheduler, "refresh_daily_stats") as mock_refresh:
            scheduler.job_refresh_today()
            mock_refresh.assert_not_called()
    finally:
        scheduler._refresh_lock.release()
