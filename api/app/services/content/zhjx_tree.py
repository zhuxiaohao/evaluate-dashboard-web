"""智慧教学课程-主题-活动树形聚合与 7x24 时段热力构建。"""
from __future__ import annotations


from ..common import round1, to_long
from .semester_utils import GRADE_NAMES

def _grade_semester_label(grade_code: int, semester: int) -> str:
    name = GRADE_NAMES.get(grade_code, "")
    if not name:
        return "未分年段"
    if semester == 1:
        return name + "上"
    if semester == 2:
        return name + "下"
    return name


def _create_content_node(row_key: str, node_id: int, name: str, source_type: str, level: str) -> dict:
    return {
        "rowKey": row_key, "id": node_id, "name": name, "sourceType": source_type, "level": level,
        "gardenCount": 0, "teacherCount": 0, "viewCount": 0, "coursewareCount": 0,
        "validDurationCount": 0, "durationSeconds": 0, "children": [],
    }


def _accum_content_node(node: dict, gc: int, tc: int, vc: int, cc: int, vdc: int, ds: int) -> None:
    node["gardenCount"] = max(int(node["gardenCount"]), gc)
    node["teacherCount"] = max(int(node["teacherCount"]), tc)
    node["viewCount"] += vc
    node["coursewareCount"] += cc
    node["validDurationCount"] += vdc
    node["durationSeconds"] += ds


def _finalize_content_node(node: dict) -> None:
    views, cw, vd, ds = (to_long(node[k]) for k in ("viewCount", "coursewareCount", "validDurationCount", "durationSeconds"))
    node["conversionRate"] = round1(cw * 100.0 / views) if views else 0.0
    node["avgDurationSeconds"] = round(ds / vd) if vd else 0
    children = node.get("children")
    if not children:
        node.pop("children", None)
    else:
        for c in children:
            _finalize_content_node(c)
        children.sort(key=lambda x: to_long(x.get("viewCount")), reverse=True)


def _build_content_tree(rows: list[dict]) -> list[dict]:
    course_map, grade_map, theme_map = {}, {}, {}
    for r in rows:
        course_id = to_long(r.get("courseId"))
        course_name = str(r.get("courseName") or "未归属课程")
        source_type = str(r.get("sourceType") or "STANDARD")
        theme_id = to_long(r.get("themeId"))
        theme_name = str(r.get("themeName") or "未归属主题")
        activity_id = to_long(r.get("activityId"))
        activity_name = str(r.get("activityName") or "")
        vals = [to_long(r.get(k)) for k in ("gardenCount", "teacherCount", "viewCount",
                                            "coursewareCount", "validDurationCount", "durationSeconds")]
        grade_code = int(r["gradeCode"]) if isinstance(r.get("gradeCode"), (int, float)) else -1
        semester = int(r["semester"]) if isinstance(r.get("semester"), (int, float)) else 0
        grade_label = _grade_semester_label(grade_code, semester)
        course_key = f"{source_type}|{course_id}"
        course_node = course_map.setdefault(
            course_key, _create_content_node("course-" + course_key, course_id, course_name, source_type, "COURSE"))
        _accum_content_node(course_node, *vals)
        grade_key = f"{course_key}|g{grade_code}|s{semester}"
        if grade_key not in grade_map:
            gnode = _create_content_node("grade-" + grade_key, grade_code * 100 + semester,
                                         grade_label, source_type, "GRADE_SEMESTER")
            gnode.update({"gradeCode": grade_code, "semester": semester, "gradeSemesterLabel": grade_label})
            course_node["children"].append(gnode)
            grade_map[grade_key] = gnode
        grade_node = grade_map[grade_key]
        _accum_content_node(grade_node, *vals)
        if theme_id or activity_id:
            theme_key = f"{grade_key}|{theme_id}"
            if theme_key not in theme_map:
                tnode = _create_content_node("theme-" + theme_key, theme_id, theme_name, source_type, "THEME")
                tnode.update({"gradeCode": grade_code, "semester": semester})
                grade_node["children"].append(tnode)
                theme_map[theme_key] = tnode
            theme_node = theme_map[theme_key]
            _accum_content_node(theme_node, *vals)
            if activity_id and activity_name.strip():
                anode = _create_content_node(f"act-{theme_key}|{activity_id}", activity_id,
                                             activity_name, source_type, "ACTIVITY")
                _accum_content_node(anode, *vals)
                anode.pop("children", None)
                anode.update({"gradeCode": grade_code, "semester": semester})
                theme_node["children"].append(anode)
    result = list(course_map.values())
    for n in result:
        _finalize_content_node(n)
    result.sort(key=lambda x: to_long(x.get("viewCount")), reverse=True)
    return result[:30]



def _build_hourly_heatmap(rows: list[dict]) -> dict:
    clicks = [[0] * 24 for _ in range(8)]
    teachers = [[0] * 24 for _ in range(8)]
    durations = [[0] * 24 for _ in range(8)]
    for r in rows:
        w, h = int(to_long(r.get("weekday"))), int(to_long(r.get("hour")))
        if 1 <= w <= 7 and 0 <= h <= 23:
            clicks[w][h] = to_long(r.get("clickCount"))
            teachers[w][h] = to_long(r.get("activeTeachers"))
            durations[w][h] = to_long(r.get("durationSeconds"))
    workday, weekend, heatmap = [], [], []
    for h in range(24):
        workday.append({"hour": h,
                        "clickCount": sum(clicks[w][h] for w in range(1, 6)),
                        "activeTeachers": sum(teachers[w][h] for w in range(1, 6)),
                        "durationSeconds": sum(durations[w][h] for w in range(1, 6))})
        weekend.append({"hour": h,
                        "clickCount": clicks[6][h] + clicks[7][h],
                        "activeTeachers": teachers[6][h] + teachers[7][h],
                        "durationSeconds": durations[6][h] + durations[7][h]})
    for w in range(1, 8):
        for h in range(24):
            heatmap.append({"weekday": w, "hour": h, "clickCount": clicks[w][h],
                            "activeTeachers": teachers[w][h], "durationSeconds": durations[w][h]})
    return {"workdayHourly": workday, "weekendHourly": weekend, "heatmap": heatmap}


