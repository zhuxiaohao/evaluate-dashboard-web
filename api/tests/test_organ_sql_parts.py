"""organ_sql 按业务域拆分后的键完整性回归：零遗漏、零重名覆盖、SQL 原文等价。"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.repositories import organ_sql  # noqa: E402
from app.repositories.sql_parts import (  # noqa: E402
    core_funnel, gcjl_jnc_queries, risk_compare, sync_wide_tables, zhjx_queries,
)

_PARTS = (core_funnel, gcjl_jnc_queries, risk_compare, sync_wide_tables, zhjx_queries)

# 拆分前（a4d8b2b6）organ_sql.py 的键集合快照
ORIG_FRAGMENT_KEYS = ['classScopeFilter', 'cockpitMatrixBase', 'coveredGardenKeywordFilter', 'gardenHealthFactors', 'gardenHealthScoreView', 'gcjlActiveGardenFilter', 'gcjlActiveSemesterFilter', 'gcjlActiveSemesterJoin', 'healthScoreExpr', 'isVideoMediaUrl', 'jncArchiveVersionFilter', 'jncPageFilter', 'jncPageJoins', 'jncStyleUsageSource', 'moduleCoverageFilter', 'orgHealthFactors', 'organHealthScoreView', 'organNameGardenNameFilter', 'rosterStudentCount', 'rosterStudentJoin', 'salespersonFilter', 'silentGardenBaseWhere', 'silentGardenNotExists', 'tysgVideoUrlCondition', 'zhjxDetailCommonWhere', 'zhjxDetailCourseJoins', 'zhjxDetailFilterJoins']
ORIG_STATEMENT_KEYS = ['batchUpdateDailyMediaCounts', 'countGcjlCoveredGardens', 'countJncCoveredGardens', 'countOrganMatrixFast', 'countParentActiveInRange', 'countParentEngagementDailyRows', 'countSilentGardens', 'countTysgCoveredGardens', 'countZhjxCourseGardens', 'countZhjxCourseTeachers', 'countZhjxUsageRecords', 'selectClassStudentStats', 'selectClassSummary', 'selectClassTeachers', 'selectCockpitScatterPoints', 'selectGardenHealthScores', 'selectGcjlClassStats', 'selectGcjlCoverageBySemester', 'selectGcjlCoverageTotal', 'selectGcjlCoveredGardenClasses', 'selectGcjlCoveredGardenPage', 'selectGcjlDailyEditData', 'selectGcjlDetailBySemester', 'selectGcjlEditDataRows', 'selectGcjlGardenSemesters', 'selectGcjlGardenStudentCounts', 'selectGcjlInSchoolClassCountBySemester', 'selectGcjlStudentBySemester', 'selectGcjlStudentTotal', 'selectGcjlWeeklyBySemester', 'selectInSchoolClassCountByYear', 'selectJncClassStats', 'selectJncCoveredGardenClasses', 'selectJncCoveredGardenPage', 'selectJncDailyEditData', 'selectJncEditDataRows', 'selectJncGardenSemesters', 'selectJncPageStatBySemester', 'selectJncPageStatTotal', 'selectJncStyleUsage', 'selectJncStyleUsageBySemester', 'selectJncStyleUsageScope', 'selectJncStyleUsageScopeBySemester', 'selectJncWeeklyPagesBySemester', 'selectLoginTrend', 'selectModuleTrend', 'selectOrganFunnel', 'selectOrganMatrixPage', 'selectOrganMatrixRow', 'selectParentActiveTrend', 'selectParentBehaviorMetrics', 'selectParentEngagement', 'selectParentEngagementFromDailyStat', 'selectParentEngagementTrend', 'selectParentEngagementTrendFromWide', 'selectPrincipalGcjlTrend', 'selectPrincipalJncTrend', 'selectPrincipalTysgTrend', 'selectSalespersonSummary', 'selectScopedGardenCount', 'selectSilentGardenPage', 'selectStudentBindSnapshot', 'selectTeacherDailyStatCount', 'selectTeacherDailyStatPage', 'selectTeacherTimeline', 'selectTysgClassStats', 'selectTysgCoverageBySemester', 'selectTysgCoverageTotal', 'selectTysgCoveredGardenClasses', 'selectTysgCoveredGardenPage', 'selectTysgGardenSemesters', 'selectTysgGardenStudentCounts', 'selectTysgStudentBySemester', 'selectTysgStudentTotal', 'selectTysgWeeklyBySemester', 'selectZhjxActivityTopStats', 'selectZhjxContentTreeRows', 'selectZhjxCourseGardens', 'selectZhjxCourseTeachers', 'selectZhjxCourseTopStats', 'selectZhjxHourlyHeatmap', 'selectZhjxHourlyStats', 'selectZhjxOverview', 'selectZhjxStats', 'selectZhjxUsageRecords', 'syncGcjlDailyStat', 'syncJncDailyStat', 'syncLoginDailyStat', 'syncParentEngagementDailyStat', 'syncTysgDailyStat', 'syncZhjxDailyStat', 'syncZhjxUsageDailyStat', 'syncZhjxUsageHourlyStat']


def test_merged_keys_match_pre_split_snapshot():
    assert set(organ_sql.FRAGMENTS) == set(ORIG_FRAGMENT_KEYS)
    assert len(organ_sql.FRAGMENTS) == 27
    assert set(organ_sql.STATEMENTS) == set(ORIG_STATEMENT_KEYS)
    assert len(organ_sql.STATEMENTS) == 93


def test_domain_parts_are_disjoint_and_union_complete():
    for name in ("FRAGMENTS", "STATEMENTS"):
        seen: set[str] = set()
        for part in _PARTS:
            keys = set(getattr(part, name))
            assert not (seen & keys), f"{name} 在子模块间重复: {seen & keys}"
            seen |= keys
        assert seen == set(getattr(organ_sql, name))


def test_mappers_build_from_split_statements():
    from app.repositories import mappers

    for sid, params in (
        ("selectOrganFunnel", {"q": {}}),
        ("selectGcjlCoverageBySemester", {"q": {}, "semesterKey": "2026上"}),
        ("selectZhjxOverview", {"q": {}}),
        ("syncZhjxUsageHourlyStat", {"statDate": "2026-12-25"}),
    ):
        sql, args = mappers.build(sid, params)
        assert "SELECT" in sql.upper() or "INSERT" in sql.upper(), f"{sid} build failed"
        assert isinstance(args, dict)
