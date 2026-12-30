# AGENTS.md — evaluate-dashboard-web 工程开发与防回归规范

> **适用对象**：所有参与 `evaluate-dashboard-web`（智慧教育运营数据中心）需求开发、缺陷修复、样式调优与重构的 AI Coding Agent 及工程师。
> **生效方式**：本文件放置于仓库根目录 `AGENTS.md`。任何代码改动前必须先阅读本规范，改动后必须全部通过「强制验收门禁」，**禁止跳过校验、禁止绕过门禁脚本、禁止删改已有回归测试来凑通过**。

---

## 1. 项目架构与技术栈基线

| 维度 | 现状基线 | 强约束 |
| :--- | :--- | :--- |
| 前端工程 (`web/`) | React 18.3 + TypeScript ~5.6 + Vite 6 + Ant Design 5.25 + ECharts 5.6 + Axios + Day.js | Node 版本 `>=20 <23`；ESLint `--max-warnings=0`；禁止 `any` |
| 后端工程 (`api/`) | FastAPI + Python 3.11 + PyMySQL（自研有界连接池）+ Redis + APScheduler | Ruff 规则 `E,F,W,B,UP,S`（见 `api/pyproject.toml`） |
| 数据库拓扑 | 双连接池：`RO_DB`（默认 12 连接，只读）+ `RW_DB`（默认 4 连接，可写） | 业务与统计查询一律走 `RO_DB`；仅宽表刷新、独立账号与低频配置写走 `RW_DB` |
| 容器部署 | `docker-compose.yml` 双容器：`eval-dashboard-api`（无状态 Web）+ `eval-dashboard-worker`（定时调度） | API 容器 `RUN_SCHEDULER="0"`，严禁在 API 多 worker 内重复启调度器 |
| 发布流程 | 根目录 `npm run deploy`（`python scripts/pipeline_deploy.py`） | 保持前端静态产物 + 后端镜像统一两段式发布 |

---

## 2. 不可违背的工程红线（Hard Invariants）

### 2.1 认证、鉴权与数据隔离（Fail-Closed）

1. **独立账号会话是唯一鉴权源**：
   - 会话校验入口统一在 `api/app/auth.py` -> `resolve_login_user()` -> `dashboard_auth.read_session()`，Redis Key 为 `dashboard:auth:token:<sha256>`。
   - **禁止**恢复已下线的旧 Sa-Token 回退逻辑。
2. **Token 续签必须保留宽限期**：
   - 续签/轮换 Token 时必须调用 `dashboard_auth.revoke_token(old_token, grace_seconds=30)`，**严禁**立即删除旧 Token，防止前端并发请求触发雪崩 401。
3. **数据范围隔离必须 Fail-Closed**：
   - 所有业务查询必须经过 `api/app/auth.py` 的 `apply_data_scope(query, user)`。
   - 仅 `/open` 路由或显式 `with open_scope():` 预热上下文允许 `user=None` 放行；其余任何缺少用户、缺少角色或无绑定机构/园所的非管理角色，一律收口为 `organId=-1` / `gardenId=-1`，**严禁**放行全盘数据。
4. **写接口与导出接口必须挂齐三层守卫**：
   - 任何写接口（POST/PUT/PATCH/DELETE）与敏感导出接口（`api/app/routers/export.py`、`organ.py` 等）必须显式执行：
     1. `require_login(request.headers, allow_guest=False)`（拦截未登录请求）
     2. `require_write_auth(user)`（写操作校验角色白名单 `WRITE_ALLOWED_ROLES`）或 `require_user_manage_auth(user)`（账号管理专属）
     3. `require_menu_permission(user, "<menuKey>", ...)`（与前端菜单键严格一致；`SUPER_ADMIN` 自动放行）
   - **禁止**仅靠前端隐藏按钮来做权限控制，后端路由必须独立校验。
