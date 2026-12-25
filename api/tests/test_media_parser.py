"""媒体计数解析纯函数边界测试（空值、畸形 JSON、嵌套图集与混合媒体）。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services import organ_content  # noqa: E402
from app.services.content.media_parser import _count_media_from_edit_data, _merge_dynamic_media_counts  # noqa: E402


def test_count_media_empty_and_malformed():
    assert _count_media_from_edit_data(None) == (0, 0)
    assert _count_media_from_edit_data("") == (0, 0)
    assert _count_media_from_edit_data("{not valid json") == (0, 0)
    assert organ_content._count_media_from_edit_data("plain text without urls") == (0, 0)


def test_count_media_nested_json_and_query_params():
    payload = json.dumps({
        "pages": [
            {"img": "https://cdn.example.com/a.jpg?x=1", "thumb": "http://cdn.example.com/b.PNG"},
            {"nested": [{"video": "https://cdn.example.com/clip.mp4?token=abc"}, {"img": "https://cdn.example.com/c.webp"}]},
        ]
    })
    photos, videos = _count_media_from_edit_data(payload)
    assert photos == 3
    assert videos == 1


def test_merge_dynamic_media_counts_updates_matching_rows():
    stats = [
        {"classId": 1, "statPeriod": "2026-12-01", "photoCount": 0, "videoCount": 0},
        {"classId": 2, "statPeriod": "2026-12-01", "photoCount": 5, "videoCount": 2},
    ]
    edits = [
        {"classId": 1, "statPeriod": "2026-12-01", "editData": "https://a.com/1.jpg https://a.com/2.png"},
        {"classId": 1, "statPeriod": "2026-12-01", "editData": "https://a.com/v.mp4"},
        {"classId": None, "statPeriod": "2026-12-01", "editData": "https://a.com/skip.jpg"},
    ]
    _merge_dynamic_media_counts(stats, edits)
    assert stats[0]["photoCount"] == 2
    assert stats[0]["videoCount"] == 1
    assert stats[1]["photoCount"] == 5
    assert stats[1]["videoCount"] == 2
