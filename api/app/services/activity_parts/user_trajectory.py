"""用户访问会话轨迹：登录/埋点/业务事件合并切分会话、按天摘要与页面停留排行。"""
from __future__ import annotations

from datetime import timedelta
from typing import Any

from ...auth import apply_data_scope
from ...repositories import q, q1, scalar
from ..common import mask_person_name
from ._shared import default_date_range, is_staff, parse_ts

_APP_MODULE_NAMES = {
    10003: "成长档案",
    10005: "智慧教学",
    10010: "观察记录",
    10012: "童影拾光",
    20001: "家长端",
}


def _module_name_of(app_code: Any, biz_type: str | None) -> str:
    bt = str(biz_type or "").upper()
    if bt == "LOGIN":
        return "登录系统"
    try:
        code = int(app_code) if app_code is not None else 0
    except (TypeError, ValueError):
        code = 0
    if code in _APP_MODULE_NAMES:
        return _APP_MODULE_NAMES[code]
    if "ZHJX" in bt or "COURSE" in bt or "ACTIVITY" in bt:
        return "智慧教学"
    if "GCJL" in bt:
        return "观察记录"
    if "TYSG" in bt:
        return "童影拾光"
    if "JNC" in bt:
        return "成长档案"
    if "PARENT" in bt:
        return "家长端"
    return "系统访问"


def _build_visit_sessions(login_rows: list[dict], behavior_rows: list[dict], biz_rows: list[dict]) -> list[dict]:
    """按 30 分钟无操作切分会话；返回字段严格对齐前端 UserVisitSessionVO。"""
    events = []
    for r in login_rows:
        ts = parse_ts(r.get("eventTime"))
        if ts:
            events.append((ts, "LOGIN", r))
    for r in behavior_rows:
        ts = parse_ts(r.get("eventTime") or r.get("createTime"))
        if ts:
            events.append((ts, "BEHAVIOR", r))
    for r in biz_rows:
        ts = parse_ts(r.get("eventTime") or r.get("createTime"))
        if ts:
            events.append((ts, "BIZ", r))
    events.sort(key=lambda x: x[0])
    sessions: list[dict] = []
    gap = timedelta(minutes=30)
    current = None
    for ts, kind, row in events:
        if current is None or ts - current["_last"] > gap:
            idx = len(sessions) + 1
            current = {
                "sessionId": f"s_{ts.strftime('%Y%m%d%H%M%S')}_{idx}",
                "entryType": "EXPLICIT_LOGIN" if kind == "LOGIN" else "TOKEN_RESUME",
                "startTime": ts.strftime("%Y-%m-%d %H:%M:%S"),
                "endTime": ts.strftime("%Y-%m-%d %H:%M:%S"),
                "durationSeconds": 0,
                "durationEstimated": False,
                "appCode": int(row.get("appCode") or 0),
                "pageCount": 0,
                "eventCount": 0,
                "summaryTags": [],
                "events": [],
                "_last": ts, "_start": ts, "_tag_set": set(), "_tags": [],
            }
            sessions.append(current)
        current["endTime"] = ts.strftime("%Y-%m-%d %H:%M:%S")
        current["_last"] = ts
        current["eventCount"] += 1
        if kind == "LOGIN" and current["entryType"] != "EXPLICIT_LOGIN":
            current["entryType"] = "EXPLICIT_LOGIN"
        if kind == "BEHAVIOR":
            current["pageCount"] += 1
        biz_type = str(row.get("bizType") or ("LOGIN" if kind == "LOGIN" else "EVENT"))
        app_code = row.get("appCode") or 0
        if not current["appCode"] and app_code:
            try:
                current["appCode"] = int(app_code)
            except (TypeError, ValueError):
                pass
        mod_name = _module_name_of(app_code, biz_type)
        if mod_name not in current["_tag_set"] and mod_name != "系统访问":
            current["_tag_set"].add(mod_name)
            current["_tags"].append(mod_name)
        title = str(row.get("bizName") or ("登录系统" if kind == "LOGIN" else biz_type))
        event = {
            "eventTime": ts.strftime("%Y-%m-%d %H:%M:%S"),
            "bizType": biz_type,
            "moduleName": mod_name,
            "title": title,
            "detail": str(row.get("detail") or row.get("pagePath") or ""),
            "durationSeconds": int(row.get("durationSeconds") or 0),
        }
        current["events"].append(event)
    for s in sessions:
        dur = int((s["_last"] - s["_start"]).total_seconds())
        raw_dur = sum(int(e["durationSeconds"]) for e in s["events"])
        s["durationSeconds"] = max(dur, raw_dur)
        s["durationEstimated"] = raw_dur <= 0 and dur > 0
        s["summaryTags"] = s["_tags"][:4]
        s.pop("_last")
        s.pop("_start")
        s.pop("_tag_set")
        s.pop("_tags")
    sessions.reverse()
    return sessions