5. **Webhook 防 SSRF 与脱敏**：
   - 保存/测试 Webhook 前必须调用 `auth.validate_webhook_url()`（仅允许 `qyapi.weixin.qq.com`、`oapi.dingtalk.com`、`open.feishu.cn`、`open.larksuite.com` 的 HTTPS 443 地址）。
   - 返回给前端的 Webhook URL 必须经过 `auth.mask_webhook_url()` 脱敏，禁止回传明文密钥参数。
6. **限流与代理头信任边界**：
   - `api/app/rate_limit.py` 仅在直连来源命中 `settings.trusted_proxies`（默认 `127.0.0.1`、`::1`）时才读取 `X-Real-IP` / `X-Forwarded-For`，禁止无条件信任客户端伪造头。
   - 限流计数必须使用内置 Lua 脚本 `_LUA_INCR_EXPIRE` 原子写入 TTL，禁止拆成 `INCR` + `EXPIRE` 产生孤儿 Key。

### 2.2 后端接口契约、路径前缀与 SQL 规范

1. **统一响应结构**：
   - 普通接口一律返回 `api/app/responses.py` 的 `ok(data, msg="操作成功")`（`{code: 200, msg, data}`）；
   - 分页列表一律返回 `table(rows, total)`（`{code: 200, msg: "查询成功", total, rows}`）；
   - 热点大包接口使用 `cached_ok_response(request, key, loader, ttl)` 复用预序列化与 GZip 字节流。
2. **网关前缀统一剥离**：
   - `main.py` 中的 `normalize_gateway_prefix` 会自动剥离任意组合的 `/evaluate`、`/api`、`/system` 前缀。Router 内路径定义保持无前缀，**禁止**在 Router 上重复硬编码 `/api` 或 `/system`。
3. **动态 SQL 与宽表映射**：
   - 动态 SQL 统一走 `api/app/repositories/sql_engine.py` 参数化绑定（`%(__pN)s`），**严禁**将用户输入直接 f-string 拼接进 SQL。
   - 数据库查询结果经 `db.json_safe()` 规整 `Decimal`/`datetime`/`date`/`bytes`，避免序列化漂移。
   - 宽表名遵循 `settings.wide_table_map`（`stats_organ_module_daily`、`stats_parent_engagement_daily`、`stats_zhjx_usage_daily`、`stats_zhjx_usage_hourly`；`sys_user_daily_active` 因 Java 实时读写保留原名），不可随意改写物理表名。
4. **同步阻塞操作防卡死事件循环**：
   - 在 `async def` 路由中调用同步数据库/Redis 鉴权（如导出与写接口）时，须用 `await run_in_threadpool(...)` 包装，避免阻塞 FastAPI 主事件循环。

### 2.3 前后端菜单与权限四处同步清单

凡是**新增、重命名、隐藏或删除**任意导航视图（`ViewMode`），**必须同步修改以下 4 处**，缺一不可：

| 序号 | 文件路径 | 同步内容 |
| :--- | :--- | :--- |
| 1 | `web/src/constants/nav.tsx` | `ViewMode` 类型、`NAV_GROUPS`、`VALID_VIEW_SET`、`VIEW_LABELS`、`VIEW_FILTER_CAPABILITIES` |
| 2 | `web/src/app/viewRegistry.tsx` | 视图组件注册与懒加载路由映射 |
| 3 | `api/app/services/dashboard_auth.py` | `MENU_CATALOG`（与前端 5 组 17 项中文名/key 完全一致）及 `ROLE_DEFAULT_MENUS` |
| 4 | `api/app/routers/*.py` | 该视图对应的导出/写/管理接口补齐 `require_menu_permission(user, "<viewKey>")` |

> **筛选器能力声明**：每个视图必须在 `VIEW_FILTER_CAPABILITIES` 中显式声明 `dateRange`、`timeUnit`、`healthTier` 消费能力（当前仅 `detail` 与 `screen` 消费全局 `healthTier`），禁止在视图不消费的筛选维度上显示无效控件。

---

## 3. 前端设计系统、样式与动效铁律

