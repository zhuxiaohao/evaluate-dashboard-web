"""内容与驾驶舱统计薄门面：保持原 organ_content 全部导出路径向后兼容。"""
from __future__ import annotations

from .content.cockpit_insights import (
    _aggregate_cockpit,
    _java_hashmap_order,
    _java_string_hash,
    _to_matrix_row,
    cockpit_insights,
    cockpit_insights_response_key,
    slim_cockpit_insights,
)
from .content.jnc_style_usage import (
    _apply_page_stat,
    _build_semester_usage,
    _enrich_style_semester,
    _fill_style_ratio,
    jnc_style_usage,
)
from .content.media_parser import (
    _PHOTO_RE,
    _VIDEO_RE,
    _count_media_from_edit_data,
    _merge_dynamic_media_counts,
    gcjl_stats,
    jnc_stats,
    tysg_stats,
)
from .content.parent_engagement import (
    _build_parent_from_daily,
    _map_long,
    _parent_trend_from_wide,
    _student_bind_snapshot,
    parent_engagement,
    parent_engagement_trend,
)
from .content.semester_coverage import (
    _enrich_coverage_item,
    _fill_coverage_item,
    _resolve_sort_by,
    covered_garden_classes,
    covered_gardens,
    module_semester_coverage,
)
from .content.semester_utils import (
    COVERAGE_MAX_WEEK_INDEX,
    COVERAGE_WEEK_WINDOW,
    GRADE_NAMES,
    SCHOOL_YEARS,
    coverage_per_class_avg,
    coverage_per_student,
    current_semester_key,
    max_week_of,
    prev_semester,
    resolve_max_week,
    semester_key,
    semester_label,
    semester_start_date,
    week_value,
)
from .content.zhjx_service import (
    _prev_period_query,
    _zhjx_cache,
    _zhjx_paged,
    zhjx_activity_stats,
    zhjx_content_tree,
    zhjx_course_gardens,
    zhjx_course_stats,
    zhjx_course_teachers,
    zhjx_hourly,
    zhjx_hourly_heatmap,
    zhjx_overview,
    zhjx_stats,
    zhjx_tab_counts,
    zhjx_usage_records,
)
from .content.zhjx_tree import (
    _accum_content_node,
    _build_content_tree,
    _build_hourly_heatmap,
    _create_content_node,
    _finalize_content_node,
    _grade_semester_label,
)

__all__ = [
    "COVERAGE_MAX_WEEK_INDEX", "COVERAGE_WEEK_WINDOW", "GRADE_NAMES", "SCHOOL_YEARS",
    "_PHOTO_RE", "_VIDEO_RE", "_accum_content_node", "_aggregate_cockpit", "_apply_page_stat",
    "_build_content_tree", "_build_hourly_heatmap", "_build_parent_from_daily",
    "_build_semester_usage", "_count_media_from_edit_data", "_create_content_node",
    "_enrich_coverage_item", "_enrich_style_semester", "_fill_coverage_item", "_fill_style_ratio",
    "_finalize_content_node", "_grade_semester_label", "_java_hashmap_order", "_java_string_hash",
    "_map_long", "_merge_dynamic_media_counts", "_parent_trend_from_wide", "_prev_period_query",
    "_resolve_sort_by", "_student_bind_snapshot", "_to_matrix_row", "_zhjx_cache", "_zhjx_paged",
    "cockpit_insights", "cockpit_insights_response_key", "coverage_per_class_avg", "coverage_per_student", "covered_garden_classes",
    "covered_gardens", "current_semester_key", "gcjl_stats", "jnc_stats", "jnc_style_usage",
    "max_week_of", "module_semester_coverage", "parent_engagement", "parent_engagement_trend",
    "prev_semester", "resolve_max_week", "semester_key", "semester_label", "semester_start_date",
    "slim_cockpit_insights", "tysg_stats", "week_value", "zhjx_activity_stats", "zhjx_content_tree",
    "zhjx_course_gardens", "zhjx_course_stats", "zhjx_course_teachers", "zhjx_hourly",
    "zhjx_hourly_heatmap", "zhjx_overview", "zhjx_stats", "zhjx_tab_counts", "zhjx_usage_records",
]
