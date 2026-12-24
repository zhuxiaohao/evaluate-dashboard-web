/**
 * 小程序实时在线、活跃时长与页面访问采集公共 SDK（零依赖，兼容原生微信小程序 & uni-app）
 * 用法1（零配置自动初始化）：在 app.js / main.js 最顶部直接 require/import 本文件即可自动启动采集
 * 用法2（自定义配置）：MpActivityTracker.init({ baseUrl: 'https://api.21weixiao.com/evaluate', appCode: 20001 })
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MpActivityTracker = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var DEFAULT_BASE_URL = 'https://api.21weixiao.com/evaluate';
  var DEFAULT_HEARTBEAT_INTERVAL_MS = 60000;
  var MIN_IMMEDIATE_BEAT_GAP_MS = 30000;
  var SESSION_IDLE_MS = 30 * 60 * 1000;
  var VISIT_SESSION_KEY = '__mp_activity_visit_session__';
  var VISIT_SESSION_TS_KEY = '__mp_activity_visit_session_ts__';
  var ROUTE_TITLE_MAP = {
    '/pages/loading/index': '启动页',
    '/pages/login/index': '登录',
    '/pages/index/index': '童影拾光',
    '/pages/class-observation/index': '观察记录',
    '/pages/evaluation-entry/index': '评估评价',
    '/pages/teaching-app/index': '教学应用',
    '/pages/growth-record/index': '成长记录',
    '/modules/growth/pages/all-semesters/index': '全部学期',
    '/modules/growth/pages/child-detail/index': '孩子成长册',
    '/modules/growth/pages/preview/index': '成长册预览',
    '/modules/growth/pages/teacher-growth/index': '成长册',
    '/modules/growth-record/pages/archive-overview/index': '档案数据概览',
    '/modules/growth-record/pages/teacher-growth-record/index': '成长记录',
    '/modules/growth-record/pages/summary-report/index': '期末综合评估',
    '/modules/observation/pages/add-observation/index': '新建观察记录',
    '/modules/observation/pages/observation-list/index': '观察记录列表',
    '/modules/observation/pages/observation-overview/index': '观察数据概览',
    '/modules/thinking-course/pages/course-type/index': '游戏化思维课程',
    '/modules/thinking-course/pages/course-list/index': '思维课程列表',
    '/modules/thinking-course/pages/course-edit/index': '思维课程编辑',
    '/modules/thinking-course/pages/report/index': '思维课程报告',
    '/modules/speedy-task/pages/home/index': '极速评估',
    '/modules/speedy-task/pages/create/index': '创建极速评估',
    '/modules/speedy-task/pages/detail/index': '极速评估详情',
    '/modules/speedy-task/pages/overall-report/index': '极速评估总报告',
    '/modules/speedy-task/pages/single-report/index': '极速评估单人报告',
    '/modules/tongying/pages/publish/index': '分享照片'
  };
  var activeCleanup = null;
  var activeRouteHandler = null;
  var trackDurationImpl = null;
  var trackActionImpl = null;
  var trackLoginEnterImpl = null;
  var uniInterceptorInstalled = false;

  function getMpRuntime() {
    if (typeof uni !== 'undefined' && uni && typeof uni.request === 'function') return uni;
    if (typeof wx !== 'undefined' && wx && typeof wx.request === 'function') return wx;
    return null;
  }

  function defaultGetToken(mp) {
    if (!mp || typeof mp.getStorageSync !== 'function') return '';
    var keys = ['token', 'Admin-Token', 'satoken', 'access_token', 'Authorization'];
    for (var i = 0; i < keys.length; i++) {
      try {
        var raw = mp.getStorageSync(keys[i]);
        if (typeof raw === 'string') {
          var cleaned = raw.replace(/^["']|["']$/g, '').trim();
          if (cleaned) return cleaned;
        } else if (raw && typeof raw === 'object') {
          var nested = raw.token || raw.access_token || raw.Authorization;
          if (typeof nested === 'string' && nested.trim()) return nested.trim();
        }
      } catch (e) {}
    }
    return '';
  }

  function formatAuthHeader(rawToken, tokenPrefix) {
    if (!rawToken) return '';
    if (!tokenPrefix) return rawToken;
    return rawToken.indexOf(tokenPrefix) === 0 ? rawToken : tokenPrefix + rawToken;
  }

  function resolveAppCodeFromRoute(route, options, defaultAppCode) {
    if (defaultAppCode !== undefined && defaultAppCode !== null) return defaultAppCode;
    if (options && options.appCode && /^\d+$/.test(String(options.appCode))) {
      return parseInt(String(options.appCode), 10);
    }
    var lower = (route || '').toLowerCase();
    if (lower.indexOf('parent') !== -1 || lower.indexOf('patriarch') !== -1) return 20001;
    if (lower.indexOf('speedy-task') !== -1) return 10009;
    if (lower.indexOf('/modules/task') !== -1 || lower.indexOf('evaluation-entry') !== -1 || lower.indexOf('/pj') !== -1) return 10007;
    if (lower.indexOf('thinking-course') !== -1) return 10011;
    if (lower.indexOf('class-observation') !== -1 || lower.indexOf('/modules/observation') !== -1 || lower.indexOf('gcjl') !== -1) return 10010;
    if (lower.indexOf('tongying') !== -1 || lower.indexOf('/pages/index') !== -1 || lower.indexOf('tysg') !== -1) return 10012;
    if (lower.indexOf('growth-record') !== -1 || lower.indexOf('/modules/growth') !== -1 || lower.indexOf('jnc') !== -1) return 10003;
    if (lower.indexOf('zhjx') !== -1) return 10005;
    if (lower.indexOf('teaching-app') !== -1 || lower.indexOf('/modules/profile') !== -1 || lower.indexOf('/modules/login') !== -1 || lower.indexOf('/pages/loading') !== -1 || lower.indexOf('/pages/login') !== -1 || lower.indexOf('workbench') !== -1) return 10001;
    return 0;
  }

  function parsePositiveInt(val) {
    if (val === undefined || val === null) return null;
    var str = String(val).trim();
    if (!/^\d+$/.test(str)) return null;
    var num = parseInt(str, 10);
    return num > 0 ? num : null;
  }

  function collectMpPageContext(defaultAppCode) {
    var pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
    var current = pages && pages.length ? pages[pages.length - 1] : null;
    var route = (current && current.route) ? ('/' + current.route.replace(/^\/+/, '')) : '/';
    var options = (current && (current.options || (current.$page && current.$page.options))) || {};
    var activityId = parsePositiveInt(options.activityId);
    var coursewareId = parsePositiveInt(options.coursewareId);
    var genericId = parsePositiveInt(options.id);
    var themeId = parsePositiveInt(options.themeId);
    var courseId = parsePositiveInt(options.courseId) || parsePositiveInt(options.course);
    var gardenId = parsePositiveInt(options.gardenId);
    var source = (options.source ? String(options.source) : '').trim().toUpperCase();
    var appCode = resolveAppCodeFromRoute(route, options, defaultAppCode);
    var queryPairs = [];
    if (activityId) queryPairs.push('activityId=' + activityId);
    if (coursewareId) queryPairs.push('coursewareId=' + coursewareId);
    if (themeId) queryPairs.push('themeId=' + themeId);
    if (courseId) queryPairs.push('courseId=' + courseId);
    if (gardenId) queryPairs.push('gardenId=' + gardenId);
    if (!activityId && !coursewareId && !themeId && !courseId && genericId) {
      queryPairs.push('id=' + genericId);
    }
    if (source) queryPairs.push('source=' + encodeURIComponent(source));
    var fullPath = queryPairs.length ? (route + '?' + queryPairs.join('&')) : route;
    var payload = {
      appCode: appCode,
      pagePath: fullPath.slice(0, 180),
      pageTitle: (options.title || ROUTE_TITLE_MAP[route] || route).slice(0, 100)
    };
    if (gardenId) payload.gardenId = gardenId;
    if (activityId) {
      payload.bizId = activityId;
      payload.bizType = coursewareId ? 'COURSEWARE_VIEW' : 'ACTIVITY_VIEW';
    } else if (coursewareId) {
      payload.bizId = coursewareId;
      payload.bizType = 'COURSEWARE_VIEW';
    } else if (themeId) {
      payload.bizId = themeId;
      payload.bizType = 'THEME_VIEW';
    } else if (courseId) {
      payload.bizId = courseId;
      payload.bizType = 'COURSE_VIEW';
    } else if (genericId && appCode === 10005) {
      payload.bizId = genericId;
      payload.bizType = 'ACTIVITY_VIEW';
    }
    var extra = { clientType: 'MINIAPP' };
    if (courseId) extra.courseId = courseId;
    if (themeId) extra.themeId = themeId;
    if (coursewareId) extra.coursewareId = coursewareId;
    if (source) extra.source = source;
    payload.extraJson = JSON.stringify(extra);
    return payload;
  }

  function buildPageEventPayload(ctx, eventType, durationSeconds) {
    var data = {
      appCode: ctx.appCode,
      gardenId: ctx.gardenId,
      pagePath: ctx.pagePath,
      pageTitle: ctx.pageTitle,
      eventType: eventType
    };
    if (ctx.bizId) data.bizId = ctx.bizId;
    if (ctx.bizType) data.bizType = ctx.bizType;
    if (ctx.extraJson) data.extraJson = ctx.extraJson;
    if (durationSeconds !== undefined) data.durationSeconds = durationSeconds;
    return data;
  }

  /**
   * 启动小程序实时在线、活跃时长与页面行为采集
   * @param {Object} [options]
   * @param {string} [options.baseUrl='https://api.21weixiao.com/evaluate'] 网关基地址
   * @param {Function} [options.getToken] 自定义读取 Token 回调
   * @param {string} [options.headerName='Authorization'] 鉴权请求头名称
   * @param {string} [options.tokenPrefix=''] Token 前缀（默认无前缀，401 时自动尝试补 Bearer ）
   * @param {number} [options.appCode] 固定端编码（如家长端小程序传 20001），不传则按路由自动识别
   * @param {number} [options.heartbeatIntervalMs=60000] 心跳周期（毫秒）
   * @returns {Function} stop 方法
   */
  function init(options) {
    stop();
    var mp = getMpRuntime();
    if (!mp) return function () {};

    var opts = options || {};
    var baseUrl = (opts.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    var getToken = typeof opts.getToken === 'function' ? opts.getToken : function () { return defaultGetToken(mp); };
    var headerName = opts.headerName || 'Authorization';
    var tokenPrefix = opts.tokenPrefix !== undefined ? opts.tokenPrefix : '';
    var heartbeatIntervalMs = opts.heartbeatIntervalMs || DEFAULT_HEARTBEAT_INTERVAL_MS;

    var isForeground = true;
    var lastBeatAt = 0;
    var lastRoutePath = '';
    var lastRouteAt = 0;
    var useBearerFallback = false;
    // 401/403 熔断：令牌失效后停止继续上报，令牌更换后自动恢复（issues/125 B-03）
    var authBroken = false;
    var authBrokenToken = null;
    var pageEnterAt = Date.now();
    var lastPageCtx = collectMpPageContext(opts.appCode);

    function isAuthBroken() {
      if (!authBroken) return false;
      var currentToken = getToken();
      if (authBrokenToken && currentToken && authBrokenToken !== currentToken) {
        authBroken = false;
        authBrokenToken = null;
        return false;
      }
      return true;
    }

    function markAuthBroken() {
      authBroken = true;
      authBrokenToken = getToken();
    }

    function getOrRotateSessionId() {
      try {
        var existing = mp.getStorageSync(VISIT_SESSION_KEY);
        var lastTs = Number(mp.getStorageSync(VISIT_SESSION_TS_KEY) || 0);
        var now = Date.now();
        if (existing && lastTs > 0 && now - lastTs <= SESSION_IDLE_MS) {
          mp.setStorageSync(VISIT_SESSION_TS_KEY, String(now));
          return String(existing);
        }
        var nextId = 'vs_mp_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 8);
        mp.setStorageSync(VISIT_SESSION_KEY, nextId);
        mp.setStorageSync(VISIT_SESSION_TS_KEY, String(now));
        return nextId;
      } catch (e) {
        return 'vs_mp_' + Date.now().toString(36);
      }
    }

    function buildHeaders() {
      var rawToken = getToken();
      var effectivePrefix = useBearerFallback ? 'Bearer ' : tokenPrefix;
      var authValue = formatAuthHeader(rawToken, effectivePrefix);
      if (!authValue) return null;
      var headers = { 'Content-Type': 'application/json' };
      headers[headerName] = authValue;
      return headers;
    }

    function postActivity(path, payload, retriedWithBearer) {
      if (isAuthBroken()) return;
      var headers = buildHeaders();
      if (!headers) return;
      mp.request({
        url: baseUrl + path,
        method: 'POST',
        header: headers,
        data: payload || {},
        success: function (res) {
          var body = res && res.data;
          var isUnauthorized = (res && res.statusCode === 401) || (body && body.code === 401);
          var isForbidden = (res && res.statusCode === 403) || (body && body.code === 403);
          if (isUnauthorized && !retriedWithBearer && !useBearerFallback && headers[headerName] && headers[headerName].indexOf('Bearer ') !== 0) {
            useBearerFallback = true;
            postActivity(path, payload, true);
          } else if (isUnauthorized || isForbidden) {
            markAuthBroken();
          }
        },
        fail: function () {}
      });
    }

    function sendHeartbeat(force) {
      if (!isForeground || isAuthBroken()) return;
      var headers = buildHeaders();
      if (!headers) return;
      var now = Date.now();
      if (force && now - lastBeatAt < MIN_IMMEDIATE_BEAT_GAP_MS) return;
      var elapsedSec = pageEnterAt > 0
        ? Math.max(0, Math.min(1800, Math.round((now - pageEnterAt) / 1000)))
        : 0;
      lastBeatAt = now;
      pageEnterAt = now;
      var payload = collectMpPageContext(opts.appCode);
      payload.durationSeconds = elapsedSec;
      payload.eventType = 'HEARTBEAT';
      payload.sessionId = getOrRotateSessionId();
      postActivity('/system/activity/heartbeat', payload);
    }

    function flushRouteLeaveAndEnter() {
      if (lastBeatAt === 0 && getToken()) {
        sendHeartbeat(true);
      }
      var nextCtx = collectMpPageContext(opts.appCode);
      var now = Date.now();
      if (nextCtx.pagePath === lastPageCtx.pagePath) return;
      if (nextCtx.pagePath === lastRoutePath && now - lastRouteAt < 200) return;
      lastRoutePath = nextCtx.pagePath;
      lastRouteAt = now;
      var sessionId = getOrRotateSessionId();
      if (lastPageCtx.pagePath && lastPageCtx.pagePath !== '/') {
        var stayedSec = Math.round((now - pageEnterAt) / 1000);
        if (stayedSec >= 1) {
          var leavePayload = buildPageEventPayload(lastPageCtx, 'LEAVE', Math.min(1800, stayedSec));
          leavePayload.sessionId = sessionId;
          postActivity('/system/activity/leave', leavePayload);
        }
      }
      pageEnterAt = now;
      lastPageCtx = nextCtx;
      var viewPayload = buildPageEventPayload(nextCtx, 'PAGE_VIEW');
      viewPayload.sessionId = sessionId;
      postActivity('/system/activity/heartbeat', viewPayload);
    }

    // 1. 监听小程序前后台切换（原生 wx / uni 均支持）
    var onAppShowHandler = function () {
      isForeground = true;
      pageEnterAt = Date.now();
      sendHeartbeat(true);
    };
    var onAppHideHandler = function () {
      isForeground = false;
      if (!lastPageCtx.pagePath || lastPageCtx.pagePath === '/') return;
      var stayedSec = Math.round((Date.now() - pageEnterAt) / 1000);
      pageEnterAt = Date.now();
      if (stayedSec < 1) return;
      var leavePayload = buildPageEventPayload(lastPageCtx, 'LEAVE', Math.min(1800, stayedSec));
      leavePayload.sessionId = getOrRotateSessionId();
      postActivity('/system/activity/leave', leavePayload);
    };

    if (typeof mp.onAppShow === 'function') mp.onAppShow(onAppShowHandler);
    if (typeof mp.onAppHide === 'function') mp.onAppHide(onAppHideHandler);

    // 2. 通过模块级指针转发路由事件，避免重复 init() 时绑定旧闭包
    activeRouteHandler = flushRouteLeaveAndEnter;
    var origPage = typeof Page === 'function' ? Page : null;
    if (origPage && !origPage.__mpActivityWrapped) {
      var wrappedPage = function (pageConfig) {
        var origOnShow = pageConfig && pageConfig.onShow;
        pageConfig = pageConfig || {};
        pageConfig.onShow = function () {
          if (typeof origOnShow === 'function') {
            origOnShow.apply(this, arguments);
          }
          setTimeout(function () {
            if (typeof activeRouteHandler === 'function') activeRouteHandler();
          }, 0);
        };
        return origPage(pageConfig);
      };
      wrappedPage.__mpActivityWrapped = true;
      Page = wrappedPage;
    }

    // 3. uni-app 路由跳转拦截兜底（单次注册，通过 activeRouteHandler 转发）
    if (!uniInterceptorInstalled && typeof uni !== 'undefined' && uni && typeof uni.addInterceptor === 'function') {
      uniInterceptorInstalled = true;
      var navMethods = ['navigateTo', 'redirectTo', 'switchTab', 'reLaunch', 'navigateBack'];
      for (var i = 0; i < navMethods.length; i++) {
        try {
          uni.addInterceptor(navMethods[i], {
            complete: function () {
              setTimeout(function () {
                if (typeof activeRouteHandler === 'function') activeRouteHandler();
              }, 50);
            }
          });
        } catch (e) {}
      }
    }

    trackDurationImpl = function (input) {
      if (!input || !input.bizId) return;
      var rawDur = input.durationSeconds !== undefined && input.durationSeconds !== null ? Number(input.durationSeconds) : 60;
      if (!isFinite(rawDur) || rawDur <= 0) return;
      var ctx = collectMpPageContext(opts.appCode);
      var extra = { clientType: input.clientType || 'MINIAPP' };
      if (input.courseId) extra.courseId = input.courseId;
      if (input.themeId) extra.themeId = input.themeId;
      if (input.moduleId) extra.moduleId = input.moduleId;
      if (input.coursewareId) extra.coursewareId = input.coursewareId;
      if (input.resourceType) extra.resourceType = String(input.resourceType).toUpperCase();
      if (input.resourceName) extra.resourceName = String(input.resourceName).slice(0, 100);
      if (input.source) extra.source = String(input.source).toUpperCase();
      var payload = {
        appCode: input.appCode || ctx.appCode || 10001,
        gardenId: input.gardenId || ctx.gardenId,
        pagePath: input.pagePath || ctx.pagePath,
        pageTitle: (input.bizName || ctx.pageTitle || '').slice(0, 100),
        bizId: input.bizId,
        bizType: input.bizType || 'COURSEWARE_VIEW',
        bizName: input.bizName,
        durationSeconds: Math.max(1, Math.min(1800, Math.round(rawDur))),
        eventType: input.eventType || 'HEARTBEAT',
        sessionId: getOrRotateSessionId()
      };
      payload.extraJson = JSON.stringify(extra);
      postActivity(payload.eventType === 'LEAVE' ? '/system/activity/leave' : '/system/activity/heartbeat', payload);
    };

    trackActionImpl = function (input) {
      if (!input || !input.bizType) return;
      var ctx = collectMpPageContext(opts.appCode);
      var extra = { clientType: input.clientType || 'MINIAPP' };
      if (input.courseId) extra.courseId = input.courseId;
      if (input.themeId) extra.themeId = input.themeId;
      if (input.moduleId) extra.moduleId = input.moduleId;
      if (input.coursewareId) extra.coursewareId = input.coursewareId;
      if (input.resourceType) extra.resourceType = String(input.resourceType).toUpperCase();
      if (input.resourceName) extra.resourceName = String(input.resourceName).slice(0, 100);
      if (input.triggerType) extra.triggerType = String(input.triggerType).toUpperCase();
      if (input.action) extra.action = String(input.action).toUpperCase();
      if (input.channel) extra.channel = String(input.channel).toUpperCase();
      if (input.source) extra.source = String(input.source).toUpperCase();
      var payload = {
        appCode: input.appCode || ctx.appCode || 10001,
        gardenId: input.gardenId || ctx.gardenId,
        pagePath: input.pagePath || ctx.pagePath,
        pageTitle: (input.bizName || ctx.pageTitle || '').slice(0, 100),
        bizType: String(input.bizType).toUpperCase(),
        bizName: input.bizName,
        eventType: 'ACTION',
        sessionId: getOrRotateSessionId()
      };
      if (input.bizId) payload.bizId = input.bizId;
      payload.extraJson = JSON.stringify(extra);
      postActivity('/system/activity/heartbeat', payload);
    };

    trackLoginEnterImpl = function () {
      var ctx = collectMpPageContext(opts.appCode);
      var payload = buildPageEventPayload(ctx, 'LOGIN_ENTER');
      payload.sessionId = getOrRotateSessionId();
      postActivity('/system/activity/heartbeat', payload);
    };

    var timer = setInterval(function () {
      sendHeartbeat(false);
    }, heartbeatIntervalMs);

    sendHeartbeat(true);
    if (lastPageCtx.pagePath && lastPageCtx.pagePath !== '/') {
      var initViewPayload = buildPageEventPayload(lastPageCtx, 'PAGE_VIEW');
      initViewPayload.sessionId = getOrRotateSessionId();
      postActivity('/system/activity/heartbeat', initViewPayload);
    }

    activeCleanup = function () {
      clearInterval(timer);
      if (activeRouteHandler === flushRouteLeaveAndEnter) activeRouteHandler = null;
      if (typeof mp.offAppShow === 'function') mp.offAppShow(onAppShowHandler);
      if (typeof mp.offAppHide === 'function') mp.offAppHide(onAppHideHandler);
      activeCleanup = null;
      trackDurationImpl = null;
      trackActionImpl = null;
      trackLoginEnterImpl = null;
    };

    return stop;
  }

  function stop() {
    if (typeof activeCleanup === 'function') {
      activeCleanup();
    }
  }

  /** 显式上报智慧教学等业务停留时长（支持 KC 教材 source 与直接传 bizId） */
  function trackDuration(input) {
    if (!input || typeof trackDurationImpl !== 'function') return;
    trackDurationImpl(input);
  }

  /** 显式上报小程序业务关键动作（不计入停留时长） */
  function trackAction(input) {
    if (!input || typeof trackActionImpl !== 'function') return;
    trackActionImpl(input);
  }

  /** 上报小程序登录进入系统事件 */
  function trackLoginEnter() {
    if (typeof trackLoginEnterImpl !== 'function') return;
    trackLoginEnterImpl();
  }

  var api = {
    init: init,
    stop: stop,
    trackDuration: trackDuration,
    trackAction: trackAction,
    trackLoginEnter: trackLoginEnter
  };

  if (getMpRuntime() && !(typeof globalThis !== 'undefined' && globalThis.__MP_ACTIVITY_AUTO_INIT__ === false)) {
    init();
  }

  return api;
}));