### 3.1 色彩令牌与 WCAG AA 门禁（`npm run check:colors`）

1. **禁止硬编码颜色**：
   - 严禁在 `.tsx` 和 `.css` 中新增裸 `#hex` 字面量、非白名单 `rgba()`，以及 `hsl()`、`hsla()`、`color-mix()`、`oklch()`、`oklab()`、`lab()`、`lch()`、`filter: hue-rotate()` 等绕过语法。
   - 半透明背景与边框必须通过 `--*-rgb` 令牌派生，如 `rgba(var(--brand-rgb), 0.08)`、`rgba(var(--screen-line-rgb), 0.18)`。
2. **双份令牌严格同值**：
   - CSS 令牌定义在 `web/src/styles/base/tokens.css`，JS/Canvas 令牌定义在 `web/src/constants/theme.ts`。修改任一色值必须**双边同步**，`check-hardcoded-colors.mjs` 会校验同值性。
3. **图形色与文字色严禁混用**：
   - `TIER_HEX`、`MODULES.*.color`、`PALETTE.tierA/B/C/D`、`PALETTE.moduleTysg`、`PALETTE.moduleGcjl` **仅限图形/圆点/柱条使用**，严禁写入 JSX `style={{ color: ... }}` 当文字色。
   - 健康分层文字必须使用 `--tier-a-text` ~ `--tier-d-text`（JS 侧 `PALETTE.tierTextA/B/C/D`）。
   - 浅红底 `--danger-soft` 上严禁直接配 `--danger` 文字（对比度不足 4.5:1），必须配 `--danger-strong`（`#B91C1C`）。
   - KPI 图标与 tag 统一用中性软底 `--kpi-tint`，避免同色叠加压低对比度。

### 3.2 CSS 分层、内联样式与 z-index 层级

1. **样式归位**：
   - 全局基础与 Antd 覆写放 `web/src/styles/base/`；
   - 驾驶舱与图表放 `web/src/styles/cockpit/`；
   - 登录页放 `web/src/styles/login/`；
   - 独立视图专属样式放 `web/src/styles/views/`（如 `user-manage.css`）。
   - **禁止**把成块布局样式写成 JSX `style={{}}`（已设硬门禁：`OpsView.tsx` 上限 0 处，`RegionView.tsx` 上限 1 处；仅允许极少数动态 CSS 变量注入如 `--stagger-i`、`--kpi-accent`、`--city-chart-h`）。
2. **Stylelint 硬规则**（`web/.stylelintrc.json`）：
   - 禁止重复选择器（`no-duplicate-selectors`）、禁止同块重复属性、禁止无效 hex、禁止空规则块。
3. **z-index 层级阶梯（严禁乱写 9999）**：

| 层级范围 | 用途与代表样式 |
| :--- | :--- |
| `0 ~ 2` | 登录页背景极光、光束与表单卡片层（`styles/login/`） |
| `1 ~ 20` | 普通卡片内角标、表头吸顶、大屏图表内层（`antd-cards.css`、`screen.css`） |
| `40 ~ 60` | 粘性筛选栏、园长端顶栏、桌面侧边栏/局部浮栏（`desktop-shell.css`、`shell-views.css`） |
| `119 ~ 120` | 运营大屏全屏浮层控件（`screen.css`） |
| `1200` | 桌面主壳层顶栏（`desktop-shell.css`） |
| `1250` | 全局顶部异步加载扫光条（`motion.css`） |
| `3000` | 无障碍跳转焦点链接等全局最高层（`reset.css`） |

> Ant Design `Modal` / `Drawer` / `Dropdown` / `Tooltip` 默认在 `1000 ~ 1070`，任何常规页面元素禁止越界到 `>=1000` 造成遮挡。

### 3.3 动效、60fps 性能与 ECharts 规范（含 Round 19 防生硬红线）

