"""真实 Redis Sa-Token 解包、KeyPrefix、实时在线集合与数据隔离测试。"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import env_loader  # noqa: E402
env_loader.load_all()

from app import auth  # noqa: E402
from app.config import settings  # noqa: E402


def test_unwrap_jackson_property_and_array():
    raw = {
        "@class": "cn.dev33.satoken.session.SaSession",
        "dataMap": {
            "@class": "java.util.concurrent.ConcurrentHashMap",
            "loginUser": {
                "@class": "com.weixiao.system.api.model.LoginUser",
                "guest": False,
                "currentUseRole": {"@class": "com.weixiao.system.api.domain.vo.user.RoleInfoVO", "roleId": ["java.lang.Long", 4]},
                "authorizationInfo": {"authTime": ["java.util.Date", "2100-01-01 00:00:00"]},
                "gardenInfoList": ["java.util.ArrayList", [{"gardenId": 5661, "gardenName": "测试园"}]],
            },
        },
    }
    out = auth.unwrap_jackson_typing(raw)
    assert "@class" not in out
    user = out["dataMap"]["loginUser"]
    assert user["guest"] is False
    assert user["currentUseRole"]["roleId"] == 4
    assert user["authorizationInfo"]["authTime"] == "2100-01-01 00:00:00"
    assert user["gardenInfoList"] == [{"gardenId": 5661, "gardenName": "测试园"}]


def test_extract_token():
    assert auth.extract_token({"satoken": " abc "}) == "abc"
    assert auth.extract_token({"authorization": "Bearer jwt-value"}) == "jwt-value"
    assert auth.extract_token({"authorization": "Token jwt-value"}) == "jwt-value"
    assert auth.extract_token({"authorization": "Satoken jwt-value"}) == "jwt-value"
    assert auth.extract_token({"authorization": "raw-jwt"}) == "raw-jwt"
    assert auth.extract_token({}) is None


def test_map_redis_key_prefix_rules(monkeypatch):
    object.__setattr__(settings, "redis_key_prefix", "")
    assert auth.map_redis_key("Authorization:login:token:x") == "Authorization:login:token:x"
    object.__setattr__(settings, "redis_key_prefix", "eval")
    assert auth.map_redis_key("stats:online:users:v2:all") == "eval:stats:online:users:v2:all"
    assert auth.map_redis_key("eval:stats:online:users:v2:all") == "eval:stats:online:users:v2:all"
    assert auth.map_redis_key("stats::x") == "eval:stats:x"
    object.__setattr__(settings, "redis_key_prefix", "")


def test_apply_data_scope_roles():
    admin = {"currentUseRole": {"roleId": 1}, "organInfo": {"organId": 1}}
    assert auth.apply_data_scope({"gardenId": 999}, admin) == {"gardenId": 999}
    platform = {"currentUseRole": {"roleId": 10}}
    assert auth.apply_data_scope({"organId": 5}, platform) == {"organId": 5}
    org = {"currentUseRole": {"roleId": 2}, "organInfo": {"organId": 4677}}
    assert auth.apply_data_scope({}, org)["organId"] == 4677
    teacher = {"currentUseRole": {"roleId": 4}, "organInfo": {"organId": 4677},
               "gardenInfoList": [{"gardenId": 5661}, {"gardenId": 5662}]}
    assert auth.apply_data_scope({"gardenId": 5662}, teacher)["gardenId"] == 5662
    assert auth.apply_data_scope({"gardenId": 9999}, teacher)["gardenId"] == 5661
    assert auth.apply_data_scope({}, None) == {"organId": -1}
    with auth.open_scope():
        assert auth.apply_data_scope({}, None) == {}


def test_webhook_ssrf_guard():
    auth.validate_webhook_url("https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=abc")
    auth.validate_webhook_url("https://oapi.dingtalk.com/robot/send?access_token=abc")
    auth.validate_webhook_url("https://open.feishu.cn/open-apis/bot/v2/hook/abc")
    auth.validate_webhook_url("https://open.larksuite.com/open-apis/bot/v2/hook/abc")
    from fastapi import HTTPException
    for bad in ("http://qyapi.weixin.qq.com/x", "https://127.0.0.1/x", "https://evil.com/x",
                "https://qyapi.weixin.qq.com:8443/x", "https://user@qyapi.weixin.qq.com/x"):
        with pytest.raises(HTTPException):
            auth.validate_webhook_url(bad)


@pytest.mark.skipif(not settings.redis_host, reason="未配置 REDIS_HOST，跳过真实 Redis 联调")
def test_real_redis_satoken_and_online():
    r = auth.get_redis()
    assert r.ping()
    token_key = next(r.scan_iter(match="Authorization:login:token:*", count=50), None)
    assert token_key, "未找到 Sa-Token token key"
    token = token_key.split("Authorization:login:token:", 1)[1]
    user = auth.resolve_login_user(token)
    assert user and isinstance(user.get("userInfo"), dict)
    assert user["userInfo"].get("userId")
    assert auth.resolve_login_user("invalid-token-not-exist") is None
    online_key = next(r.scan_iter(match="stats:online:users:v2:*", count=50), None)
    if online_key:
        assert r.type(online_key) == "zset"
        entries = r.zrange(online_key, 0, 3, withscores=True)
        assert all(str(member).isdigit() and score > 0 for member, score in entries)
