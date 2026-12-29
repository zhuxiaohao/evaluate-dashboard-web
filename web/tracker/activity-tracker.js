/**
 * 实时在线用户心跳采集公共 SDK（零框架依赖，支持 UMD：<script> 全局引入 & Vite/Webpack 模块引入）
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ActivityTracker = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var PROD_API_PREFIX = '/evaluate';
  var FALLBACK_PROD_API_PREFIX = 'https://api.21weixiao.com/evaluate';
  // 若测试环境有独立网关域名，可在此填写（如 'https://test-api.21weixiao.com/evaluate'）；留空则自动探测当前测试域名代理前缀
  var TEST_API_PREFIX = '';
  var DEFAULT_HEARTBEAT_INTERVAL_MS = 60000;
  var DEFAULT_IDLE_THRESHOLD_MS = 3 * 60 * 1000;
  var ZHJX_IDLE_THRESHOLD_MS = 5 * 60 * 1000;
  var READING_PATH_RE = /\/(zhjx|detail|evaluate|jnc|gcjl|bkhome|aihome|ybk|report|albumfilp|webarchive)/i;
  var DEFAULT_INTERACT_THROTTLE_MS = 2000;
  var MIN_IMMEDIATE_BEAT_GAP_MS = 30000;
  var PROBE_PREFIX_CACHE_KEY = '__activity_api_prefix_v4__';
  var LOCAL_PREFIX_CANDIDATES = ['/evaluate', '', '/prod-api', '/api', '/dev-api'];
  var activeCleanup = null;
  var trackFeatureImpl = null;
  var trackDurationImpl = null;
  var trackActionImpl = null;
  var trackLoginEnterImpl = null;
  var currentScriptEl = typeof document !== 'undefined' ? document.currentScript : null;

  function isNonProdHost(hostname) {
    if (!hostname) return true;
    var host = hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0') return true;
    if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
    return /(^|[.-])(test|dev|uat|sit|pre|staging|local)([.-]|$)/.test(host);
  }

  function readCookie(name) {
    try {
      var m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : '';
    } catch (e) {
      return '';
    }
  }

  function defaultGetTokenInfo() {
    var sources = [
      ['sessionStorage.token', function () { return window.sessionStorage.getItem('token'); }],
      ['localStorage.token', function () { return window.localStorage.getItem('token'); }],
      ['localStorage.Admin-Token', function () { return window.localStorage.getItem('Admin-Token'); }],
      ['localStorage.satoken', function () { return window.localStorage.getItem('satoken'); }],
      ['cookie.satoken', function () { return readCookie('satoken'); }],
      ['cookie.Admin-Token', function () { return readCookie('Admin-Token'); }],
      ['cookie.token', function () { return readCookie('token'); }]
    ];
    for (var i = 0; i < sources.length; i++) {
      try {
        var raw = sources[i][1]();
        var cleaned = raw ? raw.replace(/^["']|["']$/g, '').trim() : '';
        if (cleaned) {
          return { source: sources[i][0], token: cleaned };
        }
      } catch (e) {}
    }
    return { source: 'none', token: '' };
  }

  function defaultGetToken() {
    return defaultGetTokenInfo().token;
  }

  function formatAuthHeader(rawToken, tokenPrefix) {
    if (!rawToken) return '';
    if (!tokenPrefix) return rawToken;
    return rawToken.indexOf(tokenPrefix) === 0 ? rawToken : tokenPrefix + rawToken;
  }

  /**
   * 启动实时在线心跳采集（默认只需 sessionStorage 中的 token，可无参调用）
   * @param {Object} [options]
   * @param {string} [options.apiPrefix=''] 接口代理前缀，例如 '/prod-api' 或 '/api'
   * @param {Function} [options.getToken] 获取登录 Token 的回调；默认读取 sessionStorage.getItem('token')
   * @param {string} [options.headerName='Authorization'] 鉴权请求头名称
   * @param {string} [options.tokenPrefix='Bearer '] Token 前缀，若无需前缀传 ''
   * @param {number} [options.heartbeatIntervalMs=60000] 心跳周期（毫秒）
   * @param {number} [options.idleThresholdMs=60000] 无交互挂机判定阈值（毫秒）
   * @returns {Function} stop 方法，退出登录或组件卸载时调用
   */
  function init(options) {
    stop();
    var opts = options || {};
    var hasExplicitPrefix = opts.apiPrefix !== undefined && opts.apiPrefix !== null && opts.apiPrefix !== '';
    var nonProd = isNonProdHost(typeof window !== 'undefined' && window.location ? window.location.hostname : '');
    var resolvedPrefix = null;
    if (hasExplicitPrefix) {
      resolvedPrefix = opts.apiPrefix.replace(/\/+$/, '');
    } else if (!nonProd) {
      var host = (typeof window !== 'undefined' && window.location && window.location.hostname) || '';
      resolvedPrefix = (host.indexOf('21weixiao.com') !== -1 ? PROD_API_PREFIX : FALLBACK_PROD_API_PREFIX).replace(/\/+$/, '');
    } else if (TEST_API_PREFIX) {
      resolvedPrefix = TEST_API_PREFIX.replace(/\/+$/, '');
    } else {
      resolvedPrefix = readCachedPrefix();
    }
    var getToken = typeof opts.getToken === 'function' ? opts.getToken : defaultGetToken;
    var headerName = opts.headerName || 'Authorization';
    var tokenPrefix = opts.tokenPrefix !== undefined ? opts.tokenPrefix : '';
    var heartbeatIntervalMs = opts.heartbeatIntervalMs || DEFAULT_HEARTBEAT_INTERVAL_MS;
    var idleThresholdMs = opts.idleThresholdMs || DEFAULT_IDLE_THRESHOLD_MS;

    var lastInteractAt = Date.now();
    var lastThrottleAt = 0;
    var lastBeatAt = 0;
    var useBearerFallback = false;
    var probingPromise = null;
    var pendingPageEvents = [];
    // 401/403 熔断：令牌失效后停止每 60s 刷鉴权失败，令牌更换后自动恢复（issues/125 B-03）
    var authBroken = false;
    var authBrokenToken = null;
    var SESSION_IDLE_MS = 30 * 60 * 1000;
    var VISIT_SESSION_KEY = '__activity_visit_session__';
    var VISIT_SESSION_TS_KEY = '__activity_visit_session_ts__';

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
      pendingPageEvents.length = 0;
    }

    function getOrRotateSessionId() {
      // 优先 sessionStorage：多标签页会话隔离，避免共享 localStorage 导致访问串号（issues/125 B-03）
      var storage = null;
      try {
        storage = window.sessionStorage || window.localStorage;
      } catch (e) {}
      try {
        var existing = storage.getItem(VISIT_SESSION_KEY);
        var lastTs = Number(storage.getItem(VISIT_SESSION_TS_KEY) || 0);
        var now = Date.now();
        if (existing && lastTs > 0 && now - lastTs <= SESSION_IDLE_MS) {
          storage.setItem(VISIT_SESSION_TS_KEY, String(now));
          return existing;
        }
        var nextId = 'vs_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 8);
        storage.setItem(VISIT_SESSION_KEY, nextId);
        storage.setItem(VISIT_SESSION_TS_KEY, String(now));
        return nextId;
      } catch (e) {
        return 'vs_' + Date.now().toString(36);
      }
    }

    function readCachedPrefix() {
      try {
        return window.sessionStorage.getItem(PROBE_PREFIX_CACHE_KEY);
      } catch (e) {
        return null;
      }
    }

    function parseQueryParam(searchStr, key) {
      if (!searchStr) return '';
      var m = searchStr.match(new RegExp('[?&]' + key + '=([^&#]*)'));
      if (!m) return '';
      try {
        return decodeURIComponent(m[1]);
      } catch (e) {
        return m[1];
      }
    }

    function resolveAppCodeFromUrl(fullPath) {
      if (opts.appCode !== undefined && opts.appCode !== null) return opts.appCode;
      var qApp = parseQueryParam(window.location.search, 'appCode') || parseQueryParam(window.location.hash, 'appCode');
      if (qApp && /^\d+$/.test(qApp)) return parseInt(qApp, 10);
      var lower = (fullPath || '').toLowerCase();
      if (lower.indexOf('/aihome') !== -1) return 10013;
      if (lower.indexOf('/bkhome') !== -1) return 10002;
      if (lower.indexOf('/ybkhome') !== -1 || lower.indexOf('/ybkmyhome') !== -1) return 10004;
      if (lower.indexOf('/ybkcdashboard') !== -1 || lower.indexOf('/ybkmgt') !== -1 || lower.indexOf('/zhjx/ybk') !== -1) return 10008;
      if (lower.indexOf('/dashboard/resource') !== -1) return 10006;
      if (lower.indexOf('/evaluate-speed') !== -1 || lower.indexOf('/evaluatereportshare') !== -1 || lower.indexOf('/evaluatesummaryreportshare') !== -1) return 10009;
      if (lower.indexOf('/evaluatehome') !== -1 || lower.indexOf('/evaluateindexintroduce') !== -1 || lower.indexOf('/pj') !== -1) return 10007;
      if (lower.indexOf('/thinking-webview') !== -1) return 10011;
      if (lower.indexOf('/gcjl') !== -1) return 10010;
      if (lower.indexOf('/tysg') !== -1) return 10012;
      if (lower.indexOf('/jnc') !== -1 || lower.indexOf('/albumfilp') !== -1 || lower.indexOf('/webarchive') !== -1 || lower.indexOf('/styletemplatespreview') !== -1) return 10003;
      if (lower.indexOf('/zhjx') !== -1) return 10005;
      if (lower.indexOf('/workbench') !== -1 || lower.indexOf('/dashboard') !== -1) return 10001;
      return 0;
    }

    function parsePositiveInt(val) {
      if (!val || !/^\d+$/.test(String(val).trim())) return null;
      var num = parseInt(String(val).trim(), 10);
      return num > 0 ? num : null;
    }

    function readParam(search, hash, key) {
      return parseQueryParam(search, key) || parseQueryParam(hash, key);
    }

    function collectPageContext() {
      var hash = (typeof window !== 'undefined' && window.location && window.location.hash) || '';
      var pathname = (typeof window !== 'undefined' && window.location && window.location.pathname) || '/';
      var search = (typeof window !== 'undefined' && window.location && window.location.search) || '';
      var fullPath = (hash ? hash.replace(/^#/, '') : pathname) || '/';
      var cleanPath = fullPath.split('?')[0] || '/';
      var activityId = parsePositiveInt(readParam(search, hash, 'activityId'));
      var coursewareId = parsePositiveInt(readParam(search, hash, 'coursewareId'));
      var genericId = parsePositiveInt(readParam(search, hash, 'id'));
      var moduleId = parsePositiveInt(readParam(search, hash, 'moduleId'));
      var themeId = parsePositiveInt(readParam(search, hash, 'themeId'));
      var courseId = parsePositiveInt(readParam(search, hash, 'courseId')) || parsePositiveInt(readParam(search, hash, 'course'));
      var gardenId = parsePositiveInt(readParam(search, hash, 'gardenId'));
      var source = (readParam(search, hash, 'source') || '').trim().toUpperCase();
      var resourceType = (readParam(search, hash, 'resourceType') || '').trim().toUpperCase();
      var resourceName = (readParam(search, hash, 'resourceName') || '').trim();
      var appCode = resolveAppCodeFromUrl(fullPath);
      var queryPairs = [];
      if (activityId) queryPairs.push('activityId=' + activityId);
      if (coursewareId) queryPairs.push('coursewareId=' + coursewareId);
      if (moduleId) queryPairs.push('moduleId=' + moduleId);
      if (themeId) queryPairs.push('themeId=' + themeId);
      if (courseId) queryPairs.push('courseId=' + courseId);
      if (gardenId) queryPairs.push('gardenId=' + gardenId);
      if (!activityId && !coursewareId && !themeId && !courseId && genericId) {
        queryPairs.push('id=' + genericId);
      }
      if (source) queryPairs.push('source=' + encodeURIComponent(source));
      var trackedPath = queryPairs.length ? (cleanPath + '?' + queryPairs.join('&')) : cleanPath;
      var payload = {
        appCode: appCode,
        pagePath: trackedPath.slice(0, 180),
        pageTitle: ((typeof document !== 'undefined' && document.title) || cleanPath).slice(0, 100)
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
      } else if (genericId && (appCode === 10005 || appCode === 10008)) {
        payload.bizId = genericId;
        payload.bizType = 'ACTIVITY_VIEW';
      }
      var extra = { clientType: 'PC' };
      if (courseId) extra.courseId = courseId;
      if (themeId) extra.themeId = themeId;
      if (moduleId) extra.moduleId = moduleId;
      if (coursewareId) extra.coursewareId = coursewareId;
      if (resourceType) extra.resourceType = resourceType;
      if (resourceName) extra.resourceName = resourceName.slice(0, 100);
      if (source) extra.source = source;
      payload.extraJson = JSON.stringify(extra);
      return payload;
    }

    function hasPlayingMedia() {
      try {
        if (typeof document === 'undefined' || !document.querySelectorAll) return false;
        var list = document.querySelectorAll('video, audio');
        for (var k = 0; k < list.length; k++) {
          if (list[k] && !list[k].paused && !list[k].ended) return true;
        }
      } catch (e) {}
      return false;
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

    function writeCachedPrefix(prefix) {
      try {
        window.sessionStorage.setItem(PROBE_PREFIX_CACHE_KEY, prefix);
      } catch (e) {}
    }

    function postActivityWithPrefix(prefix, path, headers, payload, retriedWithBearer) {
      if (isAuthBroken()) return Promise.resolve(null);
      var url = prefix + path;
      return fetch(url, {
        method: 'POST',
        headers: headers,
        credentials: 'include',
        keepalive: path.indexOf('/leave') !== -1 || (payload && payload.eventType === 'ACTION'),
        body: JSON.stringify(payload || {})
      }).then(function (res) {
        if (!res) return res;
        if (res.status === 401 || res.status === 403) {
          if (res.status === 401 && !retriedWithBearer && !useBearerFallback && headers[headerName] && headers[headerName].indexOf('Bearer ') !== 0) {
            useBearerFallback = true;
            var retryHeaders = { 'Content-Type': 'application/json' };
            retryHeaders[headerName] = 'Bearer ' + headers[headerName];
            return postActivityWithPrefix(prefix, path, retryHeaders, payload, true).then(function (retryRes) {
              if (retryRes && (retryRes.status === 401 || retryRes.status === 403)) markAuthBroken();
              return retryRes;
            });
          }
          markAuthBroken();
          return res;
        }
        if (res.ok) {
          res.clone().json().then(function (body) {
            if (body && (body.code === 401 || body.code === 403)) {
              if (body.code === 401 && !retriedWithBearer && !useBearerFallback && headers[headerName] && headers[headerName].indexOf('Bearer ') !== 0) {
                useBearerFallback = true;
                var retryHeaders = { 'Content-Type': 'application/json' };
                retryHeaders[headerName] = 'Bearer ' + headers[headerName];
                return postActivityWithPrefix(prefix, path, retryHeaders, payload, true).catch(function () {});
              } else {
                markAuthBroken();
              }
            }
          }).catch(function () {});
        }
        return res;
      });
    }

    function postHeartbeatWithPrefix(prefix, headers, payload, retriedWithBearer) {
      return postActivityWithPrefix(prefix, '/system/activity/heartbeat', headers, payload, retriedWithBearer);
    }

    function flushPendingPageEvents() {
      if (resolvedPrefix === null || !pendingPageEvents.length) return;
      var headers = buildHeaders();
      if (!headers) return;
      var queue = pendingPageEvents.splice(0, pendingPageEvents.length);
      for (var q = 0; q < queue.length; q++) {
        postActivityWithPrefix(resolvedPrefix, queue[q].path, headers, queue[q].payload).catch(function () {});
      }
    }

    function detectAndSendHeartbeat(headers, payload) {
      if (probingPromise) return probingPromise;
      var index = 0;
      function tryNext() {
        if (index >= LOCAL_PREFIX_CANDIDATES.length) {
          return Promise.resolve();
        }
        var candidate = LOCAL_PREFIX_CANDIDATES[index++];
        return postHeartbeatWithPrefix(candidate, headers, payload)
          .then(function (res) {
            var contentType = (res && res.headers && res.headers.get('content-type')) || '';
            if (res && res.status !== 404 && contentType.indexOf('application/json') !== -1) {
              resolvedPrefix = candidate;
              writeCachedPrefix(candidate);
              flushPendingPageEvents();
              return;
            }
            return tryNext();
          })
          .catch(function () {
            return tryNext();
          });
      }
      probingPromise = tryNext().then(
        function () { probingPromise = null; },
        function () { probingPromise = null; }
      );
      return probingPromise;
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

    function sendHeartbeat(force) {
      if (isAuthBroken()) return;
      var headers = buildHeaders();
      if (!headers) return;
      if (document.visibilityState !== 'visible') return;
      var now = Date.now();
      var payload = collectPageContext();
      var isReadingPage = payload.appCode === 10005 || READING_PATH_RE.test(payload.pagePath || '');
      var effectiveIdleMs = opts.idleThresholdMs
        ? idleThresholdMs
        : (isReadingPage ? ZHJX_IDLE_THRESHOLD_MS : idleThresholdMs);
      if (!force && now - lastInteractAt > effectiveIdleMs && !hasPlayingMedia()) return;
      if (force && now - lastBeatAt < MIN_IMMEDIATE_BEAT_GAP_MS) return;

      // 强刷心跳同样结算上次进入以来的停留时长，避免吞掉未上报秒数（issues/125 B-03）
      var elapsedSec = pageEnterAt > 0
        ? Math.max(0, Math.min(1800, Math.round((now - pageEnterAt) / 1000)))
        : 0;
      lastBeatAt = now;
      pageEnterAt = now;
      payload.durationSeconds = elapsedSec;
      payload.eventType = 'HEARTBEAT';
      payload.sessionId = getOrRotateSessionId();

      try {
        if (resolvedPrefix !== null) {
          postHeartbeatWithPrefix(resolvedPrefix, headers, payload).catch(function () {});
        } else {
          detectAndSendHeartbeat(headers, payload);
        }
      } catch (e) {}
    }

    var pageEnterAt = Date.now();
    var lastPageCtx = collectPageContext();

    function sendPageEvent(path, payload) {
      if (isAuthBroken()) return;
      var headers = buildHeaders();
      if (!headers) return;
      if (resolvedPrefix === null) {
        if (pendingPageEvents.length < 20) pendingPageEvents.push({ path: path, payload: payload });
        var probePayload = {
          appCode: (payload && payload.appCode) || 0,
          pagePath: (payload && payload.pagePath) || '/',
          pageTitle: (payload && payload.pageTitle) || '',
          eventType: 'HEARTBEAT',
          durationSeconds: 0,
          sessionId: getOrRotateSessionId()
        };
        detectAndSendHeartbeat(headers, probePayload);
        return;
      }
      try {
        postActivityWithPrefix(resolvedPrefix, path, headers, payload).catch(function () {});
      } catch (e) {}
    }

    function onRouteChange() {
      var nextCtx = collectPageContext();
      if (nextCtx.pagePath === lastPageCtx.pagePath) return;
      var stayedSec = Math.max(1, Math.min(1800, Math.round((Date.now() - pageEnterAt) / 1000)));
      sendPageEvent('/system/activity/leave', buildPageEventPayload(lastPageCtx, 'LEAVE', stayedSec));
      pageEnterAt = Date.now();
      lastPageCtx = nextCtx;
      sendPageEvent('/system/activity/heartbeat', buildPageEventPayload(nextCtx, 'PAGE_VIEW'));
    }

    function markInteract() {
      var now = Date.now();
      if (now - lastThrottleAt < DEFAULT_INTERACT_THROTTLE_MS) return;
      lastThrottleAt = now;
      lastInteractAt = now;
      if (lastBeatAt === 0 && getToken()) {
        sendHeartbeat(true);
      }
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') {
        lastInteractAt = Date.now();
        pageEnterAt = Date.now();
        sendHeartbeat(true);
      } else {
        var stayedSec = Math.max(1, Math.min(1800, Math.round((Date.now() - pageEnterAt) / 1000)));
        pageEnterAt = Date.now();
        sendPageEvent('/system/activity/leave', buildPageEventPayload(lastPageCtx, 'LEAVE', stayedSec));
      }
    }

    function onPageHide() {
      if (isAuthBroken()) return;
      var elapsedSec = Math.round((Date.now() - pageEnterAt) / 1000);
      if (elapsedSec < 1) return;
      var stayedSec = Math.min(1800, elapsedSec);
      var leavePayload = buildPageEventPayload(lastPageCtx, 'LEAVE', stayedSec);
      leavePayload.sessionId = getOrRotateSessionId();
      var headers = buildHeaders();
      // sendBeacon 无法携带 Authorization 头，统一改用 keepalive fetch（issues/125 B-03）
      if (resolvedPrefix !== null && headers && typeof fetch === 'function') {
        try {
          fetch(resolvedPrefix + '/system/activity/leave', {
            method: 'POST',
            headers: headers,
            credentials: 'include',
            keepalive: true,
            body: JSON.stringify(leavePayload)
          }).catch(function () {});
          pageEnterAt = Date.now();
          return;
        } catch (e) {}
      }
      sendPageEvent('/system/activity/leave', leavePayload);
      pageEnterAt = Date.now();
    }

    var interactEvents = ['click', 'keydown', 'scroll', 'touchstart'];
    for (var i = 0; i < interactEvents.length; i++) {
      window.addEventListener(interactEvents[i], markInteract, { passive: true });
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    var stopped = false;
    var routeChangeTimer = null;
    var origPushState = typeof history !== 'undefined' && history.pushState ? history.pushState : null;
    var origReplaceState = typeof history !== 'undefined' && history.replaceState ? history.replaceState : null;
    var wrappedPushState = null;
    var wrappedReplaceState = null;
    function scheduleRouteChange() {
      if (stopped) return;
      if (routeChangeTimer !== null) window.clearTimeout(routeChangeTimer);
      routeChangeTimer = window.setTimeout(function () {
        routeChangeTimer = null;
        if (!stopped) onRouteChange();
      }, 0);
    }
    if (origPushState) {
      wrappedPushState = function () {
        var ret = origPushState.apply(this, arguments);
        scheduleRouteChange();
        return ret;
      };
      history.pushState = wrappedPushState;
    }
    if (origReplaceState) {
      wrappedReplaceState = function () {
        var ret = origReplaceState.apply(this, arguments);
        scheduleRouteChange();
        return ret;
      };
      history.replaceState = wrappedReplaceState;
    }
    trackFeatureImpl = function (featureKey, featureName, moduleName) {
      var ctx = collectPageContext();
      var sessionId = getOrRotateSessionId();
      var payload = buildPageEventPayload(ctx, 'PAGE_VIEW');
      if (featureName) payload.pageTitle = String(featureName).slice(0, 100);
      payload.sessionId = sessionId;
      var mergedExtra = {};
      if (ctx.extraJson) {
        try {
          mergedExtra = JSON.parse(ctx.extraJson) || {};
        } catch (e) {}
      }
      mergedExtra.featureKey = featureKey;
      mergedExtra.featureName = featureName || featureKey;
      mergedExtra.moduleName = moduleName || '';
      mergedExtra.sessionId = sessionId;
      mergedExtra.pagePath = ctx.pagePath;
      payload.extraJson = JSON.stringify(mergedExtra);
      sendPageEvent('/system/activity/heartbeat', payload);
    };

    trackDurationImpl = function (input) {
      if (!input || !input.bizId) return;
      var rawDur = input.durationSeconds !== undefined && input.durationSeconds !== null ? Number(input.durationSeconds) : 60;
      if (!isFinite(rawDur) || rawDur <= 0) return;
      var ctx = collectPageContext();
      var extra = { clientType: input.clientType || 'PC' };
      if (input.courseId) extra.courseId = input.courseId;
      if (input.themeId) extra.themeId = input.themeId;
      if (input.moduleId) extra.moduleId = input.moduleId;
      if (input.coursewareId) extra.coursewareId = input.coursewareId;
      if (input.resourceType) extra.resourceType = String(input.resourceType).toUpperCase();
      if (input.resourceName) extra.resourceName = String(input.resourceName).slice(0, 100);
      if (input.channel) extra.channel = String(input.channel).toUpperCase();
      if (input.durationSource) extra.durationSource = String(input.durationSource).toUpperCase();
      if (input.source) extra.source = String(input.source).toUpperCase();
      var payload = {
        appCode: input.appCode || ctx.appCode || 10005,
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
      sendPageEvent(payload.eventType === 'LEAVE' ? '/system/activity/leave' : '/system/activity/heartbeat', payload);
    };

    trackActionImpl = function (input) {
      if (!input || !input.bizType) return;
      var ctx = collectPageContext();
      var extra = { clientType: input.clientType || 'PC' };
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
        appCode: input.appCode || ctx.appCode || 10005,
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
      sendPageEvent('/system/activity/heartbeat', payload);
    };

    trackLoginEnterImpl = function () {
      var ctx = collectPageContext();
      var payload = buildPageEventPayload(ctx, 'LOGIN_ENTER');
      payload.sessionId = getOrRotateSessionId();
      sendPageEvent('/system/activity/heartbeat', payload);
    };

    var timer = window.setInterval(function () {
      sendHeartbeat(false);
    }, heartbeatIntervalMs);

    sendHeartbeat(true);
    var initViewPayload = buildPageEventPayload(lastPageCtx, 'PAGE_VIEW');
    initViewPayload.sessionId = getOrRotateSessionId();
    sendPageEvent('/system/activity/heartbeat', initViewPayload);

    activeCleanup = function () {
      stopped = true;
      if (routeChangeTimer !== null) {
        window.clearTimeout(routeChangeTimer);
        routeChangeTimer = null;
      }
      window.clearInterval(timer);
      for (var j = 0; j < interactEvents.length; j++) {
        window.removeEventListener(interactEvents[j], markInteract);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
      if (origPushState && typeof history !== 'undefined' && history.pushState === wrappedPushState) {
        history.pushState = origPushState;
      }
      if (origReplaceState && typeof history !== 'undefined' && history.replaceState === wrappedReplaceState) {
        history.replaceState = origReplaceState;
      }
      activeCleanup = null;
      trackFeatureImpl = null;
      trackDurationImpl = null;
      trackActionImpl = null;
      trackLoginEnterImpl = null;
    };

    return stop;
  }

  /**
   * 停止心跳采集并清理监听与定时器
   */
  function stop() {
    if (typeof activeCleanup === 'function') {
      activeCleanup();
    }
  }

  /**
   * 上报功能级页面切换（切换 Tab / 打开抽屉等），携带 featureKey / featureName / moduleName
   * @param {string} featureKey 功能标识
   * @param {string} featureName 功能名称
   * @param {string} [moduleName] 所属模块名称
   */
  function trackFeature(featureKey, featureName, moduleName) {
    if (!featureKey || typeof trackFeatureImpl !== 'function') return;
    trackFeatureImpl(featureKey, featureName, moduleName);
  }

  /**
   * 显式上报智慧教学等业务停留时长（不依赖 URL 参数匹配，避免漏记 KC 活动与课件 ID）
   * @param {Object} input
   */
  function trackDuration(input) {
    if (!input || typeof trackDurationImpl !== 'function') return;
    trackDurationImpl(input);
  }

  /**
   * 显式上报智慧教学等业务动作（去查看、下载、收藏、加入备课，不计入停留时长）
   * @param {Object} input
   */
  function trackAction(input) {
    if (!input || typeof trackActionImpl !== 'function') return;
    trackActionImpl(input);
  }

  /**
   * 上报用户登录进入系统事件
   */
  function trackLoginEnter() {
    if (typeof trackLoginEnterImpl !== 'function') return;
    trackLoginEnterImpl();
  }

  var api = {
    init: init,
    stop: stop,
    trackFeature: trackFeature,
    trackDuration: trackDuration,
    trackAction: trackAction,
    trackLoginEnter: trackLoginEnter
  };

  if (typeof document !== 'undefined'
    && !(typeof module === 'object' && module.exports)
    && !(currentScriptEl && currentScriptEl.getAttribute('data-auto-init') === 'false')) {
    init({
      apiPrefix: currentScriptEl ? (currentScriptEl.getAttribute('data-api-prefix') || '') : '',
      headerName: currentScriptEl ? (currentScriptEl.getAttribute('data-header-name') || 'Authorization') : 'Authorization',
      tokenPrefix: currentScriptEl && currentScriptEl.hasAttribute('data-token-prefix')
        ? currentScriptEl.getAttribute('data-token-prefix')
        : ''
    });
  }

  return api;
}));