1. **动效曲线收敛与禁止多层套娃**：
   - 全站缓动曲线严格收敛为两档：交互反馈（hover/active/focus）统一 `150ms var(--ease-ui)`；位移/进出场统一 `240ms~320ms var(--ease)`。**禁止**在高频看板卡片中混用多种裸写 `ease-in`/`ease-in-out` 或极端陡峭的 `--ease-out-expo` 长拖尾。
   - **严禁父子多层 `opacity` / `translateY` 套娃动画**：视图切换仅保留外层 `.view-stage` 单层轻量淡入，禁止在 `.view-stage` 内部再同时叠加 `.panel-stagger-in` + `.stagger-in` + `.funnel-fill` 三层延迟起跳。
   - **放大弹窗副本禁用入场动画**：所有通过 `usePanelZoom` 克隆渲染的 `expanded === true` 视图必须跳过入场类名、数字挂载滚动与 ECharts 入场动画，防止与 Modal 缩放叠出双重晃动。
2. **禁止重排动画、限制毛玻璃范围与加载条跨度校验**：
   - 仅允许对 `transform`、`opacity`、CSS `@property` 做动画；**严禁**对 `width`/`height`/`gap`/`max-width`/`margin`/`padding`/`background-position` 做逐帧过渡（尤其是侧边栏与顶部 Tab 指示器 `.view-switch__thumb`）。
   - **毛玻璃（`backdrop-filter`）严格限域**：仅顶栏、吸顶副栏、侧栏与弹窗浮层允许使用 `backdrop-filter`；数据卡片（`.lux-card`、`.cockpit-panel`、`.panel-card`、`.filter-panel`、`.dash-card`、`.principal-health-hero`）一律使用实色 `var(--surface-solid)`。
   - 顶部加载条（`topLoadingSweep`）移动终点必须覆盖完整视口宽度（`width: 32%` 时终点 `>= translateX(350%)` 并首尾淡入淡出）。
   - **强制保留核心动效**：不跟随系统无障碍开关（`prefers-reduced-motion: reduce`）屏蔽动画（见提交 `24f043b`，已由用户明确确认）。
3. **数字递增（`useCountUp` / `AnimatedNumber`）红线**：
   - 统一使用 `web/src/hooks/useCountUp.ts` 与 `AnimatedNumber.tsx`，严禁业务组件另写 `setInterval` 滚动。
   - 首次挂载默认直出终值（`animateOnMount = false`），仅在数据值变化时使用 `Cubic-Out` 平滑过渡；可见步数 `< 5` 直接落终值；空值（`null`/`undefined`/`NaN`）严禁喂 `0` 给 `useCountUp`；`AnimatedNumber` 必须内聚 `tabular-nums`。
   - 数据刷新期间保留已有数值与图表容器挂载，**严禁**先 `setData(null)` 卸载重建触发骨架屏闪断。
4. **ECharts 封装红线（`web/src/components/dashboard/echarts.ts`）**：
   - 图表与组件已在 `echarts.ts` 模块顶层**同步全量注册**，**严禁**改回异步分片注册；`vite.config.ts` 中 `echarts` 与 `zrender` 必须同属 `echarts-lib` chunk；所有图表必须包裹 `ChartErrorBoundary`。
   - **柱折组合图同步铁律**：`bar` 与 `line` 同图共存时统一 `cubicOut`、`520ms`、`animationDelay: 0` 同步启动。
   - **切 Tab 禁止 `instance.clear()` 白屏闪断**：无法 morph 时直接 `setOption(..., { notMerge: true })` 并启用轻量入场（`420ms, delay: 0`）；深浅主题切换必须静默刷新（`animation: false`）且同帧去重；`ResizeObserver` 仅走 `rAF` 节流并关掉 `resize` 补间动画。
   - `withMotionPreference` 须用 `??` 尊重调用方显式参数；Canvas 色值通过 `getModulePalette(isDark)` / `useChartPalette` 获取，禁止直接传 CSS 变量给 ECharts。

### 3.4 TypeScript 与客户端存储规范

