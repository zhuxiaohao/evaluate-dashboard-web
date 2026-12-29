"""Nginx 安全响应头静态校验：防止子 location 的 add_header 清空父级安全头。"""
from __future__ import annotations

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

ROOT = Path(__file__).resolve().parents[2]
CONF_FILES = (
    ROOT / "deploy/nginx/data.21weixiao.com.conf",
    ROOT / "web/deploy/nginx/data.21weixiao.com.conf",
)
SNIPPET = ROOT / "deploy/nginx/snippets/security-headers.conf"

REQUIRED_HEADERS = (
    "Strict-Transport-Security",
    "X-Frame-Options",
    "X-Content-Type-Options",
    "Content-Security-Policy",
)
ALL_HEADERS = (
    "X-Content-Type-Options",
    "Referrer-Policy",
    "X-Frame-Options",
    "Strict-Transport-Security",
    "Permissions-Policy",
    "Content-Security-Policy-Report-Only",
)


def _active_lines(text: str) -> list[str]:
    return [line for line in text.splitlines() if not line.lstrip().startswith("#")]


def _expand_includes(text: str) -> str:
    """展开 include /etc/nginx/snippets/security-headers.conf 以便静态检查完整响应头。"""
    snippet_text = SNIPPET.read_text(encoding="utf-8") if SNIPPET.is_file() else ""
    return re.sub(
        r"include\s+/etc/nginx/snippets/security-headers\.conf\s*;",
        snippet_text,
        text,
    )


def _location_blocks(text: str) -> list[tuple[str, str]]:
    """提取无嵌套的 location 块（(声明, 块体)）。"""
    blocks = []
    for m in re.finditer(r"location\s+([^\n{]+)\{([^}]*)\}", text):
        blocks.append((m.group(1).strip(), "\n".join(_active_lines(_expand_includes(m.group(2))))))
    return blocks


def test_cache_control_locations_keep_all_security_headers():
    for conf in CONF_FILES:
        assert conf.is_file(), f"missing {conf}"
        blocks = _location_blocks(conf.read_text(encoding="utf-8"))
        assert blocks, f"no location parsed in {conf}"
        checked = 0
        for decl, body in blocks:
            if "add_header Cache-Control" not in body:
                continue
            checked += 1
            for header in REQUIRED_HEADERS:
                assert f"add_header {header}" in body, f"{conf.name} location {decl} missing {header}"
            for header in ALL_HEADERS:
                assert f"add_header {header}" in body, f"{conf.name} location {decl} missing {header}"
        assert checked >= 2, f"{conf.name}: expected /assets/ and /index.html Cache-Control blocks"


def test_two_nginx_configs_share_same_security_headers():
    sets = []
    for conf in CONF_FILES:
        raw = conf.read_text(encoding="utf-8")
        expanded = _expand_includes(raw)
        headers = set(re.findall(r"^\s*add_header\s+(\S+)", "\n".join(_active_lines(expanded)), re.M))
        assert set(ALL_HEADERS).issubset(headers), f"{conf.name} missing {set(ALL_HEADERS) - headers}"
        assert "location ~ ^/(api/|system/|evaluate/)*internal(/|$)" in raw
        sets.append(headers)
    assert sets[0] == sets[1], "deploy/nginx 与 web/deploy/nginx 安全头集合漂移"


def test_security_headers_snippet_matches_configs():
    assert SNIPPET.is_file()
    snippet_headers = set(re.findall(r"^\s*add_header\s+(\S+)", "\n".join(_active_lines(SNIPPET.read_text(encoding="utf-8"))), re.M))
    assert set(ALL_HEADERS) == snippet_headers