def _build_trajectory_summaries(sessions: list[dict], login_rows: list[dict]) -> tuple[list[dict], list[dict]]:
    """汇总按天访问摘要 dailyStats 与页面停留时长排行 pageDurationStats。"""
    daily_map: dict[str, dict] = {}
    for s in sessions:
        d = s["startTime"][:10]
        item = daily_map.setdefault(d, {
            "statDate": d, "loginCount": 0, "sessionCount": 0,
            "durationSeconds": 0, "actionCount": 0, "_tags": [], "_tag_set": set(),
        })
        item["sessionCount"] += 1
        item["durationSeconds"] += int(s.get("durationSeconds") or 0)
        item["actionCount"] += int(s.get("eventCount") or 0)
        for t in s.get("summaryTags") or []:
            if t not in item["_tag_set"]:
                item["_tag_set"].add(t)
                item["_tags"].append(t)
    for r in login_rows:
        et = r.get("eventTime")
        if et:
            d = str(et)[:10]
            item = daily_map.setdefault(d, {
                "statDate": d, "loginCount": 0, "sessionCount": 0,
                "durationSeconds": 0, "actionCount": 0, "_tags": [], "_tag_set": set(),
            })
            item["loginCount"] += 1
    daily_stats = []
    for d in sorted(daily_map.keys(), reverse=True):
        item = daily_map[d]
        daily_stats.append({
            "statDate": item["statDate"],
            "loginCount": item["loginCount"],
            "sessionCount": item["sessionCount"],
            "durationSeconds": item["durationSeconds"],
            "actionCount": item["actionCount"],
            "topTags": item["_tags"][:3],
        })
    page_map: dict[tuple[str, str], dict] = {}
    for s in sessions:
        for e in s.get("events") or []:
            dur = int(e.get("durationSeconds") or 0)
            if e.get("bizType") == "LOGIN":
                continue
            key = (e.get("moduleName") or "系统访问", e.get("title") or e.get("bizType") or "")
            p = page_map.setdefault(key, {
                "moduleName": key[0], "pageKey": key[1], "pageTitle": key[1],
                "durationSeconds": 0, "visitCount": 0,
            })
            p["durationSeconds"] += dur
            p["visitCount"] += 1
    total_dur = sum(p["durationSeconds"] for p in page_map.values())
    page_stats = sorted(page_map.values(), key=lambda x: (x["durationSeconds"], x["visitCount"]), reverse=True)[:12]
    for p in page_stats:
        p["durationPct"] = round(p["durationSeconds"] * 100.0 / total_dur, 1) if total_dur > 0 else 0.0
        p["avgDurationSeconds"] = round(p["durationSeconds"] / p["visitCount"]) if p["visitCount"] > 0 else 0
    return daily_stats, page_stats


def user_trajectory(user_id: Any, start_date: str | None, end_date: str | None,
                    query: dict, user: dict | None, masked: bool = False) -> dict:
    from fastapi import HTTPException

    try:
        uid_int = int(user_id) if user_id is not None and not isinstance(user_id, bool) else 0
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="用户ID必须为正整数") from exc
    if uid_int <= 0:
        raise HTTPException(status_code=400, detail="用户ID不能为空")
    start, end = default_date_range(start_date, end_date)
    if masked:
        scope = {}
    else:
        if not is_staff(user):
            raise HTTPException(status_code=403, detail="仅已登录的平台或教职工账号可查看用户行为轨迹")
        scope = apply_data_scope({}, user)
    profile = q1("selectUserTrajectoryProfile", {"userId": uid_int})
    if not profile:
        raise HTTPException(status_code=400, detail="未找到该用户信息")
    role_type = str(profile.get("roleType") or "UNKNOWN")
    parent_role = role_type.upper() in ("PARENT", "UNKNOWN")
    if scope.get("organId") is not None:
        oid = int(scope["organId"])
        if oid <= 0 or oid != int(profile.get("organId") or 0):
            raise HTTPException(status_code=403, detail="无权查看其他机构用户的行为轨迹")
    if scope.get("gardenId") is not None:
        gid = int(scope["gardenId"])
        if gid <= 0 or gid != int(profile.get("gardenId") or 0):
            raise HTTPException(status_code=403, detail="无权查看其他园所用户的行为轨迹")
    s_dt, e_dt = f"{start} 00:00:00", f"{end} 23:59:59"
    login_rows = q("selectUserLoginEvents", {"userId": user_id, "startTime": s_dt, "endTime": e_dt})
    parent_stat = (q("selectParentLoginStats", {"userIds": [user_id], "startDate": start, "endDate": end}) or [{}])[0] if parent_role else {}
    behavior_rows = q("selectUserBehaviorEvents", {"userId": user_id, "startTime": s_dt, "endTime": e_dt})
    biz_rows = q("selectUserBizActionEvents", {"userId": user_id, "startTime": s_dt, "endTime": e_dt})
    daily_sum = int(scalar("selectUserDailyActiveDurationSum", {"userId": user_id, "startDate": start, "endDate": end}, default=0) or 0)
    sessions = _build_visit_sessions(login_rows, behavior_rows, biz_rows)
    daily_stats, page_stats = _build_trajectory_summaries(sessions, login_rows)
    session_dur = sum(int(s["durationSeconds"]) for s in sessions)
    total_dur = max(session_dur, daily_sum)
    login_dates = {str(r.get("eventTime"))[:10] for r in login_rows if r.get("eventTime")}
    p_count, p_days = int(parent_stat.get("loginCount") or 0), int(parent_stat.get("loginDays") or 0)
    login_count = len(login_rows)
    login_days = len(login_dates)
    if parent_role:
        login_count = p_count if role_type.upper() == "PARENT" else login_count + p_count
        login_days = p_days if role_type.upper() == "PARENT" else max(login_days, p_days)
    result = {
        "userId": int(user_id),
        "userName": profile.get("userName") or f"用户{user_id}",
        "roleType": role_type,
        "gardenName": profile.get("gardenName") or "",
        "startDate": start, "endDate": end,
        "loginCount": login_count, "loginDays": login_days,
        "activeDays": len(daily_stats),
        "dailyStats": daily_stats,
        "pageDurationStats": page_stats,
        "sessionCount": len(sessions),
        "totalDurationSeconds": total_dur,
        "avgSessionDurationSeconds": round(total_dur / len(sessions)) if sessions else 0,
        "sessions": sessions,
    }
    if masked or not is_staff(user):
        result["userName"] = mask_person_name(result["userName"])
    return result