1. **零警告与强类型**：
   - `eslint --max-warnings=0` 强制零告警；严禁 `any`（`@typescript-eslint/no-explicit-any: error`）；未使用变量/参数以下划线 `_` 开头；生产代码禁止残留 `console.log`（仅允许 `console.warn` / `console.error`）。
2. **令牌与缓存访问安全**：
   - 前端登录令牌统一由 `web/src/api/http.ts` 的 `getAuthToken()` / `setAuthToken()` 管理，优先 `sessionStorage`（`dashboard.auth.token`），所有 `sessionStorage`/`localStorage` 读写必须包裹 `try/catch` 防止隐私模式抛错。
   - 前端 API 请求统一经 `web/src/api/http.ts`（内置 `API_BASE_URL`、`AUTH_BASE_URL`、提前 30 分钟续签逻辑与 `ApiError` 封装），禁止组件内裸写 `fetch` 或硬编码线上域名。

---

## 4. 业务术语与模块命名唯一事实源

任何新增文案、图表图例、表头、提示语、测试断言必须严格使用以下官方命名，**严禁混用旧称或随意缩写**：

| 代码键名 (`ModuleKey`) | 官方中文名称 | 单字短码 | 备注 |
| :--- | :--- | :--- | :--- |
| `zhjx` | 智慧教学 | `教` | 对应 `APP_LABEL_MAP[10005]` |
| `tysg` | 童影拾光 | `拾` | 对应 `APP_LABEL_MAP[10012]` |
| `jnc` | 成长档案 | `档` | 代码键名历史保留 `jnc`，**UI 禁止展示「纪念册」** |
| `gcjl` | 观察记录 | `观` | 对应 `APP_LABEL_MAP[10010]` |

17 项官方导航菜单名称以 `web/src/constants/nav.tsx` 与 `api/app/services/dashboard_auth.py` 的 `MENU_CATALOG` 为准：
`运营总览`、`周期数据对比`、`四模块全景分析`、`智慧教学分析`、`四模块交叉渗透`、`功能热度榜`、`用户活跃与留存`、`园所登录与活跃`、`家长参与分析`、`区域分析`、`园所明细台账`、`风险预警与诊断`、`新园冷启动`、`运营负责人看板`、`运营大屏`、`数据同步与运维`、`账号与权限管理`。

---

## 5. 历史高频 Bug 防复发红线表

以下均为本项目 Round 5 ~ Round 18 实际修复过的真实问题，**绝对禁止再次引入**：

