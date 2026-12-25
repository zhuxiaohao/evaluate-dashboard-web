# ruff: noqa: F401  # 兼容门面：re-export 全部原有符号，保持 router/main/测试零改动
"""用户活跃统计服务门面：DAU/WAU/MAU、留存、热度、小时、实时在线(Redis)、名单与轨迹。

实现按业务域下沉至 activity_parts/，此处仅 re-export 保持 router/main/测试零改动。
"""
from __future__ import annotations

from .activity_parts._shared import (
    _CN_TZ,
    DEFAULT_ACTIVE_LIST_LIMIT,
    LOGIN_STATS_BATCH_SIZE,
    MAX_ACTIVE_LIST_LIMIT,
    MAX_ONLINE_LIST_LIMIT,
    MINUTE_KEY_PREFIX,
    ONLINE_WINDOW_SECONDS,
    STAFF_ROLES,
    USERS_KEY_PREFIX,
    default_date_range as _default_date_range,
    fill_hot_fields as _fill_hot_fields,
    is_staff as _is_staff,
    mask_rows as _mask_rows,
    minute_set_key as _minute_set_key,
    normalize_role_filter as _normalize_role_filter,
    parse_ts as _parse_ts,
    resolve_scoped_garden_id as _resolve_scoped_garden_id,
    role_suffix as _role_suffix,
    user_set_key as _user_set_key,
)
from .activity_parts.hot_stats import (
    activity_trend,
    hourly_activity,
    module_hot,
    page_hot,
    sdk_health,
)
from .activity_parts.login_reports import (
    _fill_login_stats as _fill_login_stats,
    _query_login_stats as _query_login_stats,
    active_users,
    garden_login_summary,
    garden_login_summary_response_key,
    garden_login_users,
    garden_login_users_page,
    hourly_users,
)
from .activity_parts.online_users import (
    _count_online_in_set as _count_online_in_set,
    _hydrate_online_entries as _hydrate_online_entries,
    _mask_online as _mask_online,
    _read_online_members as _read_online_members,
    count_online_users,
    count_online_users_by_role,
    count_online_users_for_organ,
    minute_online,
    online_users,
    online_users_page,
)
from .activity_parts.summary_retention import (
    _assemble_activity_summary as _assemble_activity_summary,
    _load_activity_summary_parallel as _load_activity_summary_parallel,
    activity_summary,
    retention,
)
from .activity_parts.user_trajectory import (
    _APP_MODULE_NAMES,
    _build_trajectory_summaries as _build_trajectory_summaries,
    _build_visit_sessions as _build_visit_sessions,
    _module_name_of as _module_name_of,
    user_trajectory,
)