| 风险类别 | 严禁做法（反模式） | 强制正确做法 | 对应回归守卫 |
| :--- | :--- | :--- | :--- |
| 导出/写接口越权 | 只加 `require_login`，漏掉 `require_menu_permission` 或 `require_write_auth` | 写/导出接口必须挂齐登录 + 写权限 + 菜单权限 | `api/tests/test_round17_permissions_and_refresh.py`、`test_round18_export_and_webhook_auth.py` |
| 续签并发 401 | 刷新 Token 时立即删除旧 Token | `revoke_token(old_token, grace_seconds=30)` 宽限 30s | `api/tests/test_round17_permissions_and_refresh.py` |
| 数据越权泄漏 | `apply_data_scope` 在无用户/无角色时直接返回原 `query` | 非 `/open` 且非 `open_scope()` 一律强制 `organId=-1` | `api/tests/test_round11_auth_security.py` |
| 对比度不达标 | JSX 文字色直接用 `TIER_HEX`、`--danger` 配 `--danger-soft`、手写 `rgba` | 文字用 `--tier-*-text` / `--danger-strong`，半透明用 `--*-rgb` | `web/scripts/check-hardcoded-colors.mjs` |
| 数字动画首帧闪烁 | `useCountUp` 初始状态设为 `target` 再在 `useEffect` 里重置为 0，或空值喂 `0`、小步长顿挫 | 默认 `animateOnMount=false`、改 `Cubic-Out`、少步长直出、空值不挂载 `useCountUp` | `web/src/__tests__/round14-motion.test.tsx`、`round19-motion-refinement.test.tsx` |
| 柱折脱节与切 Tab 白闪 | 柱错峰 + 折线延迟 `160ms`；切 Tab 前调用 `instance.clear()` | 组合图柱折 `0ms` 同步 `cubicOut`；去 `clear()` 走轻量 `notMerge: true` | `web/src/__tests__/round15-motion-polish.test.tsx`、`round19-motion-refinement.test.tsx` |
| 套娃重排与毛玻璃闪烁 | 三层入场动画套娃；数据卡片叠 `backdrop-filter` + `transform`；侧栏过渡 `gap/max-width/height` | 单层轻量入场；数据卡片改 `--surface-solid`；侧栏只过渡 `opacity/transform`；加载条终点 `translateX(350%)` | `web/src/__tests__/round19-motion-refinement.test.tsx`、`e2e/specs/14-sidebar-collapse-motion.spec.ts` |
| ECharts 运行时报错 | 异步动态注册组件或把 `echarts`/`zrender` 拆进不同 chunk | 保持 `echarts.ts` 同步全量注册与 `echarts-lib` 同 chunk | `web/vite.config.ts`、`web/src/components/dashboard/echarts.dark.test.ts` |
| 视图内联样式失控 | 在视图组件大量写 `style={{ ... }}` 绕过主题与响应式 | 抽离到 `src/styles/views/*.css` 并复用令牌 | `web/scripts/check-inline-styles.mjs`、`round18-polish.test.tsx` |
| 体积膨胀超预算 | 全量引入重型库导致首屏 chunk 爆表或漏产 `.gz`/`.br` | 保持按需导入与 `precompressAssets()` 预压缩插件 | `web/scripts/check-bundle-budget.mjs` |

---

## 6. Agent 标准作业流程（SOP）与强制验收门禁

### 6.1 修改前（3 步必做）

1. **先查后改**：动手前必须先读取目标文件、关联类型定义、对应 CSS 文件以及现有单测，**禁止凭记忆猜字段名、接口路径或 CSS 类名**。
2. **严控改动半径**：只改本次需求/缺陷直接相关的文件，禁止顺手格式化无关大文件、禁止擅自升级依赖版本、禁止删除已有测试或注释掉 Lint 规则。
3. **同步自查**：若改动涉及菜单、权限、色彩令牌、响应字段或部署配置，先对照第 2.3 节与第 3.1 节确认所有联动文件。

### 6.2 修改后强制验收门禁（全部通过方可交付）

**前端改动（在 `web/` 目录执行）**：

```bash
# 1. 全量静态与单元门禁（TypeScript + ESLint零告警 + 色彩与WCAG对比度 + Prettier + Vitest + Stylelint）
npm run verify

# 2. 生产构建与体积/预压缩预算门禁（index<=180KB, react-core<=200KB, utils-vendor<=120KB, antd-icons<=260KB）
npm run build && npm run check:budget

# 3. 涉及 src/components/views/ 样式改动时补跑内联样式审计
node scripts/check-inline-styles.mjs
```

> 若改动涉及登录页、响应式壳层、抽屉弹窗、动效或核心用户路径，须按影响范围补跑对应 Playwright E2E 用例（`npx playwright test e2e/specs/<对应spec>.spec.ts`）。

**后端改动（在 `api/` 目录执行）**：

```bash
# 1. 代码风格与安全静态检查
ruff check .

# 2. 全量单元测试与安全回归
pytest
```

### 6.3 交付回报规范

Agent 完成改动并交付时，必须如实汇报：
1. 修改的文件清单与核心变更点（禁止虚构未改动的逻辑）；
2. 实际执行的门禁命令及真实通过结果（若环境缺少某项运行条件如 Playwright 浏览器或外部数据库，必须明确声明「未执行及原因」，**严禁谎报已通过**）；
3. 若新增了功能或修复了 Bug，必须同步补充对应的单元测试（前端放 `web/src/__tests__/` 或同级 `.test.ts(x)`，后端放 `api/tests/`），形成长期防回归护城河。
