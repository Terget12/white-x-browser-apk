// WHITE X Browser — Android WebView Bridge + Phone Automation Engine
(function () {
  if (window.__wxAndroidEngineLoaded) {
    try {
      if (window.__wxAndroidBridge && typeof window.__wxAndroidBridge.pushState === 'function') {
        window.__wxAndroidBridge.pushState();
      }
    } catch (e) {}
    return;
  }
  window.__wxAndroidEngineLoaded = true;

  var nativeHost = window.WXAndroid || null;
  var pendingCallbacks = {};
  var nextReqSeq = 1;
  var storageListeners = [];

  function encodePrefValue(v) {
    try { return JSON.stringify({ __wxTyped: 1, v: v }); } catch (e) { return String(v || ''); }
  }

  function decodePrefValue(raw) {
    if (typeof raw !== 'string') return raw;
    try {
      if (raw.indexOf('{"__wxTyped":1,') === 0) {
        var wrapped = JSON.parse(raw);
        if (wrapped && wrapped.__wxTyped === 1) return wrapped.v;
      }
    } catch (e) {}
    return raw;
  }

  window.__wxAndroidResolveNative = function (reqId, jsonPayload) {
    var cb = pendingCallbacks[reqId];
    if (!cb) return;
    delete pendingCallbacks[reqId];
    var parsed = null;
    try {
      parsed = typeof jsonPayload === 'string' ? JSON.parse(jsonPayload) : jsonPayload;
    } catch (e) {
      parsed = { ok: false, error: 'Malformed native response' };
    }
    try { cb(parsed); } catch (e2) {}
  };

  function seedDefaultAndroidSettings() {
    if (!nativeHost || typeof nativeHost.storageGet !== 'function' || typeof nativeHost.storageSet !== 'function') return;
    try {
      var curJson = nativeHost.storageGet(JSON.stringify(['wx-ext-settings', 'wx_ext_settings_v1']));
      var curObj = curJson ? JSON.parse(curJson) : {};
      var patch = {};
      if (!curObj || !curObj['wx-ext-settings']) {
        patch['wx-ext-settings'] = "{\"workflowMode\":\"manual\",\"logoutMode\":\"auto_logout\",\"autoTotp\":true,\"saveAccounts\":true,\"saveEmail\":true,\"save2fa\":true,\"saveCookies\":true,\"randomPassword\":true,\"commonPassword\":\"\",\"dob\":\"01/01/1990\"}";
      }
      if (!curObj || !curObj['wx_ext_settings_v1']) {
        patch['wx_ext_settings_v1'] = "{\"__wxTyped\":1,\"v\":{\"workflowMode\":\"manual\",\"logoutMode\":\"auto_logout\",\"autoTotp\":true,\"saveAccounts\":true,\"saveEmail\":true,\"save2fa\":true,\"saveCookies\":true,\"randomPassword\":true,\"commonPassword\":\"\",\"dob\":\"01/01/1990\"}}";
      }
      if (Object.keys(patch).length > 0) {
        nativeHost.storageSet(JSON.stringify(patch));
      }
    } catch (e) {}
  }

  seedDefaultAndroidSettings();

  if (nativeHost && (typeof window.chrome !== 'object' || !window.chrome || !window.chrome.runtime)) {
    window.chrome = {
      runtime: {
        lastError: null,
        sendMessage: function (payload, callback) {
          var cb = typeof callback === 'function' ? callback : function () {};
          try {
            if (typeof nativeHost.sendMessageAsync === 'function') {
              var reqId = 'wxreq_' + (nextReqSeq++);
              pendingCallbacks[reqId] = cb;
              nativeHost.sendMessageAsync(reqId, JSON.stringify(payload || {}));
              return;
            }
            if (typeof nativeHost.sendMessageSync === 'function') {
              var raw = nativeHost.sendMessageSync(JSON.stringify(payload || {}));
              var obj = raw ? JSON.parse(raw) : { ok: false };
              setTimeout(function () { cb(obj); }, 0);
              return;
            }
          } catch (e) {}
          setTimeout(function () { cb({ ok: false }); }, 0);
        }
      },
      storage: {
        local: {
          get: function (keys, callback) {
            var cb = typeof callback === 'function' ? callback : function () {};
            var isDefaultsMap = !Array.isArray(keys) && keys && typeof keys === 'object';
            var keyList = Array.isArray(keys) ? keys : (typeof keys === 'string' ? [keys] : Object.keys(keys || {}));
            var out = {};
            if (isDefaultsMap) {
              for (var di = 0; di < keyList.length; di++) {
                out[keyList[di]] = keys[keyList[di]];
              }
            }
            try {
              if (typeof nativeHost.storageGet === 'function') {
                var raw = nativeHost.storageGet(JSON.stringify(keyList));
                var parsed = raw ? JSON.parse(raw) : {};
                if (parsed && typeof parsed === 'object') {
                  var pks = Object.keys(parsed);
                  for (var pi = 0; pi < pks.length; pi++) {
                    out[pks[pi]] = decodePrefValue(parsed[pks[pi]]);
                  }
                }
              }
            } catch (e) {}
            setTimeout(function () { cb(out); }, 0);
          },
          set: function (obj, callback) {
            try {
              var wire = {};
              var changes = {};
              var ks = Object.keys(obj || {});
              for (var i = 0; i < ks.length; i++) {
                var k = ks[i];
                var v = obj[k];
                wire[k] = (typeof v === 'string' && (k === 'wx-ext-settings' || k === 'igaf-list' || k === 'igaf-v3-state' || k === 'igaf-license-key' || k === 'igaf-device-id' || k === 'igc-license-key' || k === 'igc-device-id'))
                  ? v
                  : encodePrefValue(v);
                changes[k] = { newValue: v };
              }
              if (typeof nativeHost.storageSet === 'function' && ks.length > 0) {
                nativeHost.storageSet(JSON.stringify(wire));
              }
              if (storageListeners.length > 0 && ks.length > 0) {
                setTimeout(function () {
                  for (var li = 0; li < storageListeners.length; li++) {
                    try { storageListeners[li](changes, 'local'); } catch (eL) {}
                  }
                }, 0);
              }
            } catch (e) {}
            if (typeof callback === 'function') setTimeout(callback, 0);
          },
          remove: function (keys, callback) {
            var keyList = Array.isArray(keys) ? keys : [keys];
            try {
              if (typeof nativeHost.storageRemove === 'function') {
                nativeHost.storageRemove(JSON.stringify(keyList));
              }
            } catch (e) {}
            if (typeof callback === 'function') setTimeout(callback, 0);
          }
        },
        sync: {
          get: function (keys, cb) { return window.chrome.storage.local.get(keys, cb); },
          set: function (obj, cb) { return window.chrome.storage.local.set(obj, cb); },
          remove: function (keys, cb) { return window.chrome.storage.local.remove(keys, cb); }
        },
        onChanged: {
          addListener: function (fn) {
            if (typeof fn === 'function') storageListeners.push(fn);
          }
        }
      }
    };
  }
})();

// ==UserScript==
// @name         WHITE X AUTOMATION
// @namespace    https://whitex-automation.local/
// @version      4.2.0
// @description  WHITE X AUTOMATION — Developer by SAFAYET KHONDOKAR
// @author       SAFAYET KHONDOKAR
// @match        https://www.instagram.com/*
// @match        https://instagram.com/*
// @match        https://accountscenter.instagram.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_setClipboard
// @grant        GM_cookie
// @grant        GM_xmlhttpRequest
// @connect      firestore.googleapis.com
// @connect      mailgen.shop
// @connect      login.microsoftonline.com
// @connect      graph.microsoft.com
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  if (window.__igAutofillV3Loaded) return;
  window.__igAutofillV3Loaded = true;

  // =========================================================================
  // CONFIGURATION
  // =========================================================================
  var CONFIG = {
    DEFAULT_DOB: "01/01/1990",
    AUTO_SUBMIT_DEFAULT: true,
    SUBMIT_DELAY_MS: 2000,
    STEP3_REDIRECT_URL: "https://accountscenter.instagram.com/password_and_security/two_factor/",
    STEP10_REDIRECT_URL: "https://www.instagram.com/",
    STEP10_WAIT_MS: 3000,
    SIGNUP_CODE_LEN: 6,
    EMAIL_2FA_CODE_LEN: 8,
    AUTH_APP_CODE_LEN: 6
  };

  var LICENSE_CFG = {
    PROJECT_ID: "ecstatic-mile-16vp2",
    DATABASE_ID: "ai-studio-igautofillstudio-d32dbf98-ffe2-4d08-9d2a-7c699046fcd5",
    API_KEY: "AIzaSyAmE3VG07H-a6rpS20-XRJSiCiI5ceCOHM",
    VERIFY_INTERVAL_MS: 5 * 60 * 1000
  };

  var COOKIE_KEY = 'igaf_v3_state';
  var LICENSE_COOKIE_KEY = 'igaf_v3_lic';
  var LOGOUT_ARM_COOKIE = 'igaf_v3_arm';
  var LIST_KEY = 'igaf-list';
  var LIST_KEY_MANUAL = 'igaf-list-manual';
  var LIST_KEY_AUTO = 'igaf-list-auto';
  var STATE_KEY = 'igaf-v3-state';
  var MIN_KEY = 'igaf-minimized';
  var LAST_COOKIES_KEY = 'igaf-last-cookies';
  var LICENSE_STORAGE_KEY = 'igaf-license-key';
  var LICENSE_CACHE_KEY = 'igaf-license-cache';
  var DEVICE_STORAGE_KEY = 'igaf-device-id';
  var EXT_DEVICE_PLATFORM = "mobile";
  var platformLockBlocked = false;
  var platformBlockedReason = '';
  var hydratedListText = null;
  var manualListText = '';
  var autoListText = '';
  var startingAutoNextLock = false;
  var LOGO_URI = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAUEBAQEAwUEBAQGBQUGCA0ICAcHCBALDAkNExAUExIQEhIUFx0ZFBYcFhISGiMaHB4fISEhFBkkJyQgJh0gISD/2wBDAQUGBggHCA8ICA8gFRIVICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICD/wAARCAB4AHgDASIAAhEBAxEB/8QAHQAAAQQDAQEAAAAAAAAAAAAABAAGBwgCAwUBCf/EAEEQAAEDAgUCAgYHBwIGAwAAAAECAwQABQYHESExEkFRYRMUInGBoQgjMkJikbEVJDNScoKyY8EXNENzkqLC8PH/xAAYAQADAQEAAAAAAAAAAAAAAAAAAQIDBP/EACARAAMBAAICAwEBAAAAAAAAAAABEQIhMRJBA1FhYoH/2gAMAwEAAhEDEQA/AHUtY332oVa+a9Wvc0M4uuo4jxaxvQbi+d6zWvY770I4vamBrcWTrvQjiud6zcXzvQziiQTpQBocVQS1V1I9ruVyJTb7fJmHwYZU5+go1WAcbuI6kYVuhHb93UKKPsaji+1BrVya7tywtie3IK5+HbnGQBupyKsAfHTSm04vRRHccjwoQGLi6EcV21rNa+dKEcWCfKmwMVr8KGWvUE1ktXnQql870hHi1aDSlWhStaVUMsatzmhVubEV4twd6GWupEeLc5oVa9ToK9cXW+yz4EDEEKbdYXrsFl0KdY1Htp+Ox330POmlADmwlltfMVFMrT1G3E/808n7Y/AnlXv2HnUgLteVGXwAuzjdxuSBr0vD07mvk2PZT8R8abN8zJxJjCciwYKhvxGVjpAZA9Mse8bNpHv+IrtYcyOiNtidi+4KfcV7So0dfSgH8TnKj7tPeazf9Gq/kDuGf8SICxY8NaNp2SZDwbGn9KAf1pvv/SDxcklbdhtwR5pdPz1qaYVqwbYm+i1WGGlSOVtsAq+K1an50JcMxMO20KblXC1xgNuh6Y2gj4E0kvpA3O2Q9G+k3dml6XDDUN5A59XkqQfmDXV/4p5NY6Ai4rsSIEhewdlsgaHyeb3HxIrsXm85XYvbUxcINhuC1bekjyGg8PMKQQrWoEzAy3ZsqV3TDEt6Zb+Vxnx9cyPEEbLT58++tFj8I8/0f+LMjGH4Srvl7eE3GOodYhPuJKiP9NwbK9ytPfUCTWJUCY7DnR3Y0hlXQ406kpUg+BB4ojC+PcR4QmJes85aWddVxlqJaX8Ox8x86cWYuZdoxtares2Mw7y0r62UpSd29D7AI3UNdDvxp51SQqMdbmx3odSua0h/UdWvNeFeopoZkpXOlKtJV50qZJYJblDLc7VgtzattthSLtd4ttip1elOpaQPMnTX4c1ADtwPgKdjCUp5biolsaV0uyNNSo/yIHc+J4HyqcLZgPB9pQmPFscZ93Td2SgPLPmSrX5aU0sU4tYwLaoWDMKtpcuIbSjq019GTtrp3Wo76edPGyRZOG8Mpcu812bdX9FvuOL6tVn7qfBI428zWLrNsxcBxj2TD/pHINtixpDwHUI7SWyvTjXQcVBWYuf1vs63oNl9HdJyCUlwq/d2T4DTdZHlt51w818x5c+RIw9ZJB6CSiZJbO6zwW0kcJHBPfjx1h6Rl5cr/blG3+zNSNW0K2S5+Ent5Gt8fEkro59/LXEcDFeaeLMSOLFyvklbJ/6Da/RtD3IToPz1qPnpK3VkkAk99KymQ5sOe/BnR3I0lhZbdacT0qQocgitjMYntV0FmAiY6nDqUj8qcljvGJbUrptt3lNN92isrbI80q1FYw7cpwgAVarJHIZpaY2LMYw9WdnIlvdT/E7hxwHt3Ce/J22MNrKrKSvCG3lZkDcMa9GJsXpXaLQ+fSNRWR0OytfvDX+Gg9jye2g0NWTt+XmXOHIYjwcI2hIA0KnIyXVq961gk/nTln3BEVv0bX2uNqrPmjn4m1YiRg7B6ok6+vOiO5KkK/dojhOgQdD7StSAd+lOu+u4GNeuWbcZ4RIGM8pMs8VRHUtWlixXAj6ubbUBopP4kD2VjyI18CKp3i7DF1wZiaRYrsEF1vRTbze7b7Z16Vp8jpxyCCDxW57OrNm2X+Q1dL04mRHdLb8KTFbCUKB0KSkJBHwPxpw4vxlDzHy9avBZEa72dxPp2tdelCzorpPJQToRrwQR79cqezPTf0R31696VBJe1GmtKrooT8pzka098sHI8TEc2/yhqzZ4LsrQ91bIT/kajxTm/NPSxn1bKfFs0bLffiQ9fw9RWR+lZsEOXKmG/irM2RfbkfS+pgy1lW4LqjogfDcj+kV3M7cdqw9huUuI8USnD6pGOv2VEe0v4J+ZFb8iUIj4Kv12IAUqT0a+SGwf1Warx9IjEDj+JYNtDmqY8YvKGv33FE/okU8K6bfoW3MJL2RrZcYptF9Sqa0qTb1r+tQN1p/Enz8u/v3q5mB7TarnZIl2tT7UyFJQFtPNbhQ/2IOxB3B2NfPxWriyealvJnNa65aXstOJcnYdlrBmQQdSk8ela14WByOFDY9iK02xYyvZZjNfI6349tX7RtgbhYmit6NPn2USkjhp3/4q7d9RxUVWG7jbrq/a7jCdiTYzhbeZdTopCh2P/wB37V9F7ReLXf7DFvVlmNzYEpAW063wR4Ecgjgg7g7ULIwJh664jhYlutsaeuMIaMrUOR93rH3unlOvFY53OzZ4vRDeS+RrcREfFGLoYLo0ciwHU/Z7hxwHv4JPvPhU+T7gmO36Nsnq8u9eXC4pZT6Js6k7DvrVP89M/Sj1rCGCp2rp1anXNlX2exaZI78hSx7h3NLnbrHxlRBWeufhgqlYQwZN6p27c65NK19B2LTR/n7FQ+zwN9SKj9Ti3epKiF66gjsaRKlqOnuo+FEK3BqO9aJXgjosznPgdnFWWeGs17YyPXp1rZendA/iqDY6yfPk/wBp8arlbpTsT1lDaj0yGFsrHZQI1/UA1ezA8REv6JuGmZKApLSCjQ76p9M4nT/xOlUbmwf2biqfajxFkusD3JUoD5AU8gwZp7bmlQqFaKI8DSp0Cf1O+dSHZwXsgsTKTupi6R3FeQ6QP96i1T3nUr5Sp/b2FscYRGhemQUyWE+K0Ejb4lFSxZ7HhkncEu5ZYqgpV9ZHfLhHkpoaH80GqqZ4yFuZoywTqBHY093R/wDtTBkzitmy5gO2W4uBmFfmTBWVnQIe1+rJ+JKf7hUR55QHo2Y6S8kpWY4ZWCOFNqUk/LSqzxSXzCOIrRUrxpy2y2LkOpQhBUpRAAA1JPhQlmt7kp9tpptS1rUEpCRqVE8ADuTV2Ml8lGcMMMYmxRHSq8EBceKvcQ/M+Ln+PvoellVjSenEdPIfLu9YKw4/Kvct1lU/pcFsJ9ljT76vBwjYgcDnU8SfcrmlpJQ2d9Kwud1Qy2pCFABIJJJ0AA5Jqlmdefou8t3CuE5BVaAronTmlaKmDu22ezfifvf084pPTrNbF4ocOb+bs7EKpeD8CTCGVBTUy5tn+L2LTShwnspY54G2pNT50OXBnuQpzC2H2j0qbUNCPD4VaLK/CNtvVqj3W3uIkR17dSfuqHKVDsR4VI2NcjbRjfDgaBRBvUdH7pN6dv6HAN1IP5jkdwdn4pGOW23UUbixio7inTZ7eVyE+ztzRU7Cd3w7fpFkvUFcSdGV0rbXv7lA8KSeQRsalbKXAa8SYugwltn1frDj6tOG07q/Pj3mqUSpOnXCyMG3qw/kDhyzujpdUw0SnwKiXD/lVC8VupdzSxG42fY/aEjQjyURV8s0sSRLah1a1JTDs8dUh0DgEJ1CfkB8a+d6ZLkmXMuL51deK3Fn8SiSfmazz0ae2DJVqtWn8xpVrbJ1pUDJsU5505susWDCOYdrvLqymKlz0Mn/ALS/ZUfhsr+2mapfnWla9te1XLwJcEoZ75ezMLYlexHbGFLsFyc9O2+1umO6rcpJH2QT7ST56cio2xRdpuZf7KDcR6bihBDDzcdsuKmbaB0BP3iAOrtqOrudLFZMZv2yTZmsDYwfaS42kMw5ErQtyG+AysnbqHA12I0HI3myEzhyyKcVa7RBt6nPtmNHQ0Ve/pA1rLya4hXinzSKskcjWcExGcSYpabdv6k9TTOoUiED58FzxPA4HjUt3W8NMMr+sShtCSpS1K0CQBqSSeAB3rk33FsKBbnps2YzDhspKnH3lhCEDzJqlWdOeknGPpcN4aW7Gw/ro66oFLk/Q9xylvUbJ5PJ8AvFvljqSmQ7PHPdzEy5OFcIylIsmvRKlpJCpx7pT3DXzV320Brxu4rnWlopaiNyT3roxIRVoSmtEieh7ZVZgXvLnEguEFPrVvfITNgLVoh9I7g/dWOyvgdQa+gOFcS2LF+Go9+w/KEiI7sQdlsr7trT91Q8PiNQda+d9ttLjy0gIJ+FT9krbcZWy/8ApsNRnH2HtES2VahhxP41cJI7HkefFN4UpK3yTVmLgyzYwgNtyWQi6MbRJKE6rGp+wf5kk9ux3FFYZscPKvBanpCW13yaACkHXQ9kA/yjknufhTjud0s+E0mRNWJd1WNW2EnUp1/xHmfhVc81c2jZlOuOvIl4hkI/d4vKIqTwtY7DwTyo87VGeV+A3Hx2MjPvHKlxRhKPJLsyWsSbisHdKdepDZ8ydFEeAT41ACz6KL6PhS9z7qIkvyJs1+4T31vvOrLjrrh1UtRO5PnQC3FOOFR28B4VTKyooZJHO9Kkga0qEMlkq8a0rXtWC3Oe9Drc25oXJB48oEEU4cN4qzEduULDmG8Sz0OSnAywwuQChJPbVeoSNqbClA0OHXWXkvsOKadbUFIWg6KSRwQRwasDt5k2jMaBNbGO350pCj9Q+6+XmFH8BHsg+WgNcLCt8s1uk/s7FtibvdidXqtvTpejKPK2lggjzTrodOxqYMJ55BMI2TH8Bu7W5wBC3lNhfUP9RHB94Hw7125mTeVmPWTcMB4rRZX3N/VlqDzGvgASFJ9wUfdUgmY2LI3JPGkAXPC+Kbww2RqtDS0SQ0fBSVJ60nyVXfifR1y3hKCpGPZziR90REpP6GopuH0dM18PTRNsJjzVt/w5Vsn+hc09yug/DU1vab+k9bx6v6nfZKU7fvDLEj/2VqT+dT/o5SerZgvJ7DGi2oFwvz6ePWT7BPu9kfI0ff8AMs2mzluMYGFbU2NAsqSg6fh10Gv9IJqu6rV9JO7AtyHJFtQrlS3Y0bQf2+1+VcaZlI7EcNzzCxq2XOVJQ6pxw/3ub/kk00r+kvj3Do4uzsVIfdt+Cmnpct0kKuUhBKifFtB3J/Er8qh64xLiy6qbd3et+QorWtx3rcUTyT3Jp0XXE2GLG05AwlABUfZVKcGql+8nc/HQeVMGVMkzX1PSHCtSt9TTcRWV9GLrxdOg2QOBWCR5V4E1tSmpRRkhNKswNKVUIf6nNRzWlS/OlSpiNKl81pUduaVKgAVxOooRD0qG96aHIdjuj77Syk/KlSoEOG3ZrZh2cdEPEsrpHZZ1rqK+kBmf09JvST5lsE/OlSqaUso4dyzfzEuaCh/EMhKDyG1FP6GmZLuFxnuqcmTHX1q3JWrXWlSorHEugdLZPIrYGzSpUkBmEDSs9NqVKmI98aVKlQB//9k=";

  // Only 2 high-level phases are needed — individual screens (Steps 2-12) are
  // auto-detected dynamically so the tool NEVER gets stuck on an earlier step!
  var PHASES = {
    IDLE: 'IDLE',
    STOPPED: 'STOPPED',
    SIGNUP_AND_2FA: 'SIGNUP_AND_2FA',
    LOGOUT_PHASE: 'LOGOUT_PHASE'
  };

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  // =========================================================================
  // CROSS-SUBDOMAIN PERSISTENT STATE (www.instagram.com <-> accountscenter)
  // =========================================================================
  var runtimeState = {
    running: false,
    phase: PHASES.IDLE,
    logoutArmed: false,
    logoutArmedAt: 0,
    step2Submitted: false,
    step3RedirectDone: false,
    authCodeSubmitted: false,
    step10RedirectDone: false,
    logoutWaitStartedAt: 0,
    cookiesCopiedBeforeLogout: false,
    statusLabel: 'Idle — Enter account info & click Run',
    updatedAt: 0,
    signupStartedAt: 0,
    lastSignupCode: '',
    lastSignupClickAt: 0,
    lastStep3RedirectAt: 0,
    lastStep10RedirectAt: 0,
    lastEmail2faCode: '',
    lastEmailAttempts: 0,
    lastEmailClickAt: 0,
    lastAuthCode: '',
    lastAuthAttempts: 0,
    lastAuthClickAt: 0,
    lastMethodAttempts: 0,
    lastMethodClickAt: 0,
    lastStartAttempts: 0,
    lastStartClickAt: 0,
    lastMenuAttempts: 0,
    lastMenuClickAt: 0,
    lastLogoutClickAt: 0,
    lastHumanMenuAttempts: 0,
    lastHumanMenuClickAt: 0,
    lastHumanOptionAttempts: 0,
    lastHumanOptionClickAt: 0,
    signupSubmitted: false,
    lastSignupFillAt: 0,
    lastSignupRedirectAt: 0,
    lastCaptchaConfirmClickAt: 0,
    step2FirstSeenAt: 0,
    step2ResendCount: 0,
    step2DidntGetClickAt: 0,
    step2DidntGetClickAttempts: 0,
    step2ResendPendingModal: false,
    step2LastResendDoneAt: 0,
    email8FirstSeenAt: 0,
    email8ResendCount: 0,
    email8LastResendClickAt: 0,
    email8ResendBtnSawHidden: false,
    activeAccountSig: ''
  };
  var runToken = 0;
  var stopSignal = 0;
  var manualStopAt = 0;
  var storageHydrated = false;
  var initialUrlLogoutFlag = false;
  try {
    initialUrlLogoutFlag =
      String(location.hash || '').indexOf('igaf_logout=1') !== -1 ||
      String(location.search || '').indexOf('igaf_logout=1') !== -1;
  } catch (e) {}
  var panel, fab, textarea, dobInput, statusEl;
  var logBuf = [];
  var fillingSignupNow = false;
  var LOGOUT_ARM_TTL_MS = 3 * 60 * 1000;

  // =========================================================================
  // SHARED ICON SET, SETTINGS, SAVED/FAILED VAULT, AUTO MAIL OTP & WEBCRYPTO TOTP
  // =========================================================================

var WX_EXT_SETTINGS_KEY = 'wx_ext_settings_v1';
var WX_EXT_SAVED_KEY = 'wx_ext_saved_vault_v1';
var WX_EXT_FAILED_KEY = 'wx_ext_failed_vault_v1';
var WX_EXT_SAVED_BACKUP_KEY = 'wx_ext_saved_backup_v1';
var WX_EXT_FAILED_BACKUP_KEY = 'wx_ext_failed_backup_v1';
var WX_EXT_AUTO_STATE_KEY = 'wx_ext_auto_state_v1';
var WX_EXT_PASS_POOL_KEY = 'wx_ext_pass_pool_v1';
var WX_EXT_PANEL_SIZE_KEY = 'wx_ext_panel_size_v1';

var WX_ICONS = {
  play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
  stop: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
  trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>',
  restore: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>',
  cookie: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="9.5" cy="14.5" r="1" fill="currentColor"/></svg>',
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  download: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  upload: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  folder: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  gear: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  bolt: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  user: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  key: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
  shield: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  save: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
  mail: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22 6 12 13 2 6"/></svg>',
  dice: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  logout: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
  zoomOut: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
  zoomIn: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
  check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  x: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
};

var WX_FIRST_NAMES = ['Liam','Noah','Ethan','Lucas','Owen','Mason','Caleb','Dylan','Jack','Henry','Leo','Hugo','Mateo','Lukas','Finn','Jonas','Artem','Maxim','Ivan','Olivia','Emma','Sophia','Chloe','Maya','Hannah','Grace','Clara','Elena','Alina','Daria','Sofia','Camille','Lena','Mia','Nora','Freya','Alice','Daisy'];
var WX_LAST_NAMES = ['Miller','Taylor','Clark','Walker','Hall','Wright','Scott','Baker','Adams','Parker','Smith','Jones','Brown','Evans','Wilson','Martin','Bernard','Dubois','Moreau','Weber','Meyer','Wagner','Becker','Garcia','Lopez','Torres','Volkov','Morozov','Smirnov','Petrov','Orlov','Rossi','Conti','Sato','Tanaka'];
var WX_ADULT_DOBS = ['14/03/1988','22/07/1989','09/11/1987','18/05/1990','27/01/1988','05/09/1989','12/04/1991','29/08/1987','03/12/1990','16/06/1988','25/10/1989','11/02/1991'];

function wxDefaultSettings(defaultDob) {
  return {
    workflowMode: 'manual',
    logoutMode: 'auto_logout',
    autoTotp: true,
    autoNextAccount: false,
    autoSkipHuman: false,
    saveAccounts: true,
    saveEmail: true,
    save2fa: true,
    saveCookies: true,
    commonPassword: '',
    randomPassword: true,
    dob: defaultDob || '01/01/1990'
  };
}

function wxIsUuidLike(s) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || '').trim());
}

function wxIsMsTokenLike(s) {
  var v = String(s || '').trim();
  return /^M.[A-Za-z0-9]/i.test(v) || v.length >= 44;
}

function wxParseMailLine(rawLine) {
  var line = String(rawLine || '').replace(/^\uFEFF/, '').trim();
  if (!line || line.charAt(0) === '#') return null;
  if ((line.charAt(0) === '"' && line.charAt(line.length - 1) === '"') || (line.charAt(0) === "'" && line.charAt(line.length - 1) === "'")) {
    line = line.slice(1, -1).trim();
  }
  var sep = line.indexOf('|') !== -1 ? '|' : (line.indexOf('\t') !== -1 ? '\t' : (line.split(':').length >= 3 ? ':' : ''));
  if (!sep) {
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(line)) {
      return { email: line, mail_password: '', refresh_token: '', client_id: '', client_secret: '', raw_line: line };
    }
    return null;
  }
  var parts = line.split(sep).map(function (p) { return p.trim(); });
  var email = parts[0] || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  var p1 = parts[1] || '', p2 = parts[2] || '', p3 = parts[3] || '', p4 = parts[4] || '';
  var pw = '', rt = '', cid = '', csec = '';
  if (parts.length >= 5) {
    pw = p1; rt = p2; cid = p3; csec = p4;
    if (wxIsUuidLike(p2) && wxIsMsTokenLike(p3)) { cid = p2; rt = p3; }
  } else if (parts.length === 4) {
    if (wxIsUuidLike(p2) && wxIsMsTokenLike(p3)) {
      pw = p1; cid = p2; rt = p3; csec = '';
    } else if (wxIsMsTokenLike(p1) || wxIsUuidLike(p2)) {
      pw = ''; rt = p1; cid = p2; csec = p3;
    } else {
      pw = p1; rt = p2; cid = p3; csec = '';
    }
  } else if (parts.length === 3) {
    if (wxIsUuidLike(p1) && wxIsMsTokenLike(p2)) { cid = p1; rt = p2; }
    else { rt = p1; cid = p2; }
  } else {
    pw = p1;
  }
  return { email: email, mail_password: pw, refresh_token: rt, client_id: cid, client_secret: csec, raw_line: line };
}

function wxParseMailQueue(rawText) {
  var lines = String(rawText || '').split(/\r?\n/);
  var out = [];
  for (var i = 0; i < lines.length; i++) {
    var parsed = wxParseMailLine(lines[i]);
    if (parsed) out.push(parsed);
  }
  return out;
}

function wxGenIdentity() {
  var fn = WX_FIRST_NAMES[Math.floor(Math.random() * WX_FIRST_NAMES.length)];
  var ln = WX_LAST_NAMES[Math.floor(Math.random() * WX_LAST_NAMES.length)];
  var num = Math.floor(100 + Math.random() * 8999);
  var sep = Math.random() < 0.5 ? '.' : '_';
  var un = (fn + sep + ln + num).toLowerCase().replace(/[^a-z0-9._]/g, '');
  return { fullName: fn + ' ' + ln, username: un };
}

function wxResolveAutoPass(settings, pool) {
  var s = settings || {};
  if (!s.randomPassword && s.commonPassword && String(s.commonPassword).trim().length >= 6) {
    return String(s.commonPassword).trim();
  }
  if (Array.isArray(pool) && pool.length > 0) {
    return String(pool[Math.floor(Math.random() * pool.length)]).trim();
  }
  if (s.commonPassword && String(s.commonPassword).trim().length >= 6) {
    return String(s.commonPassword).trim();
  }
  var chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var out = 'Wx#';
  for (var i = 0; i < 7; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out + Math.floor(10 + Math.random() * 89);
}

function wxPickAdultDob(configuredDob) {
  var c = String(configuredDob || '').trim();
  if (c && c.toUpperCase() !== 'RANDOM' && c !== '01/01/1990') return c;
  return WX_ADULT_DOBS[Math.floor(Math.random() * WX_ADULT_DOBS.length)];
}

function wxMsgSignature(m) {
  if (!m) return '';
  var raw = [m.uid || '', (m.from || '').toLowerCase(), m.subject || '', m.date || '', (m.preview || m.message || '').slice(0, 120)].join('|');
  var h1 = 0x811c9dc5;
  var h2 = 0x01000193;
  for (var i = 0; i < raw.length; i++) {
    var ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return ('00000000' + h1.toString(16)).slice(-8) + ('00000000' + h2.toString(16)).slice(-8);
}

function wxIsPlausibleOtp(cand, targetDigits) {
  var s = String(cand || '');
  if (s.length !== targetDigits || !/^\d+$/.test(s)) return false;
  if (/^(\d)\1+$/.test(s)) return false;
  if (s === '94025') return false;
  if (targetDigits === 8) {
    var y1 = parseInt(s.slice(0, 4), 10), m1 = parseInt(s.slice(4, 6), 10), d1 = parseInt(s.slice(6, 8), 10);
    if (y1 >= 1990 && y1 <= 2039 && m1 >= 1 && m1 <= 12 && d1 >= 1 && d1 <= 31) return false;
    var d2 = parseInt(s.slice(0, 2), 10), m2 = parseInt(s.slice(2, 4), 10), y2 = parseInt(s.slice(4, 8), 10);
    if (y2 >= 1990 && y2 <= 2039 && m2 >= 1 && m2 <= 12 && d2 >= 1 && d2 <= 31) return false;
    var m3 = parseInt(s.slice(0, 2), 10), d3 = parseInt(s.slice(2, 4), 10), y3 = parseInt(s.slice(4, 8), 10);
    if (y3 >= 1990 && y3 <= 2039 && m3 >= 1 && m3 <= 12 && d3 >= 1 && d3 <= 31) return false;
  }
  return true;
}

function wxExtractOtpFromMessages(messages, targetDigits, baselineSigs, usedCodes) {
  if (!Array.isArray(messages) || !messages.length) return { code: '', sig: '' };
  var base = baselineSigs || {};
  var used = usedCodes || {};
  var n = Number(targetDigits) || 6;
  var reStandalone = new RegExp('(?<![0-9A-Za-z_#])(\\d{' + n + '})(?![0-9A-Za-z_])', 'g');
  var reLine = new RegExp('(^|[\\r\\n])\\s*(\\d{' + n + '})\\s*(?=$|[\\r\\n])', 'g');
  var reLabeled = new RegExp('(?:code|код|otp|குறியீடு|கோட்|கடவுச்சொல்|কোড|رمز|código|認証|コード|koodi|kode)[:\\s\\-]*(\\d{' + n + '})(?!\\d)', 'gi');
  var reCodeKeyword = /(?:code|confirm|verify|verification|security|two-factor|2fa|authentication|login|passcode|otp|код|подтверд|безопас|رمز|কোড|குறியீடு|認証|コード|código|koodi|kode|vérif|sicherheit)/i;

  for (var i = 0; i < messages.length; i++) {
    var m = messages[i];
    var sig = wxMsgSignature(m);
    if (base[sig]) continue;
    var frm = String(m.from || '').toLowerCase();
    var sub = String(m.subject || '').toLowerCase();
    var isTrusted =
      frm.indexOf('instagram') !== -1 ||
      frm.indexOf('meta') !== -1 ||
      frm.indexOf('facebook') !== -1 ||
      sub.indexOf('instagram') !== -1 ||
      sub.indexOf('meta') !== -1 ||
      sub.indexOf('code') !== -1 ||
      sub.indexOf('код') !== -1 ||
      sub.indexOf('رمز') !== -1 ||
      sub.indexOf('認証') !== -1;
    if (frm.indexOf('microsoft') !== -1 && frm.indexOf('instagram') === -1 && sub.indexOf('instagram') === -1 && sub.indexOf('meta') === -1) {
      continue;
    }
    if (!isTrusted) continue;

    var subjRaw = String(m.subject || '');
    // When looking for 8-digit Meta 2FA code, skip 6-digit Instagram signup emails
    if (n === 8 && /(?<![0-9A-Za-z_])\d{6}(?![0-9A-Za-z_])/.test(subjRaw) && !/(?<![0-9A-Za-z_])\d{8}(?![0-9A-Za-z_])/.test(subjRaw)) {
      continue;
    }

    var directCode = String(m.code || '').replace(/[^0-9]/g, '');
    if (directCode.length === n && !used[directCode] && wxIsPlausibleOtp(directCode, n)) {
      return { code: directCode, sig: sig };
    }

    var bodyHtml = String(m.message || m.html || m.body || m.preview || '');
    var bodyClean = bodyHtml
      .replace(/<(script|style|head)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(?:br|\/p|\/div|\/tr|\/td|\/li|\/h[1-6])[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/#[0-9a-f]{3,8}\b/gi, ' ')
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, ' ')
      .replace(/(?:id|fbid|uid|ref|tel|phone|rgb|px|pt|width|height|size|copyright|©|zip|postal)[=:\s#-]*\d+/gi, ' ');

    // 1) Exact standalone N-digit code in subject
    var match;
    reStandalone.lastIndex = 0;
    while ((match = reStandalone.exec(subjRaw)) !== null) {
      var c1 = match[1];
      if (c1 && !used[c1] && wxIsPlausibleOtp(c1, n)) return { code: c1, sig: sig };
    }

    // 2) Line-isolated N-digit code in body (Meta & IG email template format)
    reLine.lastIndex = 0;
    while ((match = reLine.exec(bodyClean)) !== null) {
      var c2 = match[2];
      if (c2 && !used[c2] && wxIsPlausibleOtp(c2, n)) return { code: c2, sig: sig };
    }
    if (n === 8) {
      var reSplitLine = /(^|[\r\n])\s*(\d{4})[\s\-]+(\d{4})\s*(?=$|[\r\n])/g;
      while ((match = reSplitLine.exec(bodyClean)) !== null) {
        var c2s = match[2] + match[3];
        if (c2s && !used[c2s] && wxIsPlausibleOtp(c2s, 8)) return { code: c2s, sig: sig };
      }
    }

    // 3) Explicitly labeled code in body
    reLabeled.lastIndex = 0;
    while ((match = reLabeled.exec(bodyClean)) !== null) {
      var c3 = match[1];
      if (c3 && !used[c3] && wxIsPlausibleOtp(c3, n)) return { code: c3, sig: sig };
    }

    // 4) Fallback standalone N-digit ONLY when email contains security/verification code keywords
    if (n !== 8 || reCodeKeyword.test(subjRaw + ' ' + bodyClean)) {
      reStandalone.lastIndex = 0;
      while ((match = reStandalone.exec(bodyClean)) !== null) {
        var c4 = match[1];
        if (c4 && !used[c4] && wxIsPlausibleOtp(c4, n)) return { code: c4, sig: sig };
      }
    }
  }
  return { code: '', sig: '' };
}

function wxFormatVaultEntry(entry, settings) {
  var s = settings || {};
  var parts = [];
  if (s.saveEmail && entry.email) parts.push(String(entry.email).trim());
  parts.push(String(entry.username || '').trim());
  parts.push(String(entry.password || '').trim());
  if (s.save2fa && entry.twofaKey) parts.push(String(entry.twofaKey).trim());
  if (s.saveCookies && entry.cookies) parts.push(String(entry.cookies).trim());
  return parts.filter(function (x) { return x.length > 0; }).join('|');
}

function wxBase32Decode(secret) {
  var alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  var clean = String(secret || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  var bits = 0, val = 0, out = [];
  for (var i = 0; i < clean.length; i++) {
    var idx = alpha.indexOf(clean.charAt(i));
    if (idx < 0) continue;
    val = (val << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function wxSha1Bytes(data) {
  var len = data.length;
  var bitLen = len * 8;
  var padLen = ((len + 8) >>> 6) + 1;
  var words = new Int32Array(padLen * 16);
  for (var i = 0; i < len; i++) {
    words[i >>> 2] |= (data[i] & 0xff) << (24 - (i & 3) * 8);
  }
  words[len >>> 2] |= 0x80 << (24 - (len & 3) * 8);
  words[words.length - 1] = bitLen;
  var h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  var w = new Int32Array(80);
  for (var b = 0; b < words.length; b += 16) {
    for (var j = 0; j < 16; j++) w[j] = words[b + j];
    for (var k = 16; k < 80; k++) {
      var n = w[k - 3] ^ w[k - 8] ^ w[k - 14] ^ w[k - 16];
      w[k] = (n << 1) | (n >>> 31);
    }
    var a = h0, b1 = h1, c = h2, d = h3, e = h4;
    for (var t = 0; t < 80; t++) {
      var f = 0, kt = 0;
      if (t < 20) { f = (b1 & c) | ((~b1) & d); kt = 0x5a827999; }
      else if (t < 40) { f = b1 ^ c ^ d; kt = 0x6ed9eba1; }
      else if (t < 60) { f = (b1 & c) | (b1 & d) | (c & d); kt = 0x8f1bbcdc; }
      else { f = b1 ^ c ^ d; kt = 0xca62c1d6; }
      var temp = (((a << 5) | (a >>> 27)) + f + e + kt + w[t]) | 0;
      e = d; d = c; c = (b1 << 30) | (b1 >>> 2); b1 = a; a = temp;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b1) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  var out = new Uint8Array(20);
  var hs = [h0, h1, h2, h3, h4];
  for (var hi = 0; hi < 5; hi++) {
    out[hi * 4] = (hs[hi] >>> 24) & 0xff;
    out[hi * 4 + 1] = (hs[hi] >>> 16) & 0xff;
    out[hi * 4 + 2] = (hs[hi] >>> 8) & 0xff;
    out[hi * 4 + 3] = hs[hi] & 0xff;
  }
  return out;
}

function wxHmacSha1Bytes(keyBytes, msgBytes) {
  var k = keyBytes.length > 64 ? wxSha1Bytes(keyBytes) : keyBytes;
  var ipad = new Uint8Array(64 + msgBytes.length);
  var opad = new Uint8Array(64 + 20);
  for (var i = 0; i < 64; i++) {
    var kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(msgBytes, 64);
  var inner = wxSha1Bytes(ipad);
  opad.set(inner, 64);
  return wxSha1Bytes(opad);
}

var wxClockOffsetMs = 0;
var wxClockLastSyncAt = 0;

function wxGetSyncedNowSec() {
  return Math.floor((Date.now() + wxClockOffsetMs) / 1000);
}

function wxGetTotpSecondsRemaining(nowSec) {
  var sec = typeof nowSec === 'number' && nowSec > 0 ? Math.floor(nowSec) : wxGetSyncedNowSec();
  return 30 - (sec % 30);
}

async function wxSyncUtcClockAsync(force) {
  var now = Date.now();
  if (!force && wxClockLastSyncAt > 0 && (now - wxClockLastSyncAt) < 120000) {
    return wxClockOffsetMs;
  }
  wxClockLastSyncAt = now;
  try {
    if (typeof fetch !== 'function' || typeof location === 'undefined' || !location.origin) return wxClockOffsetMs;
    var t0 = Date.now();
    var resp = await fetch(location.origin + '/favicon.ico', { method: 'HEAD', cache: 'no-store' });
    var t1 = Date.now();
    var dateHdr = resp && resp.headers ? resp.headers.get('Date') : '';
    if (dateHdr) {
      var srvMs = Date.parse(dateHdr);
      if (srvMs && !isNaN(srvMs)) {
        var midLocal = Math.round((t0 + t1) / 2);
        wxClockOffsetMs = srvMs - midLocal;
      }
    }
  } catch (e) {}
  return wxClockOffsetMs;
}

async function wxComputeTotpAsync(secret, nowSec) {
  try {
    var keyBytes = wxBase32Decode(secret);
    if (!keyBytes.length) return '';
    var effectiveSec = typeof nowSec === 'number' && nowSec > 0 ? nowSec : wxGetSyncedNowSec();
    var counter = Math.floor(effectiveSec / 30);
    var msg = new Uint8Array(8);
    var tmp = counter;
    for (var i = 7; i >= 0; i--) {
      msg[i] = tmp & 255;
      tmp = Math.floor(tmp / 256);
    }
    var sig = null;
    try {
      if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
        var cryptoKey = await window.crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
        sig = new Uint8Array(await window.crypto.subtle.sign('HMAC', cryptoKey, msg));
      }
    } catch (eSub) {}
    if (!sig || sig.length < 20) {
      sig = wxHmacSha1Bytes(keyBytes, msg);
    }
    var offset = sig[sig.length - 1] & 0x0f;
    var bin = ((sig[offset] & 0x7f) << 24) | ((sig[offset + 1] & 0xff) << 16) | ((sig[offset + 2] & 0xff) << 8) | (sig[offset + 3] & 0xff);
    return ('000000' + (bin % 1000000)).slice(-6);
  } catch (e) {
    return '';
  }
}

function wxExtractBase32Key(text) {
  var orig = String(text || '').replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ').trim();
  if (!orig) return '';
  var stopRe = /^(COPY|CODE|NEXT|DONE|BACK|HELP|KEYS|OPEN|SAVE|SHOW|TYPE|TEXT|AUTO|AUTH|MENU|INFO|STEP|WAIT|SENT|USER|PASS|MAIL|THIS|THAT|WITH|FROM|YOUR|INTO|APPS|HERE|KEEP|SAFE|MAKE|SURE|TURN|ONLY|MORE|SOME|USED|ELSE|GOOD|WORK|LINK|NAME|SCAN|DOWN|LOAD|META|FIND|VIEW|SEND|BEST|NEED|EACH|READ|ALSO|SUCH|THEY|THEM|WHAT|WERE|BEEN|DOES|JUST|LIKE|LONG|MOST|MUCH|MUST|OVER|PART|SAID|SAME|TAKE|TELL|THAN|VERY|WELL|WIDE|ZERO)$/;
  function trimGrouped(rawGrp, requireDigits) {
    var parts = String(rawGrp || '').trim().toUpperCase().split(/[\s-]+/).filter(Boolean);
    while (parts.length > 4 && /^[A-Z]+$/.test(parts[0]) && stopRe.test(parts[0])) parts.shift();
    while (parts.length > 4 && /^[A-Z]+$/.test(parts[parts.length - 1]) && stopRe.test(parts[parts.length - 1])) parts.pop();
    var compact = parts.join('');
    if (compact.length < 16 || compact.length > 32) return '';
    if (/^(.)\1+$/.test(compact)) return '';
    var hasDigit = /[2-7]/.test(compact);
    if (requireDigits && !hasDigit) return '';
    if (!hasDigit) {
      var proseHits = 0;
      for (var pi = 0; pi < parts.length; pi++) {
        if (stopRe.test(parts[pi])) proseHits++;
      }
      if (proseHits >= 2) return '';
    }
    return compact;
  }
  var upper = orig.toUpperCase();
  var origGrouped = orig.match(/\b([A-Z2-7]{4}(?:[\s-]+([A-Z2-7]{4})){3,9})\b/g) || [];
  var upperGrouped = upper.match(/\b([A-Z2-7]{4}(?:[\s-]+([A-Z2-7]{4})){3,9})\b/g) || [];
  var origSingle = orig.match(/\b([A-Z2-7]{16,32})\b/g) || [];
  var upperSingle = upper.match(/\b([A-Z2-7]{16,32})\b/g) || [];

  // Pass 1: Strictly prefer candidates with Base32 digits [2-7] (original case first, then uppercase)
  for (var g1 = 0; g1 < origGrouped.length; g1++) {
    var k1 = trimGrouped(origGrouped[g1], true);
    if (k1) return k1;
  }
  for (var s1 = 0; s1 < origSingle.length; s1++) {
    if (/[2-7]/.test(origSingle[s1])) return origSingle[s1];
  }
  for (var ug1 = 0; ug1 < upperGrouped.length; ug1++) {
    var uk1 = trimGrouped(upperGrouped[ug1], true);
    if (uk1) return uk1;
  }
  for (var us1 = 0; us1 < upperSingle.length; us1++) {
    var dHits = upperSingle[us1].match(/[2-7]/g);
    if (dHits && dHits.length >= 2) return upperSingle[us1];
  }

  // Pass 2: Allow all-letter Base32 ONLY for clean uppercase grouped 4x4/8x4 keys or standalone 16/32-char keys
  var hasMixedProse = /[a-z]{2,}/.test(orig) && !/^[A-Za-z]{4}(?:[\s-]+[A-Za-z]{4}){3,7}$|^[A-Za-z]{16}(?:[A-Za-z]{16})?$/.test(orig);
  if (!hasMixedProse) {
    for (var g2 = 0; g2 < origGrouped.length; g2++) {
      var k2 = trimGrouped(origGrouped[g2], false);
      if (k2) return k2;
    }
    for (var s2 = 0; s2 < origSingle.length; s2++) {
      if (origSingle[s2].length === 16 || origSingle[s2].length === 32) return origSingle[s2];
    }
    for (var ug2 = 0; ug2 < upperGrouped.length; ug2++) {
      var uk2 = trimGrouped(upperGrouped[ug2], false);
      if (uk2) return uk2;
    }
  }
  return '';
}

function wxParseSavedVaultLine(line) {
  var raw = String(line || '').trim();
  if (!raw) return { username: '', password: '', twofa: '', cookies: '', email: '' };
  var parts = raw.split('|').map(function (s) { return String(s || '').trim(); });
  var cookies = '';
  var twofa = '';
  var email = '';
  var username = '';
  var password = '';
  if (parts.length >= 2) {
    var last = parts[parts.length - 1];
    if (last.indexOf('=') !== -1 && (last.indexOf(';') !== -1 || /sessionid=|csrftoken=|ds_user_id=|mid=|datr=/.test(last))) {
      cookies = parts.pop() || '';
    }
  }
  if (parts.length >= 2) {
    var cand = parts[parts.length - 1].replace(/[\s-]+/g, '').toUpperCase();
    if (parts[parts.length - 1].toUpperCase() === '2FA_VERIFIED' || /^[A-Z2-7]{16,32}$/.test(cand)) {
      twofa = parts.pop() || '';
    }
  }
  if (parts.length >= 3) {
    email = parts[0];
    username = parts[1];
    password = parts[2];
  } else if (parts.length === 2) {
    if (parts[0].indexOf('@') !== -1 && parts[0].indexOf('.') !== -1) {
      email = parts[0];
      username = parts[0];
    } else {
      username = parts[0];
    }
    password = parts[1];
  } else if (parts.length === 1) {
    if (parts[0].indexOf('@') !== -1 && parts[0].indexOf('.') !== -1) {
      email = parts[0];
    }
    username = parts[0];
  }
  return { username: username, password: password, twofa: twofa, cookies: cookies, email: email };
}

function wxBuildSavedAccountsCsv(lines) {
  function escCsv(v) {
    var s = String(v || '');
    return '"' + s.replace(/"/g, '""') + '"';
  }
  var out = ['"Username","Password","2FA Key","Cookies","Email"'];
  var arr = Array.isArray(lines) ? lines : [];
  for (var i = 0; i < arr.length; i++) {
    var row = wxParseSavedVaultLine(arr[i]);
    if (!row.username && !row.password && !row.twofa && !row.cookies && !row.email) continue;
    out.push([escCsv(row.username), escCsv(row.password), escCsv(row.twofa), escCsv(row.cookies), escCsv(row.email)].join(','));
  }
  return '\uFEFF' + out.join('\n');
}

function wxDownloadFile(filename, content, mimeType) {
  try {
    if (typeof window !== 'undefined' && window.WXAndroid && typeof window.WXAndroid.exportTextFile === 'function') {
      window.WXAndroid.exportTextFile(String(filename || 'export.txt'), String(mimeType || 'text/plain;charset=utf-8'), String(content || ''));
      return true;
    }
  } catch (e) {}
  try {
    var blob = new Blob([String(content || '')], { type: mimeType || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'export.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { a.remove(); URL.revokeObjectURL(url); } catch (e) {}
    }, 300);
    return true;
  } catch (e) {
    return false;
  }
}

function wxDownloadTxtFile(filename, lines) {
  var content = Array.isArray(lines) ? lines.join('\n') : String(lines || '');
  return wxDownloadFile(filename || 'export.txt', content, 'text/plain;charset=utf-8');
}


  var extSettings = wxDefaultSettings(CONFIG.DEFAULT_DOB);
  var savedVault = [];
  var failedVault = [];
  var savedVaultBackup = [];
  var failedVaultBackup = [];
  var passPool = [];
  var autoSession = {
    active: false,
    queue: [],
    index: 0,
    currentMail: null,
    currentAcct: null,
    baselineSigs: {},
    usedCodes: {},
    twofaKey: '',
    lastCookies: '',
    twofaDone: false,
    lastOtpPollAt: 0,
    otpPollBusy: false,
    lastQrActionAt: 0,
    lastTotpFillAt: 0,
    savedCurrent: false,
    pendingNextAfterLogout: false,
    pendingHumanPrompt: null,
    activeAccountSig: ''
  };
  var lastHumanChallengeHandledAt = 0;
  var lastPostLogoutRedirectAt = 0;
  var DIRECT_LOGOUT_URL = 'https://www.instagram.com/accounts/logout/';
  var panelSize = { width: 320, scale: 1, taHeight: 92 };
  var activeTab = 'run';
  var vaultTab = 'saved';
  var autoNextTimer = null;

  function persistPanelSize() {
    try {
      persistLocalPair(WX_EXT_PANEL_SIZE_KEY, JSON.stringify(panelSize));
    } catch (e) {}
  }

  function applyPanelSize() {
    try {
      if (isWxAndroidAppHost()) return;
      if (!panel) return;
      var maxW = Math.min(520, Math.max(240, (window.innerWidth || 380) - 12));
      var w = Math.max(220, Math.min(maxW, Number(panelSize.width) || 320));
      var s = Math.max(0.7, Math.min(1.5, Number(panelSize.scale) || 1));
      var h = Math.max(56, Math.min(300, Number(panelSize.taHeight) || 92));
      panelSize.width = Math.round(w);
      panelSize.scale = Math.round(s * 100) / 100;
      panelSize.taHeight = Math.round(h);
      panel.style.width = panelSize.width + 'px';
      panel.style.transform = panelSize.scale === 1 ? '' : ('scale(' + panelSize.scale + ')');
      panel.style.transformOrigin = panel.style.left ? 'top left' : 'top right';
      if (textarea) textarea.style.height = panelSize.taHeight + 'px';
    } catch (e) {}
  }

  function persistExtSettings() {
    persistLocalPair(WX_EXT_SETTINGS_KEY, JSON.stringify(extSettings));
  }

  function persistSavedVault() {
    persistLocalPair(WX_EXT_SAVED_KEY, JSON.stringify(savedVault));
    syncVaultUI();
  }

  function persistFailedVault() {
    persistLocalPair(WX_EXT_FAILED_KEY, JSON.stringify(failedVault));
    syncVaultUI();
  }

  function persistSavedVaultBackup() {
    persistLocalPair(WX_EXT_SAVED_BACKUP_KEY, JSON.stringify(savedVaultBackup));
    syncVaultUI();
  }

  function persistFailedVaultBackup() {
    persistLocalPair(WX_EXT_FAILED_BACKUP_KEY, JSON.stringify(failedVaultBackup));
    syncVaultUI();
  }

  function persistPassPool() {
    persistLocalPair(WX_EXT_PASS_POOL_KEY, JSON.stringify(passPool));
    syncSettingsUI();
  }

  function persistAutoSession() {
    try {
      persistLocalPair(WX_EXT_AUTO_STATE_KEY, JSON.stringify({
        active: !!autoSession.active,
        queue: autoSession.queue || [],
        index: autoSession.index || 0,
        currentMail: autoSession.currentMail || null,
        currentAcct: autoSession.currentAcct || null,
        baselineSigs: autoSession.baselineSigs || {},
        usedCodes: autoSession.usedCodes || {},
        twofaKey: autoSession.twofaKey || '',
        lastCookies: autoSession.lastCookies || '',
        twofaDone: !!autoSession.twofaDone,
        savedCurrent: !!autoSession.savedCurrent,
        pendingNextAfterLogout: !!autoSession.pendingNextAfterLogout,
        pendingHumanPrompt: autoSession.pendingHumanPrompt || null,
        activeAccountSig: autoSession.activeAccountSig || ''
      }));
    } catch (e) {}
  }

  function hydrateAdvancedStateFromMap(map) {
    try {
      if (map && map[WX_EXT_SETTINGS_KEY]) {
        extSettings = Object.assign(wxDefaultSettings(CONFIG.DEFAULT_DOB), JSON.parse(map[WX_EXT_SETTINGS_KEY]));
      }
    } catch (e) {}
    try {
      if (map && map[WX_EXT_SAVED_KEY]) {
        var sv = JSON.parse(map[WX_EXT_SAVED_KEY]);
        if (Array.isArray(sv)) savedVault = sv;
      }
    } catch (e) {}
    try {
      if (map && map[WX_EXT_FAILED_KEY]) {
        var fv = JSON.parse(map[WX_EXT_FAILED_KEY]);
        if (Array.isArray(fv)) failedVault = fv;
      }
    } catch (e) {}
    try {
      if (map && map[WX_EXT_SAVED_BACKUP_KEY]) {
        var svb = JSON.parse(map[WX_EXT_SAVED_BACKUP_KEY]);
        if (Array.isArray(svb)) savedVaultBackup = svb;
      }
    } catch (e) {}
    try {
      if (map && map[WX_EXT_FAILED_BACKUP_KEY]) {
        var fvb = JSON.parse(map[WX_EXT_FAILED_BACKUP_KEY]);
        if (Array.isArray(fvb)) failedVaultBackup = fvb;
      }
    } catch (e) {}
    try {
      if (map && map[WX_EXT_PASS_POOL_KEY]) {
        var pp = JSON.parse(map[WX_EXT_PASS_POOL_KEY]);
        if (Array.isArray(pp)) passPool = pp;
      }
    } catch (e) {}
    try {
      if (map && map[WX_EXT_AUTO_STATE_KEY]) {
        var as = JSON.parse(map[WX_EXT_AUTO_STATE_KEY]);
        if (as && typeof as === 'object') {
          autoSession = Object.assign(autoSession, as, { otpPollBusy: false });
        }
      }
    } catch (e) {}
    try {
      if (map && map[WX_EXT_PANEL_SIZE_KEY]) {
        var ps = JSON.parse(map[WX_EXT_PANEL_SIZE_KEY]);
        if (ps && typeof ps === 'object') {
          panelSize = Object.assign(panelSize, ps);
        }
      }
    } catch (e) {}
    applyPanelSize();
    syncSettingsUI();
    syncVaultUI();
  }

  function hydrateAdvancedStateLocalSync() {
    var map = {};
    var keys = [WX_EXT_SETTINGS_KEY, WX_EXT_SAVED_KEY, WX_EXT_FAILED_KEY, WX_EXT_SAVED_BACKUP_KEY, WX_EXT_FAILED_BACKUP_KEY, WX_EXT_PASS_POOL_KEY, WX_EXT_AUTO_STATE_KEY, WX_EXT_PANEL_SIZE_KEY];
    for (var i = 0; i < keys.length; i++) {
      var val = '';
      try { if (typeof GM_getValue === 'function') val = GM_getValue(keys[i], ''); } catch (e) {}
      if (!val) {
        try { val = localStorage.getItem(keys[i]) || ''; } catch (e) {}
      }
      if (val) map[keys[i]] = val;
    }
    hydrateAdvancedStateFromMap(map);
  }

  async function wxFetchMailInbox(entry) {
    if (!entry || !entry.email) return { ok: false, messages: [], error: 'No email' };
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        var res = await new Promise(function (resolve) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 18000);
          try {
            chrome.runtime.sendMessage({ type: 'WX_MAIL_FETCH', entry: entry }, function (resp) {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (chrome.runtime.lastError || !resp) { resolve(null); return; }
              resolve(resp);
            });
          } catch (e) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
          }
        });
        if (res && typeof res.ok === 'boolean') return res;
      }
    } catch (e) {}
    // Userscript fallback via GM_xmlhttpRequest directly to MailGen
    try {
      var payload = entry.refresh_token && entry.client_id
        ? { data: (entry.mail_password ? (entry.email + '|' + entry.mail_password + '|' + entry.refresh_token + '|' + entry.client_id) : (entry.email + '|' + entry.refresh_token + '|' + entry.client_id + '|')), mode: 'oauth' }
        : { email: entry.email };
      var url = entry.refresh_token && entry.client_id ? 'https://mailgen.shop/api/get-inbox' : 'https://mailgen.shop/api/edu-mail';
      var gmRes = await gmHttpRequest('POST', url, payload);
      if (gmRes && gmRes.ok && gmRes.data && Array.isArray(gmRes.data.messages)) {
        return { ok: true, messages: gmRes.data.messages, source: 'gm-mailgen', error: '' };
      }
    } catch (e) {}
    return { ok: false, messages: [], error: 'Mail fetch unavailable' };
  }

  async function snapshotInboxBaseline(mailEntry) {
    var sigs = {};
    if (!mailEntry || !mailEntry.email) return sigs;
    var res = await wxFetchMailInbox(mailEntry);
    if (res && res.ok) {
      if (res.workingMode && res.workingData) {
        mailEntry.workingMode = res.workingMode;
        mailEntry.workingData = res.workingData;
      }
      if (res.rotatedRefreshToken) mailEntry.refresh_token = res.rotatedRefreshToken;
      var msgs = Array.isArray(res.messages) ? res.messages : [];
      for (var i = 0; i < msgs.length; i++) {
        var s = wxMsgSignature(msgs[i]);
        if (s) sigs[s] = 1;
      }
    }
    return sigs;
  }

  function recordCurrentAccountToVault(cookiesText) {
    if (!extSettings.saveAccounts || autoSession.savedCurrent) return false;
    var acct = autoSession.currentAcct || parseList(textarea ? textarea.value : '');
    if (!acct || (!acct.username && !acct.email)) return false;
    var line = wxFormatVaultEntry({
      email: acct.email || (autoSession.currentMail ? autoSession.currentMail.email : ''),
      username: acct.username || '',
      password: acct.password || '',
      twofaKey: autoSession.twofaKey || '',
      cookies: cookiesText || autoSession.lastCookies || ''
    }, extSettings);
    if (!line) return false;
    autoSession.savedCurrent = true;
    savedVault.push(line);
    persistSavedVault();
    persistAutoSession();
    log('Saved verified account to Vault (' + savedVault.length + ')');
    return true;
  }

  function recordCurrentMailToFailed(reason) {
    if (!autoSession.active || !autoSession.currentMail) return false;
    var raw = String(autoSession.currentMail.raw_line || autoSession.currentMail.email || '').trim();
    if (!raw) return false;
    if (failedVault.indexOf(raw) === -1) {
      failedVault.push(raw);
      persistFailedVault();
      log('Moved mail to Failed Vault (' + (reason || 'failed') + ')');
    }
    return true;
  }

  function syncSettingsUI() {
    try {
      if (!panel) return;
      var modeAutoBtn = panel.querySelector('#wx-mode-auto');
      var modeManualBtn = panel.querySelector('#wx-mode-manual');
      var isAuto = extSettings.workflowMode === 'auto';
      if (modeAutoBtn && modeManualBtn) {
        modeAutoBtn.style.background = isAuto ? '#0ea5e9' : '#1e293b';
        modeAutoBtn.style.color = isAuto ? '#ffffff' : '#94a3b8';
        modeManualBtn.style.background = !isAuto ? '#0ea5e9' : '#1e293b';
        modeManualBtn.style.color = !isAuto ? '#ffffff' : '#94a3b8';
      }
      var listEl = panel.querySelector('#igaf-list');
      if (listEl) {
        listEl.placeholder = isAuto
          ? 'email|password|refresh_token|client_id\n(Paste Hotmail list — 1 per line or upload .txt)'
          : 'First name: ...\nLogin: ...\nPassword: ...\nEmail: ...';
      }
      var autoCtrlBox = panel.querySelector('#wx-auto-controls');
      if (autoCtrlBox) autoCtrlBox.style.display = isAuto ? 'block' : 'none';
      var uploadMailBtn = panel.querySelector('#wx-upload-mail');
      if (uploadMailBtn) uploadMailBtn.style.display = isAuto ? 'inline-flex' : 'none';
      var qBadge = panel.querySelector('#wx-queue-badge');
      if (qBadge) {
        if (isAuto && autoSession.queue && autoSession.queue.length > 0) {
          qBadge.style.display = 'inline-block';
          qBadge.textContent = Math.min(autoSession.index + 1, autoSession.queue.length) + '/' + autoSession.queue.length;
        } else if (isAuto) {
          var qCount = wxParseMailQueue(listEl ? listEl.value : '').length;
          qBadge.style.display = qCount > 0 ? 'inline-block' : 'none';
          qBadge.textContent = qCount + ' mails';
        } else {
          qBadge.style.display = 'none';
        }
      }
      var loBtns = panel.querySelectorAll('[data-wx-logout]');
      for (var i = 0; i < loBtns.length; i++) {
        var m = loBtns[i].getAttribute('data-wx-logout');
        var act = extSettings.logoutMode === m;
        loBtns[i].style.background = act ? '#16a34a' : '#1e293b';
        loBtns[i].style.color = act ? '#ffffff' : '#cbd5e1';
        loBtns[i].style.borderColor = act ? '#22c55e' : '#334155';
      }
      var mapToggle = [
        ['#wx-tog-autonext', !!extSettings.autoNextAccount],
        ['#wx-tog-humanskip', !!extSettings.autoSkipHuman],
        ['#wx-tog-totp', !!extSettings.autoTotp],
        ['#wx-tog-save', !!extSettings.saveAccounts],
        ['#wx-tog-em', !!extSettings.saveEmail],
        ['#wx-tog-2fa', !!extSettings.save2fa],
        ['#wx-tog-ck', !!extSettings.saveCookies],
        ['#wx-tog-randpw', !!extSettings.randomPassword]
      ];
      for (var j = 0; j < mapToggle.length; j++) {
        var el = panel.querySelector(mapToggle[j][0]);
        var isOn = mapToggle[j][1];
        if (el) {
          el.textContent = isOn ? 'ON' : 'OFF';
          el.style.background = isOn ? '#16a34a' : '#dc2626';
          el.style.color = '#ffffff';
          el.style.borderColor = isOn ? '#22c55e' : '#ef4444';
        }
      }
      var homeCkBtn = panel.querySelector('#igaf-check-cookies');
      if (homeCkBtn) {
        var ckEnabled = !!extSettings.saveCookies;
        homeCkBtn.style.background = ckEnabled ? '#16a34a' : '#dc2626';
        homeCkBtn.style.borderColor = ckEnabled ? '#22c55e' : '#ef4444';
        homeCkBtn.style.color = '#ffffff';
        homeCkBtn.innerHTML = WX_ICONS.cookie + '<span>Cookies: ' + (ckEnabled ? 'ON' : 'OFF') + '</span>';
      }
      if (!extSettings.saveCookies) {
        var cWrap = panel.querySelector('#igaf-cookie-wrap');
        if (cWrap) cWrap.style.display = 'none';
      }
      var keyPreview = panel.querySelector('#wx-2fa-key-preview');
      if (keyPreview) {
        keyPreview.value = autoSession.twofaKey || '';
      }
      var cpInp = panel.querySelector('#wx-common-pw');
      if (cpInp && document.activeElement !== cpInp) cpInp.value = extSettings.commonPassword || '';
      var dobEl = panel.querySelector('#igaf-dob');
      if (dobEl && document.activeElement !== dobEl && extSettings.dob) dobEl.value = extSettings.dob;
      var pwPoolBadge = panel.querySelector('#wx-pw-pool-count');
      if (pwPoolBadge) pwPoolBadge.textContent = passPool.length > 0 ? ('(' + passPool.length + ')') : '';
      renderHumanPromptUI();
      notifyAndroidHostState();
    } catch (e) {}
  }

  function renderHumanPromptUI() {
    try {
      if (!panel) return;
      var box = panel.querySelector('#wx-human-prompt');
      if (!box) return;
      var prompt = autoSession.pendingHumanPrompt;
      if (!prompt || isWxAndroidAppHost()) {
        box.style.display = 'none';
        return;
      }
      var msgEl = panel.querySelector('#wx-human-prompt-msg');
      var contBtn = panel.querySelector('#wx-human-continue');
      var rem = Number(prompt.remainingCount) || 0;
      if (msgEl) {
        msgEl.textContent = 'Human Verification on ' + (prompt.email || 'current account') + '. ' +
          (rem > 0 ? (rem + ' Hotmail(s) left. Logout & continue next?') : 'No more Hotmails left in queue.');
      }
      if (contBtn) contBtn.style.display = rem > 0 ? 'inline-flex' : 'none';
      box.style.display = 'block';
    } catch (e) {}
  }

  function syncVaultUI() {
    try {
      if (!panel) return;
      var sCnt = panel.querySelector('#wx-saved-cnt');
      var fCnt = panel.querySelector('#wx-failed-cnt');
      var navBadge = panel.querySelector('#wx-nav-vault-cnt');
      var quickBadge = panel.querySelector('#wx-quick-vault-cnt');
      if (sCnt) sCnt.textContent = String(savedVault.length);
      if (fCnt) fCnt.textContent = String(failedVault.length);
      if (navBadge) navBadge.textContent = String(savedVault.length);
      if (quickBadge) quickBadge.textContent = String(savedVault.length);
      var tSaved = panel.querySelector('#wx-vtab-saved');
      var tFailed = panel.querySelector('#wx-vtab-failed');
      if (tSaved && tFailed) {
        tSaved.style.background = vaultTab === 'saved' ? '#16a34a' : '#1e293b';
        tSaved.style.color = vaultTab === 'saved' ? '#ffffff' : '#94a3b8';
        tFailed.style.background = vaultTab === 'failed' ? '#dc2626' : '#1e293b';
        tFailed.style.color = vaultTab === 'failed' ? '#ffffff' : '#94a3b8';
      }
      var box = panel.querySelector('#wx-vault-out');
      if (box) {
        var list = vaultTab === 'saved' ? savedVault : failedVault;
        box.value = list.join('\n');
        box.placeholder = vaultTab === 'saved' ? 'No saved 2FA accounts yet' : 'No failed mail lines yet';
      }
      var restoreBtn = panel.querySelector('#wx-vault-restore');
      if (restoreBtn) {
        var bk = vaultTab === 'saved' ? savedVaultBackup : failedVaultBackup;
        var hasBk = Array.isArray(bk) && bk.length > 0;
        restoreBtn.disabled = !hasBk;
        restoreBtn.style.opacity = hasBk ? '1' : '0.45';
        restoreBtn.style.background = hasBk ? '#d97706' : '#1e293b';
        restoreBtn.style.borderColor = hasBk ? '#f59e0b' : '#334155';
        restoreBtn.style.color = hasBk ? '#ffffff' : '#94a3b8';
        restoreBtn.innerHTML = WX_ICONS.restore + '<span>Restore' + (hasBk ? ' (' + bk.length + ')' : '') + '</span>';
      }
      notifyAndroidHostState();
    } catch (e) {}
  }

  function switchPanelTab(tabName) {
    activeTab = tabName || 'run';
    try {
      if (!panel) return;
      var tabs = ['run', '2fa', 'settings', 'vault'];
      for (var i = 0; i < tabs.length; i++) {
        var t = tabs[i];
        var pane = panel.querySelector('#wx-pane-' + t);
        var btn = panel.querySelector('#wx-tab-' + t);
        if (pane) pane.style.display = t === activeTab ? 'block' : 'none';
        if (btn) {
          btn.style.background = t === activeTab ? '#0ea5e9' : '#1e293b';
          btn.style.color = t === activeTab ? '#ffffff' : '#cbd5e1';
          btn.style.borderColor = t === activeTab ? '#38bdf8' : '#334155';
        }
      }
      if (activeTab === 'vault') syncVaultUI();
      if (activeTab === 'settings' || activeTab === '2fa') syncSettingsUI();
    } catch (e) {}
  }

  async function tryAutoFillOtpFromInbox(inputEl, targetDigits, label) {
    if (!autoSession.active || !autoSession.currentMail || !inputEl) return false;
    var now = Date.now();
    if (autoSession.otpPollBusy || (now - (autoSession.lastOtpPollAt || 0) < 2800)) return false;
    autoSession.otpPollBusy = true;
    autoSession.lastOtpPollAt = now;
    try {
      setStatusLabel(label + ' — checking inbox...');
      var res = await wxFetchMailInbox(autoSession.currentMail);
      if (res && res.ok) {
        if (res.workingMode && res.workingData) {
          autoSession.currentMail.workingMode = res.workingMode;
          autoSession.currentMail.workingData = res.workingData;
        }
        if (res.rotatedRefreshToken) autoSession.currentMail.refresh_token = res.rotatedRefreshToken;
        var found = wxExtractOtpFromMessages(res.messages || [], targetDigits, autoSession.baselineSigs, autoSession.usedCodes);
        if (found && found.code) {
          autoSession.usedCodes[found.code] = 1;
          if (found.sig) autoSession.baselineSigs[found.sig] = 1;
          persistAutoSession();
          setNativeValue(inputEl, found.code);
          log('Auto OTP filled (' + targetDigits + '-digit): ' + found.code);
          setStatusLabel(label + ' — OTP ' + found.code + ' filled!');
          return true;
        }
      }
    } catch (e) {}
    finally {
      autoSession.otpPollBusy = false;
    }
    return false;
  }

  function getActiveListKey(mode) {
    return (mode || extSettings.workflowMode) === 'auto' ? LIST_KEY_AUTO : LIST_KEY_MANUAL;
  }

  function getBufferedListText(mode) {
    return (mode || extSettings.workflowMode) === 'auto' ? String(autoListText || '') : String(manualListText || '');
  }

  function saveListTextForMode(mode, val) {
    var targetMode = mode === 'auto' ? 'auto' : 'manual';
    var cleanVal = String(val || '');
    var k = getActiveListKey(targetMode);
    if (targetMode === 'auto') autoListText = cleanVal;
    else manualListText = cleanVal;
    if ((extSettings.workflowMode || 'manual') === targetMode) {
      hydratedListText = cleanVal;
    }
    try {
      if (cleanVal) localStorage.setItem(k, cleanVal);
      else localStorage.removeItem(k);
    } catch (e) {}
    try { if (typeof GM_setValue === 'function') GM_setValue(k, cleanVal); } catch (e) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        var obj = {};
        obj[k] = cleanVal;
        chrome.storage.local.set(obj);
      }
    } catch (e) {}
  }

  function switchWorkflowMode(nextMode) {
    var targetMode = nextMode === 'auto' ? 'auto' : 'manual';
    var prevMode = extSettings.workflowMode === 'auto' ? 'auto' : 'manual';
    if (prevMode !== targetMode && textarea && !isWxAndroidAppHost()) {
      saveListTextForMode(prevMode, String(textarea.value || ''));
    }
    extSettings.workflowMode = targetMode;
    persistExtSettings();
    var targetTxt = getBufferedListText(targetMode);
    hydratedListText = targetTxt;
    if (textarea && textarea.value !== targetTxt) {
      textarea.value = targetTxt;
    }
    syncSettingsUI();
    notifyAndroidHostState();
  }

  function consumeCurrentAutoMailFromQueue() {
    var list = Array.isArray(autoSession.queue) ? autoSession.queue.slice() : [];
    var curIdx = Number(autoSession.index) || 0;
    if (list.length > 0) {
      if (curIdx >= 0 && curIdx < list.length) {
        list.splice(curIdx, 1);
      } else {
        list.shift();
      }
    }
    autoSession.queue = list;
    autoSession.index = 0;
    var remainingText = list
      .map(function (it) { return it && it.raw_line ? String(it.raw_line) : ''; })
      .filter(Boolean)
      .join('\n');
    saveListTextForMode('auto', remainingText);
    if (textarea && extSettings.workflowMode === 'auto') textarea.value = remainingText;
    return { remaining: list, remainingText: remainingText };
  }

  function scheduleAutoNextQueueItem(reason, deferAfterLogout, alreadyConsumed) {
    if (!autoSession.active) return false;
    var res = alreadyConsumed
      ? {
          remaining: Array.isArray(autoSession.queue) ? autoSession.queue : [],
          remainingText: (Array.isArray(autoSession.queue) ? autoSession.queue : [])
            .map(function (it) { return it && it.raw_line ? String(it.raw_line) : ''; })
            .filter(Boolean)
            .join('\n')
        }
      : consumeCurrentAutoMailFromQueue();
    var remaining = res.remaining;
    autoSession.currentMail = null;
    autoSession.currentAcct = null;
    autoSession.twofaKey = '';
    autoSession.lastCookies = '';
    autoSession.twofaDone = false;
    autoSession.savedCurrent = false;
    autoSession.baselineSigs = {};
    autoSession.usedCodes = {};
    autoSession.pendingHumanPrompt = null;
    autoSession.activeAccountSig = '';
    runtimeState.activeAccountSig = '';

    if (!remaining.length) {
      autoSession.active = false;
      autoSession.pendingNextAfterLogout = false;
      persistAutoSession();
      syncSettingsUI();
      updatePanelUI('Auto Queue finished (' + savedVault.length + ' saved, ' + failedVault.length + ' failed)');
      return false;
    }

    if (!extSettings.autoNextAccount) {
      autoSession.active = false;
      autoSession.pendingNextAfterLogout = false;
      persistAutoSession();
      syncSettingsUI();
      updatePanelUI('Account done — Auto Next OFF (' + remaining.length + ' mail(s) left). Tap Start for next.');
      return false;
    }

    autoSession.index = 0;
    autoSession.pendingNextAfterLogout = !!deferAfterLogout;
    persistAutoSession();
    syncSettingsUI();
    updatePanelUI('Auto Next ON: ' + remaining.length + ' mail(s) left — starting next...');
    if (deferAfterLogout) return true;
    if (autoNextTimer) clearTimeout(autoNextTimer);
    autoNextTimer = setTimeout(function () {
      if (!autoSession.active) return;
      if (!isActualSignupFormPage()) {
        window.location.href = wxBuildInstagramUrlPreservingLang('https://www.instagram.com/accounts/emailsignup/');
        return;
      }
      startAutoMailItemAt(0, true);
    }, 1800);
    return true;
  }

  async function resolveHumanVerificationPrompt(shouldContinue) {
    autoSession.pendingHumanPrompt = null;
    lastHumanChallengeHandledAt = Date.now();
    renderHumanPromptUI();
    if (!shouldContinue) {
      autoSession.active = false;
      autoSession.pendingNextAfterLogout = false;
      persistAutoSession();
      syncSettingsUI();
      updatePanelUI('Stopped on Human Verification — tap Start when ready.');
      return false;
    }
    var rawText = textarea ? textarea.value : String(hydratedListText || '');
    var q = wxParseMailQueue(rawText);
    if (!q.length && Array.isArray(autoSession.queue) && autoSession.queue.length) {
      q = autoSession.queue.slice();
    }
    if (!q.length) {
      autoSession.active = false;
      autoSession.pendingNextAfterLogout = false;
      persistAutoSession();
      syncSettingsUI();
      updatePanelUI('No remaining Hotmails left — logging out...');
      await clearAndResetAll('No remaining Hotmails — logging out...');
      window.location.href = DIRECT_LOGOUT_URL;
      return false;
    }
    autoSession.active = true;
    autoSession.queue = q;
    autoSession.index = 0;
    autoSession.currentMail = null;
    autoSession.currentAcct = null;
    autoSession.twofaKey = '';
    autoSession.lastCookies = '';
    autoSession.twofaDone = false;
    autoSession.savedCurrent = false;
    autoSession.baselineSigs = {};
    autoSession.usedCodes = {};
    autoSession.pendingNextAfterLogout = true;
    autoSession.activeAccountSig = '';
    runtimeState.running = false;
    runtimeState.phase = PHASES.IDLE;
    runtimeState.activeAccountSig = '';
    runtimeState.statusLabel = 'Continuing to next Hotmail (' + q.length + ' left) — logging out...';
    var nextListText = q.map(function (it) { return it && it.raw_line ? String(it.raw_line) : ''; }).filter(Boolean).join('\n');
    if (textarea) textarea.value = nextListText;
    await flushClearedStateToStorageAsync(JSON.stringify(runtimeState), nextListText);
    syncSettingsUI();
    updatePanelUI(runtimeState.statusLabel);
    window.location.href = DIRECT_LOGOUT_URL;
    return true;
  }

  async function startAutoMailItemAt(idx, doSubmit) {
    if (!autoSession.active || !Array.isArray(autoSession.queue) || idx >= autoSession.queue.length) return;
    var mail = autoSession.queue[idx];
    if (!mail) return;
    var itemSig = 'auto:' + String(mail.email || '').trim().toLowerCase() + '|' + String(mail.raw_line || '').trim();
    var ident = wxGenIdentity();
    var pwd = wxResolveAutoPass(extSettings, passPool);
    var dobVal = wxPickAdultDob(extSettings.dob || CONFIG.DEFAULT_DOB);
    var acct = { fullName: ident.fullName, username: ident.username, password: pwd, email: mail.email };
    autoSession.index = idx;
    autoSession.currentMail = mail;
    autoSession.currentAcct = acct;
    autoSession.twofaKey = '';
    autoSession.lastCookies = '';
    autoSession.twofaDone = false;
    autoSession.savedCurrent = false;
    autoSession.usedCodes = {};
    autoSession.pendingNextAfterLogout = false;
    autoSession.pendingHumanPrompt = null;
    autoSession.activeAccountSig = itemSig;
    runtimeState.activeAccountSig = itemSig;
    runtimeState.signupStartedAt = Date.now();
    runToken++;
    manualStopAt = 0;
    var myToken = runToken;
    clearLastCapturedCookies();
    clearCookie(LOGOUT_ARM_COOKIE);
    initialUrlLogoutFlag = false;
    runtimeState.logoutArmed = false;
    runtimeState.logoutArmedAt = 0;
    runtimeState.step2Submitted = false;
    runtimeState.step3RedirectDone = false;
    runtimeState.authCodeSubmitted = false;
    runtimeState.step10RedirectDone = false;
    runtimeState.logoutWaitStartedAt = 0;
    runtimeState.cookiesCopiedBeforeLogout = false;
    runtimeState.lastSignupCode = '';
    runtimeState.lastEmail2faCode = '';
    runtimeState.lastAuthCode = '';
    runtimeState.signupSubmitted = false;
    runtimeState.lastSignupFillAt = 0;
    runtimeState.lastSignupRedirectAt = 0;
    runtimeState.step2FirstSeenAt = 0;
    runtimeState.step2ResendCount = 0;
    runtimeState.step2DidntGetClickAt = 0;
    runtimeState.step2DidntGetClickAttempts = 0;
    runtimeState.step2ResendPendingModal = false;
    runtimeState.step2LastResendDoneAt = 0;
    runtimeState.email8FirstSeenAt = 0;
    runtimeState.email8ResendCount = 0;
    runtimeState.email8LastResendClickAt = 0;
    runtimeState.email8ResendBtnSawHidden = false;
    // Persist active autoSession + running state IMMEDIATELY BEFORE async inbox fetch so page reloads never drop state
    setPhase(PHASES.SIGNUP_AND_2FA, true, 'Auto [' + (idx + 1) + '/' + autoSession.queue.length + ']: Preparing ' + mail.email + '...');
    startingAutoNextLock = false;
    persistAutoSession();
    syncSettingsUI();
    updatePanelUI();
    await resetBgWorkflowFlags();
    if (!isActiveRun(myToken)) return;
    setStatusLabel('Auto [' + (idx + 1) + '/' + autoSession.queue.length + ']: Snapshotting inbox...');
    autoSession.baselineSigs = await snapshotInboxBaseline(mail);
    if (!isActiveRun(myToken)) return;
    persistAutoSession();
    syncSettingsUI();
    if (!isActualSignupFormPage()) {
      runtimeState.lastSignupRedirectAt = Date.now();
      setPhase(PHASES.SIGNUP_AND_2FA, true, 'Auto [' + (idx + 1) + '/' + autoSession.queue.length + ']: Opening Instagram Signup page...');
      await saveStateAsync();
      window.location.href = wxBuildInstagramUrlPreservingLang('https://www.instagram.com/accounts/emailsignup/');
      return;
    }
    runtimeState.lastSignupFillAt = Date.now();
    setPhase(PHASES.SIGNUP_AND_2FA, true, 'Auto [' + (idx + 1) + '/' + autoSession.queue.length + ']: Filling signup...');
    await fillSignupFormAndSubmit(acct, dobVal, doSubmit && CONFIG.AUTO_SUBMIT_DEFAULT, myToken);
  }

  // =========================================================================
  // SERVER-ENFORCED LICENSE ENGINE (DURATION 1-DEVICE LOCK)
  // =========================================================================
  var LICENSE_KEY_RE = /^WX[PM]?-([1-9][0-9]{0,3}D|([1-9]|[1-9][0-9]|1[0-5][0-9]|16[0-8])H)-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
  var licenseState = {
    valid: false,
    checking: false,
    key: '',
    targetPlatform: '',
    planDays: 0,
    planHours: 0,
    expiresAtMs: 0,
    remainingLabel: '',
    lastVerifiedAt: 0,
    error: 'Enter your license key to unlock WHITE X AUTOMATION.'
  };

  function normalizeLicKey(k) {
    return String(k || '').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
  }

  function getLicKeyTargetPlatform(k) {
    var clean = normalizeLicKey(k);
    if (clean.indexOf('WXP-') === 0) return 'pc';
    if (clean.indexOf('WXM-') === 0) return 'mobile';
    return '';
  }

  function getLicenseKeyPlatformMismatchMessage(licPlatform) {
    if (licPlatform === 'mobile') {
      return 'Phone License Blocked: This key (WXM-...) only works inside the Phone extension. Enter a PC license key (WXP-...).';
    }
    return 'PC License Blocked: This key (WXP-...) only works inside the PC extension. Enter a Phone license key (WXM-...).';
  }

  function formatLicRemaining(ms) {
    if (!ms || ms <= 0) return 'Expired';
    var mins = Math.floor(ms / 60000);
    var d = Math.floor(mins / 1440);
    var h = Math.floor((mins % 1440) / 60);
    var m = mins % 60;
    if (d > 0) return d + 'd ' + h + 'h left';
    if (h > 0) return h + 'h ' + m + 'm left';
    return Math.max(1, m) + 'm left';
  }

  function getStableBrowserFamily() {
    var ua = '';
    var brands = '';
    try { ua = String(navigator.userAgent || '').toLowerCase(); } catch (e) {}
    try {
      if (navigator.userAgentData && Array.isArray(navigator.userAgentData.brands)) {
        brands = navigator.userAgentData.brands.map(function (b) {
          return String((b && b.brand) || '').toLowerCase();
        }).join('|');
      }
    } catch (e) {}
    if (ua.indexOf('firefox') !== -1 || ua.indexOf('fxios') !== -1) return 'ff';
    if (ua.indexOf('vivaldi') !== -1 || brands.indexOf('vivaldi') !== -1) return 'viv';
    if (ua.indexOf('edg') !== -1 || brands.indexOf('edge') !== -1) return 'edg';
    if (ua.indexOf('opr/') !== -1 || ua.indexOf('opera') !== -1 || brands.indexOf('opera') !== -1) return 'opr';
    if (ua.indexOf('yabrowser') !== -1 || brands.indexOf('yandex') !== -1) return 'ya';
    if (ua.indexOf('samsungbrowser') !== -1 || brands.indexOf('samsung') !== -1) return 'sam';
    if (ua.indexOf('mises') !== -1) return 'mis';
    if (ua.indexOf('kiwi') !== -1) return 'kiwi';
    try { if (navigator.brave || brands.indexOf('brave') !== -1) return 'brv'; } catch (e) {}
    if (ua.indexOf('chrome') !== -1 || ua.indexOf('crios') !== -1 || brands.indexOf('chrome') !== -1 || brands.indexOf('chromium') !== -1) return 'chr';
    if (ua.indexOf('safari') !== -1) return 'saf';
    return 'oth';
  }

  function getStableDeviceModelToken() {
    var ua = '';
    try { ua = String(navigator.userAgent || ''); } catch (e) {}
    var mAnd = ua.match(/Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/|[;)])/i);
    if (mAnd && mAnd[1]) {
      return 'and:' + mAnd[1].trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
    }
    if (/iPhone/i.test(ua)) return 'ios:iphone';
    if (/iPad/i.test(ua)) return 'ios:ipad';
    if (/Windows/i.test(ua)) return 'win';
    if (/Macintosh|Mac OS/i.test(ua)) return 'mac';
    if (/Linux/i.test(ua)) return 'lin';
    return 'unk';
  }

  function getStableGpuToken() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return 'nogl';
      var parts = [];
      try {
        var dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          parts.push(String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || ''));
          parts.push(String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || ''));
        }
      } catch (e1) {}
      try { parts.push(String(gl.getParameter(gl.MAX_TEXTURE_SIZE) || '')); } catch (e2) {}
      return parts.join('|').toLowerCase().slice(0, 140) || 'gl';
    } catch (e) {
      return 'nogl';
    }
  }

  function detectRuntimeHardwarePlatform() {
    var ua = '';
    var plat = '';
    var uadMobile = false;
    var uadPlat = '';
    var mtp = 0;
    try { ua = String(navigator.userAgent || '').toLowerCase(); } catch (e) {}
    try { plat = String(navigator.platform || '').toLowerCase(); } catch (e) {}
    try { mtp = Number(navigator.maxTouchPoints) || 0; } catch (e) {}
    try {
      if (navigator.userAgentData) {
        if (navigator.userAgentData.mobile === true) uadMobile = true;
        if (navigator.userAgentData.platform) uadPlat = String(navigator.userAgentData.platform || '').toLowerCase();
      }
    } catch (e) {}

    if (uadMobile || uadPlat === 'android' || uadPlat === 'ios') return 'mobile';
    if (/android|iphone|ipad|ipod|mobile|crios|fxios|edgios|edga|samsungbrowser|mises|kiwi|harmonyos|ucbrowser/.test(ua)) return 'mobile';
    if (/iphone|ipad|ipod|android/.test(plat)) return 'mobile';
    if (plat.indexOf('linux') !== -1 && /(arm|aarch64)/.test(plat)) return 'mobile';
    if ((plat.indexOf('mac') !== -1 || ua.indexOf('macintosh') !== -1) && mtp > 0) return 'mobile';

    var gpu = '';
    try { gpu = String(getStableGpuToken() || '').toLowerCase(); } catch (e) {}
    if (gpu && /(adreno|mali-|mali |powervr|immortalis|xclipse|videocore)/.test(gpu) && plat.indexOf('win') === -1) return 'mobile';

    if (uadPlat === 'windows' || uadPlat === 'macos' || uadPlat === 'chrome os') return 'pc';
    if (plat.indexOf('win') !== -1 || ua.indexOf('windows nt') !== -1) return 'pc';
    if ((plat.indexOf('mac') !== -1 || ua.indexOf('macintosh') !== -1) && mtp === 0) return 'pc';
    if (plat.indexOf('linux') !== -1 && mtp === 0) return 'pc';
    return 'pc';
  }

  function isWxAndroidAppHost() {
    try {
      return typeof window !== 'undefined' && !!window.WXAndroid;
    } catch (e) {
      return false;
    }
  }

  function isRuntimePlatformMatched() {
    if (isWxAndroidAppHost() && EXT_DEVICE_PLATFORM === 'mobile') return true;
    return detectRuntimeHardwarePlatform() === EXT_DEVICE_PLATFORM;
  }

  function getPlatformBlockMessage() {
    return EXT_DEVICE_PLATFORM === 'mobile'
      ? 'Phone Extension Blocked: This build only works on Phone / Mobile (Android / iOS). Use the PC Extension on desktop.'
      : 'PC Extension Blocked: This build only works on Desktop PC (Windows / macOS / Linux). Use the Phone Extension on mobile.';
  }

  function isContentIdPlatformCompatible(id) {
    var s = String(id || '').trim().toUpperCase();
    if (!/^(DEV|TOOLS)-[A-Z0-9_-]{8,56}$/.test(s)) return false;
    if (s.indexOf('TOOLS-') === 0) return EXT_DEVICE_PLATFORM === 'mobile';
    if (EXT_DEVICE_PLATFORM === 'pc' && /^DEV-FP-[A-Z0-9]+-(AND|IOS)-/.test(s)) return false;
    if (EXT_DEVICE_PLATFORM === 'mobile' && /^DEV-FP-[A-Z0-9]+-(WIN|MAC|LIN)-/.test(s)) return false;
    return true;
  }

  function fallbackDeterministicHex20(str) {
    var h1 = 2166136261;
    var h2 = 3735928559;
    var h3 = 1103515245;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 16777619);
      h2 = Math.imul(h2 ^ (ch + i), 2246822519);
      h3 = Math.imul(h3 ^ (ch * 31 + i), 3266489917);
    }
    var p1 = (h1 >>> 0).toString(16).padStart(8, '0');
    var p2 = (h2 >>> 0).toString(16).padStart(8, '0');
    var p3 = (h3 >>> 0).toString(16).padStart(8, '0');
    return (p1 + p2 + p3).slice(0, 20).toUpperCase();
  }

  async function computeStableDeviceFingerprintAsync() {
    var hc = 0;
    var dm = 0;
    var mtp = 0;
    var plat = '';
    try { hc = Number(navigator.hardwareConcurrency) || 0; } catch (e) {}
    try { dm = Number(navigator.deviceMemory) || 0; } catch (e) {}
    try { mtp = Number(navigator.maxTouchPoints) || 0; } catch (e) {}
    try { plat = String(navigator.platform || '').toLowerCase(); } catch (e) {}
    var rawSig = [
      'wx-fp-v2',
      String(hc),
      String(dm),
      String(mtp),
      plat,
      getStableBrowserFamily(),
      getStableDeviceModelToken(),
      getStableGpuToken()
    ].join('||');
    var fam = String(getStableBrowserFamily() || 'oth').toUpperCase();
    var osTok = String(getStableDeviceModelToken() || 'unk').split(':')[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'UNK';
    var idPrefix = 'DEV-FP-' + fam + '-' + osTok + '-';
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
        var bytes = new TextEncoder().encode(rawSig);
        var digest = await crypto.subtle.digest('SHA-256', bytes);
        var arr = new Uint8Array(digest);
        var hex = '';
        for (var i = 0; i < 8 && i < arr.length; i++) {
          hex += arr[i].toString(16).padStart(2, '0');
        }
        if (hex.length === 16) return idPrefix + hex.toUpperCase();
      }
    } catch (e) {}
    return idPrefix + fallbackDeterministicHex20(rawSig).slice(0, 16);
  }

  function isSyncEligibleKey(k) {
    return k === DEVICE_STORAGE_KEY || k === LICENSE_STORAGE_KEY;
  }

  function persistLocalPair(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
    try { if (typeof GM_setValue === 'function') GM_setValue(k, v); } catch (e) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        var obj = {};
        obj[k] = v;
        chrome.storage.local.set(obj);
      }
    } catch (e) {}
    if (isSyncEligibleKey(k)) {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          var syncObj = {};
          syncObj[k] = v;
          chrome.storage.sync.set(syncObj);
        }
      } catch (e) {}
    }
  }

  function removeLocalKey(k) {
    try { localStorage.removeItem(k); } catch (e) {}
    try { if (typeof GM_deleteValue === 'function') GM_deleteValue(k); } catch (e) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.remove([k]);
      }
    } catch (e) {}
    if (isSyncEligibleKey(k)) {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
          chrome.storage.sync.remove([k]);
        }
      } catch (e) {}
    }
  }

  function readLocalPairAsync(k) {
    return new Promise(function (resolve) {
      var settled = false;
      function done(v) {
        if (settled) return;
        settled = true;
        resolve(v || '');
      }
      var safetyTimer = setTimeout(function () { done(fallbackVal || ''); }, 1200);
      function finishWith(v) {
        clearTimeout(safetyTimer);
        done(v);
      }
      var fallbackVal = '';
      try { if (typeof GM_getValue === 'function') fallbackVal = GM_getValue(k, ''); } catch (e) {}
      if (!fallbackVal) {
        try { fallbackVal = localStorage.getItem(k) || ''; } catch (e) {}
      }
      function checkSyncThenFinish(localVal) {
        if (localVal) {
          finishWith(localVal);
          return;
        }
        if (isSyncEligibleKey(k)) {
          try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
              chrome.storage.sync.get([k], function (sRes) {
                if (chrome.runtime && chrome.runtime.lastError) {
                  if (fallbackVal) persistLocalPair(k, fallbackVal);
                  finishWith(fallbackVal || '');
                  return;
                }
                var synced = (sRes && sRes[k]) ? String(sRes[k]) : '';
                var chosen = synced || fallbackVal || '';
                if (chosen) persistLocalPair(k, chosen);
                finishWith(chosen);
              });
              return;
            }
          } catch (e) {}
        }
        if (fallbackVal) persistLocalPair(k, fallbackVal);
        finishWith(fallbackVal || '');
      }
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get([k], function (res) {
            if (chrome.runtime && chrome.runtime.lastError) {
              checkSyncThenFinish('');
              return;
            }
            var val = (res && res[k]) ? String(res[k]) : '';
            checkSyncThenFinish(val);
          });
          return;
        }
      } catch (e) {}
      checkSyncThenFinish('');
    });
  }

  async function getOrCreateDeviceId() {
    try {
      if (isWxAndroidAppHost() && typeof window.WXAndroid.getDeviceId === 'function') {
        var nativeDevId = String(window.WXAndroid.getDeviceId() || '').trim();
        if (isContentIdPlatformCompatible(nativeDevId)) {
          persistLocalPair(DEVICE_STORAGE_KEY, nativeDevId);
          return nativeDevId;
        }
      }
    } catch (e) {}
    var existing = await readLocalPairAsync(DEVICE_STORAGE_KEY);
    var validExisting = isContentIdPlatformCompatible(existing) ? existing.trim() : '';
    var gpuNow = getStableGpuToken();
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        var bgResp = await new Promise(function (resolve) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 1200);
          try {
            chrome.runtime.sendMessage(
              { type: 'WX_GET_BROWSER_ID', candidateId: validExisting, gpuToken: gpuNow },
              function (resp) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (chrome.runtime.lastError || !resp) { resolve(null); return; }
                resolve(resp);
              }
            );
          } catch (e) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
          }
        });
        if (bgResp && bgResp.code === 'PLATFORM_MISMATCH') {
          platformLockBlocked = true;
          platformBlockedReason = bgResp.message || getPlatformBlockMessage();
          syncLicenseUI();
        }
        var bgDid = bgResp && bgResp.deviceId ? String(bgResp.deviceId || '') : '';
        if (isContentIdPlatformCompatible(bgDid)) {
          persistLocalPair(DEVICE_STORAGE_KEY, bgDid);
          return bgDid;
        }
      }
    } catch (e) {}
    if (validExisting) {
      persistLocalPair(DEVICE_STORAGE_KEY, validExisting);
      return validExisting;
    }
    var created = await computeStableDeviceFingerprintAsync();
    persistLocalPair(DEVICE_STORAGE_KEY, created);
    return created;
  }

  function gmHttpRequest(method, url, bodyObj) {
    return new Promise(function (resolve) {
      var bodyStr = bodyObj ? JSON.stringify(bodyObj) : null;
      if (typeof GM_xmlhttpRequest === 'function') {
        try {
          GM_xmlhttpRequest({
            method: method,
            url: url,
            headers: { 'Content-Type': 'application/json' },
            data: bodyStr,
            timeout: 8000,
            onload: function (res) {
              var parsed = null;
              try { parsed = JSON.parse(res.responseText || '{}'); } catch (e) {}
              resolve({ ok: res.status >= 200 && res.status < 300, status: res.status, data: parsed });
            },
            onerror: function () { resolve({ ok: false, status: 0, data: null }); },
            ontimeout: function () { resolve({ ok: false, status: 0, data: null }); }
          });
          return;
        } catch (e) {}
      }
      var ac = typeof AbortController === 'function' ? new AbortController() : null;
      var tid = ac ? setTimeout(function () { try { ac.abort(); } catch (e) {} }, 8000) : null;
      fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
        signal: ac ? ac.signal : undefined
      }).then(function (r) {
        return r.json().catch(function () { return null; }).then(function (d) {
          resolve({ ok: r.ok, status: r.status, data: d });
        });
      }).catch(function () {
        resolve({ ok: false, status: 0, data: null });
      }).finally(function () {
        if (tid) clearTimeout(tid);
      });
    });
  }

  async function verifyLicenseDirectRest(cleanKey, deviceId, allowActivate) {
    var base = 'https://firestore.googleapis.com/v1/projects/' + LICENSE_CFG.PROJECT_ID + '/databases/' + LICENSE_CFG.DATABASE_ID + '/documents';
    var docName = 'projects/' + LICENSE_CFG.PROJECT_ID + '/databases/' + LICENSE_CFG.DATABASE_ID + '/documents/licenses/' + cleanKey;
    var getUrl = base + '/licenses/' + encodeURIComponent(cleanKey) + '?key=' + encodeURIComponent(LICENSE_CFG.API_KEY);
    var getRes = await gmHttpRequest('GET', getUrl, null);
    if (getRes.status === 0) {
      return { ok: false, code: 'NETWORK', message: 'Cannot reach license server. Check internet connection.' };
    }
    if (getRes.status === 404 || !getRes.ok || !getRes.data || !getRes.data.fields) {
      return { ok: false, code: 'NOT_FOUND', message: 'Invalid license key. Key not found.' };
    }
    var f = getRes.data.fields;
    var status = f.status && f.status.stringValue ? f.status.stringValue : '';
    var docTargetPlatform = f.targetPlatform && f.targetPlatform.stringValue ? String(f.targetPlatform.stringValue).trim().toLowerCase() : '';
    var effectiveLicPlatform = (docTargetPlatform === 'pc' || docTargetPlatform === 'mobile') ? docTargetPlatform : getLicKeyTargetPlatform(cleanKey);
    if (effectiveLicPlatform && effectiveLicPlatform !== EXT_DEVICE_PLATFORM) {
      return { ok: false, code: 'LICENSE_PLATFORM_MISMATCH', message: getLicenseKeyPlatformMismatchMessage(effectiveLicPlatform) };
    }
    var planDays = f.planDays && f.planDays.integerValue ? parseInt(f.planDays.integerValue, 10) : 0;
    var planHours = f.planHours && f.planHours.integerValue ? parseInt(f.planHours.integerValue, 10) : 0;
    var docDevice = f.deviceId && f.deviceId.stringValue ? f.deviceId.stringValue : '';
    var boundDevices = [];
    if (f.boundDevices && f.boundDevices.arrayValue && Array.isArray(f.boundDevices.arrayValue.values)) {
      for (var bi = 0; bi < f.boundDevices.arrayValue.values.length; bi++) {
        var bv = f.boundDevices.arrayValue.values[bi];
        if (bv && bv.stringValue) boundDevices.push(String(bv.stringValue).trim());
      }
    }
    var activatedIso = f.activatedAt && f.activatedAt.timestampValue ? f.activatedAt.timestampValue : '';
    var hasMaxActs = !!(f.maxActivations && f.maxActivations.integerValue !== undefined);
    var maxActs = hasMaxActs ? Math.max(1, parseInt(f.maxActivations.integerValue, 10) || 1) : 1;
    var hasUsedActs = !!(f.usedActivations && f.usedActivations.integerValue !== undefined);
    var usedActs = hasUsedActs ? Math.max(0, parseInt(f.usedActivations.integerValue, 10) || 0) : Math.max(boundDevices.length, activatedIso ? 1 : 0);

    if (status !== 'active') {
      return { ok: false, code: 'REVOKED', message: 'This license key has been revoked by admin.' };
    }
    var isKnownBrowser = (docDevice && docDevice === deviceId) || boundDevices.indexOf(deviceId) !== -1;
    var existingList = boundDevices.length > 0 ? boundDevices : (docDevice ? [docDevice] : []);
    var currentCount = Math.max(usedActs, existingList.length);
    var canRebindSlot = hasMaxActs && currentCount < maxActs && existingList.length < 50 && (!docDevice || allowActivate);
    if (docDevice && !isKnownBrowser && !canRebindSlot) {
      var isToolsLock = docDevice.indexOf('TOOLS-') === 0 || String(deviceId || '').indexOf('TOOLS-') === 0;
      return {
        ok: false,
        code: 'DEVICE_MISMATCH',
        message: (isToolsLock && maxActs <= 1)
          ? "Tools ID Mismatch: This license key is locked exclusively to another phone's Tools ID."
          : 'Browser limit reached (' + currentCount + '/' + maxActs + ' browsers already bound to this key).'
      };
    }

    function toFsArrayVal(arr) {
      var vals = [];
      for (var ai = 0; ai < arr.length; ai++) vals.push({ stringValue: arr[ai] });
      return { arrayValue: { values: vals } };
    }

    var commitPayload = null;
    if (!docDevice && !activatedIso) {
      if (!allowActivate) {
        return { ok: false, code: 'NEEDS_ACTIVATION', message: 'Enter your license key and click Activate.' };
      }
      var firstFields = {
        deviceId: { stringValue: deviceId },
        boundDevices: toFsArrayVal([deviceId]),
        usedActivations: { integerValue: '1' }
      };
      var firstMask = ['deviceId', 'boundDevices', 'usedActivations'];
      commitPayload = {
        writes: [{
          update: { name: docName, fields: firstFields },
          updateMask: { fieldPaths: firstMask },
          updateTransforms: [
            { fieldPath: 'activatedAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'lastSeenAt', setToServerValue: 'REQUEST_TIME' }
          ],
          currentDocument: { exists: true }
        }]
      };
    } else if (!docDevice && activatedIso) {
      var resetFields = { deviceId: { stringValue: deviceId } };
      var resetMask = ['deviceId'];
      if (hasMaxActs) {
        resetFields.boundDevices = toFsArrayVal([deviceId]);
        resetFields.usedActivations = { integerValue: '1' };
        resetMask.push('boundDevices', 'usedActivations');
      }
      commitPayload = {
        writes: [{
          update: { name: docName, fields: resetFields },
          updateMask: { fieldPaths: resetMask },
          updateTransforms: [{ fieldPath: 'lastSeenAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: true }
        }]
      };
    } else if (docDevice && !activatedIso && isKnownBrowser) {
      if (!allowActivate) {
        return { ok: false, code: 'NEEDS_ACTIVATION', message: 'Enter your license key and click Activate.' };
      }
      commitPayload = {
        writes: [{
          transform: {
            document: docName,
            fieldTransforms: [
              { fieldPath: 'activatedAt', setToServerValue: 'REQUEST_TIME' },
              { fieldPath: 'lastSeenAt', setToServerValue: 'REQUEST_TIME' }
            ]
          },
          currentDocument: { exists: true }
        }]
      };
    } else if (docDevice && !isKnownBrowser && canRebindSlot) {
      if (!allowActivate) {
        return { ok: false, code: 'NEEDS_ACTIVATION', message: 'Enter your license key and click Activate.' };
      }
      var nextList = existingList.concat([deviceId]);
      var nextUsed = boundDevices.length > 0 ? nextList.length : (usedActs + 1);
      var rebindTransforms = !activatedIso
        ? [
            { fieldPath: 'activatedAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'lastSeenAt', setToServerValue: 'REQUEST_TIME' }
          ]
        : [{ fieldPath: 'lastSeenAt', setToServerValue: 'REQUEST_TIME' }];
      commitPayload = {
        writes: [{
          update: {
            name: docName,
            fields: {
              deviceId: { stringValue: deviceId },
              boundDevices: toFsArrayVal(nextList),
              usedActivations: { integerValue: String(nextUsed) }
            }
          },
          updateMask: { fieldPaths: ['deviceId', 'boundDevices', 'usedActivations'] },
          updateTransforms: rebindTransforms,
          currentDocument: { exists: true }
        }]
      };
    } else {
      commitPayload = {
        writes: [{
          transform: {
            document: docName,
            fieldTransforms: [{ fieldPath: 'lastSeenAt', setToServerValue: 'REQUEST_TIME' }]
          },
          currentDocument: { exists: true }
        }]
      };
    }

    var commitUrl = base + ':commit?key=' + encodeURIComponent(LICENSE_CFG.API_KEY);
    var commitRes = await gmHttpRequest('POST', commitUrl, commitPayload);
    if (commitRes.status === 0) {
      return { ok: false, code: 'NETWORK', message: 'Network error verifying license with server.' };
    }
    if (!commitRes.ok) {
      if (activatedIso) {
        var checkDurMs = planHours > 0 ? planHours * 3600 * 1000 : planDays * 86400 * 1000;
        var checkActMs = Date.parse(activatedIso) || 0;
        if (checkActMs > 0 && checkActMs + checkDurMs <= Date.now()) {
          return { ok: false, code: 'EXPIRED', message: 'License has expired. Renew to continue.' };
        }
      }
      return { ok: false, code: 'EXPIRED_OR_DENIED', message: 'License expired or rejected by server.' };
    }

    var serverIso = (commitRes.data && commitRes.data.commitTime) ? commitRes.data.commitTime : new Date().toISOString();
    var serverNowMs = Date.parse(serverIso) || Date.now();
    var activatedMs = activatedIso ? Date.parse(activatedIso) : serverNowMs;
    var durationMs = planHours > 0 ? planHours * 3600 * 1000 : planDays * 86400 * 1000;
    var expiresAtMs = activatedMs + durationMs;
    var remainingMs = Math.max(0, expiresAtMs - serverNowMs);
    if (remainingMs <= 0) {
      return { ok: false, code: 'EXPIRED', message: 'License has expired. Renew to continue.' };
    }
    return {
      ok: true,
      key: cleanKey,
      targetPlatform: effectiveLicPlatform,
      planDays: planDays,
      planHours: planHours,
      expiresAtMs: expiresAtMs,
      remainingMs: remainingMs
    };
  }

  async function verifyLicenseWithServer(rawKey, allowActivate) {
    if (!isRuntimePlatformMatched() || platformLockBlocked) {
      return { ok: false, code: 'PLATFORM_MISMATCH', message: platformBlockedReason || getPlatformBlockMessage() };
    }
    var cleanKey = normalizeLicKey(rawKey);
    if (/^IG[PM]-/.test(cleanKey)) {
      return { ok: false, code: 'PRODUCT_MISMATCH', message: 'IG Creator License Blocked: IGP-/IGM- keys only work inside IG Creator. Enter a WHITE X key (WXP-... or WXM-...).' };
    }
    if (!LICENSE_KEY_RE.test(cleanKey)) {
      var expectedFmt = EXT_DEVICE_PLATFORM === 'mobile' ? 'WXM-7D-XXXX-XXXX-XXXX or WXM-2H-XXXX-XXXX-XXXX' : 'WXP-7D-XXXX-XXXX-XXXX or WXP-2H-XXXX-XXXX-XXXX';
      return { ok: false, code: 'INVALID_FORMAT', message: 'Invalid format. Expected ' + expectedFmt + '.' };
    }
    var keyPrefixPlatform = getLicKeyTargetPlatform(cleanKey);
    if (keyPrefixPlatform && keyPrefixPlatform !== EXT_DEVICE_PLATFORM) {
      return { ok: false, code: 'LICENSE_PLATFORM_MISMATCH', message: getLicenseKeyPlatformMismatchMessage(keyPrefixPlatform) };
    }
    var gpuTok = getStableGpuToken();
    var deviceId = await getOrCreateDeviceId();
    if (platformLockBlocked) {
      return { ok: false, code: 'PLATFORM_MISMATCH', message: platformBlockedReason || getPlatformBlockMessage() };
    }

    // Prefer extension background worker (bypasses strict page CSP on instagram.com)
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        var bgRes = await new Promise(function (resolve) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 15000);
          try {
            chrome.runtime.sendMessage(
              { type: 'IG_LICENSE_CHECK', key: cleanKey, deviceId: deviceId, gpuToken: gpuTok, allowActivate: !!allowActivate },
              function (resp) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (chrome.runtime.lastError || !resp) { resolve(null); return; }
                resolve(resp);
              }
            );
          } catch (e) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
          }
        });
        if (bgRes && typeof bgRes.ok === 'boolean') {
          if (bgRes.code === 'PLATFORM_MISMATCH') {
            platformLockBlocked = true;
            platformBlockedReason = bgRes.message || getPlatformBlockMessage();
          }
          return bgRes;
        }
      }
    } catch (e) {}

    return await verifyLicenseDirectRest(cleanKey, deviceId, !!allowActivate);
  }

  function saveLicenseCache(payload) {
    try {
      var json = JSON.stringify(payload);
      persistLocalPair(LICENSE_CACHE_KEY, json);
      writeCookie(LICENSE_COOKIE_KEY, json, 900);
    } catch (e) {}
  }

  function clearLicenseCache() {
    removeLocalKey(LICENSE_CACHE_KEY);
    clearCookie(LICENSE_COOKIE_KEY);
  }

  function applyCachedLicenseObj(cached) {
    if (!isRuntimePlatformMatched() || platformLockBlocked) return false;
    if (!cached || typeof cached !== 'object') return false;
    var key = normalizeLicKey(cached.key || '');
    var verifiedAt = Number(cached.verifiedAt) || 0;
    var now = Date.now();
    if (!verifiedAt || (now - verifiedAt) >= LICENSE_CFG.VERIFY_INTERVAL_MS) return false;
    var planDays = Number(cached.planDays) || 0;
    var planHours = Number(cached.planHours) || 0;
    var expiresAtMs = Number(cached.expiresAtMs) || 0;
    if (!LICENSE_KEY_RE.test(key) || (planDays <= 0 && planHours <= 0) || !expiresAtMs) return false;
    var cachedTp = String(cached.targetPlatform || getLicKeyTargetPlatform(key) || '').toLowerCase();
    if (cachedTp && cachedTp !== EXT_DEVICE_PLATFORM) return false;
    if (now >= expiresAtMs) return false;
    licenseState.valid = true;
    licenseState.checking = false;
    licenseState.key = key;
    licenseState.targetPlatform = cachedTp;
    licenseState.planDays = planDays;
    licenseState.planHours = planHours;
    licenseState.expiresAtMs = expiresAtMs;
    licenseState.remainingLabel = formatLicRemaining(expiresAtMs - now);
    licenseState.lastVerifiedAt = verifiedAt;
    licenseState.error = '';
    return true;
  }

  function loadLicenseCacheSync() {
    var sources = [];
    try { if (typeof GM_getValue === 'function') sources.push(GM_getValue(LICENSE_CACHE_KEY, '')); } catch (e) {}
    sources.push(readCookie(LICENSE_COOKIE_KEY));
    try { sources.push(localStorage.getItem(LICENSE_CACHE_KEY) || ''); } catch (e) {}
    for (var i = 0; i < sources.length; i++) {
      if (!sources[i]) continue;
      try {
        var parsed = JSON.parse(sources[i]);
        if (applyCachedLicenseObj(parsed)) return true;
      } catch (e) {}
    }
    return false;
  }

  function syncLicenseUI() {
    try {
      if (!panel) return;
      var gate = panel.querySelector('#igaf-license-gate');
      var body = panel.querySelector('#igaf-main-body');
      var msg = panel.querySelector('#igaf-lic-msg');
      var badge = panel.querySelector('#igaf-lic-badge');
      var btn = panel.querySelector('#igaf-lic-activate');
      var licInp = panel.querySelector('#igaf-lic-input');
      var isPlatBlocked = !isRuntimePlatformMatched() || platformLockBlocked;
      var blockMsg = platformBlockedReason || getPlatformBlockMessage();
      if (gate && body) {
        gate.style.display = (!isPlatBlocked && licenseState.valid) ? 'none' : 'block';
        body.style.display = (!isPlatBlocked && licenseState.valid) ? 'block' : 'none';
      }
      if (msg) {
        msg.textContent = isPlatBlocked
          ? blockMsg
          : (licenseState.checking ? 'Verifying license with server...' : (licenseState.error || ''));
        msg.style.color = isPlatBlocked ? '#f87171' : (licenseState.checking ? '#0369a1' : '#b91c1c');
      }
      if (licInp) {
        licInp.disabled = isPlatBlocked;
      }
      if (btn) {
        btn.disabled = isPlatBlocked || !!licenseState.checking;
        btn.textContent = isPlatBlocked ? 'Platform Blocked' : (licenseState.checking ? 'Verifying...' : 'Activate License');
        btn.style.opacity = isPlatBlocked ? '0.5' : '1';
      }
      var runBtn = panel.querySelector('#igaf-run');
      if (runBtn && isPlatBlocked) {
        runBtn.disabled = true;
      }
      if (badge && licenseState.valid && !isPlatBlocked) {
        var planTag = licenseState.planHours > 0 ? (licenseState.planHours + 'H Trial') : (licenseState.planDays + 'D');
        badge.textContent = 'Licensed · ' + planTag + ' · ' + (licenseState.remainingLabel || 'Active');
      }
      var devLbl = panel.querySelector('#igaf-dev-label');
      var devSetLbl = panel.querySelector('#wx-settings-dev-label');
      if (devLbl || devSetLbl) {
        getOrCreateDeviceId().then(function (did) {
          var famMap = { ff: 'Firefox', edg: 'Edge', opr: 'Opera', viv: 'Vivaldi', ya: 'Yandex', sam: 'Samsung', mis: 'Mises', kiwi: 'Kiwi', brv: 'Brave', chr: 'Chrome', saf: 'Safari', oth: 'Browser' };
          var osMap = { win: 'Windows', mac: 'macOS', lin: 'Linux', and: 'Android', ios: 'iOS', unk: 'Device' };
          var brvName = famMap[getStableBrowserFamily()] || 'Browser';
          var osName = osMap[String(getStableDeviceModelToken() || 'unk').split(':')[0]] || 'Device';
          var txt = brvName + ' (' + osName + ') · ' + did;
          if (devLbl) {
            devLbl.textContent = txt;
            devLbl.title = did;
          }
          if (devSetLbl) {
            devSetLbl.textContent = txt;
            devSetLbl.title = did;
          }
        }).catch(function () {});
      }
      notifyAndroidHostState();
    } catch (e) {}
  }

  async function ensureLicenseValid(forceServerCheck, manualKey, allowActivate) {
    if (!isRuntimePlatformMatched() || platformLockBlocked) {
      clearLicenseCache();
      licenseState.valid = false;
      licenseState.checking = false;
      licenseState.error = platformBlockedReason || getPlatformBlockMessage();
      if (runtimeState.running) stopAutomation(licenseState.error);
      syncLicenseUI();
      return false;
    }
    if (!forceServerCheck && manualKey === undefined) {
      if (licenseState.valid && licenseState.lastVerifiedAt > 0 && (Date.now() - licenseState.lastVerifiedAt) < LICENSE_CFG.VERIFY_INTERVAL_MS) {
        if (!(licenseState.expiresAtMs > 0 && Date.now() >= licenseState.expiresAtMs)) {
          licenseState.remainingLabel = formatLicRemaining(licenseState.expiresAtMs - Date.now());
          syncLicenseUI();
          return true;
        }
      }
      // Try shared browser storage cache (survives page refresh & subdomain switches without re-verifying)
      var cachedRaw = await readLocalPairAsync(LICENSE_CACHE_KEY);
      if (cachedRaw) {
        try {
          if (applyCachedLicenseObj(JSON.parse(cachedRaw))) {
            syncLicenseUI();
            return true;
          }
        } catch (e) {}
      }
    }

    var keyToCheck = manualKey !== undefined ? normalizeLicKey(manualKey) : await readLocalPairAsync(LICENSE_STORAGE_KEY);
    if (!keyToCheck) {
      clearLicenseCache();
      licenseState.valid = false;
      licenseState.checking = false;
      licenseState.error = 'Enter your license key to unlock WHITE X AUTOMATION.';
      if (runtimeState.running) stopAutomation('License required');
      syncLicenseUI();
      return false;
    }

    var hadValidUnexpiredLicense = licenseState.valid && licenseState.expiresAtMs > Date.now();
    licenseState.checking = true;
    syncLicenseUI();
    var res = await verifyLicenseWithServer(keyToCheck, !!allowActivate);
    licenseState.checking = false;

    if (res && res.ok) {
      var verifiedAt = Date.now();
      var resPlanHours = Number(res.planHours) || 0;
      var resTargetPlat = String(res.targetPlatform || getLicKeyTargetPlatform(res.key) || '').toLowerCase();
      persistLocalPair(LICENSE_STORAGE_KEY, res.key);
      saveLicenseCache({
        key: res.key,
        targetPlatform: resTargetPlat,
        planDays: res.planDays,
        planHours: resPlanHours,
        expiresAtMs: res.expiresAtMs,
        verifiedAt: verifiedAt
      });
      licenseState.valid = true;
      licenseState.key = res.key;
      licenseState.targetPlatform = resTargetPlat;
      licenseState.planDays = res.planDays;
      licenseState.planHours = resPlanHours;
      licenseState.expiresAtMs = res.expiresAtMs;
      licenseState.remainingLabel = formatLicRemaining(res.remainingMs);
      licenseState.lastVerifiedAt = verifiedAt;
      licenseState.error = '';
      syncLicenseUI();
      return true;
    }

    // Transient network hiccup during background heartbeat: keep recently verified unexpired session alive
    if (res && res.code === 'NETWORK' && hadValidUnexpiredLicense && !allowActivate) {
      licenseState.remainingLabel = formatLicRemaining(licenseState.expiresAtMs - Date.now());
      syncLicenseUI();
      return true;
    }

    clearLicenseCache();
    licenseState.valid = false;
    licenseState.key = keyToCheck;
    licenseState.error = (res && res.message) ? res.message : 'License verification failed.';
    if (runtimeState.running) stopAutomation('License expired or invalid');
    syncLicenseUI();
    return false;
  }

  function log(msg) {
    try {
      logBuf.push(String(msg));
      if (logBuf.length > 100) logBuf.shift();
      console.log('[WHITE X AUTOMATION] ' + msg);
    } catch (e) {}
  }

  function readLogoutArmTs() {
    var raw = readCookie(LOGOUT_ARM_COOKIE);
    var ts = raw ? parseInt(raw, 10) : 0;
    if (ts > 0 && (Date.now() - ts) < LOGOUT_ARM_TTL_MS) return ts;
    return 0;
  }

  function isLogoutStrictlyArmed() {
    if (!runtimeState.running) return false;
    if (isMainInstagramHost()) {
      var pNow = location.pathname || '/';
      if (/^\/accounts\/(emailsignup|signup|login|logout)/i.test(pNow)) return false;
      if (isActualSignupFormPage() || findVisibleCodeInput(document) || isSignupCaptchaConfirmModal()) return false;
    }
    var armTs = Math.max(runtimeState.logoutArmedAt || 0, readLogoutArmTs());
    return !!(
      runtimeState.phase === PHASES.LOGOUT_PHASE &&
      (runtimeState.logoutArmed === true || armTs > 0) &&
      (runtimeState.step10RedirectDone === true || readLogoutArmTs() > 0) &&
      armTs > 0 &&
      (Date.now() - armTs) < LOGOUT_ARM_TTL_MS
    );
  }

  function disarmLogout(reason) {
    clearCookie(LOGOUT_ARM_COOKIE);
    var hadStaleFlags = !!(
      runtimeState.logoutArmed ||
      runtimeState.phase === PHASES.LOGOUT_PHASE ||
      runtimeState.step3RedirectDone ||
      runtimeState.authCodeSubmitted ||
      runtimeState.step10RedirectDone
    );
    if (hadStaleFlags) {
      runtimeState.logoutArmed = false;
      runtimeState.logoutArmedAt = 0;
      runtimeState.step3RedirectDone = false;
      runtimeState.authCodeSubmitted = false;
      runtimeState.step10RedirectDone = false;
      if (runtimeState.phase === PHASES.LOGOUT_PHASE) {
        runtimeState.phase = runtimeState.running ? PHASES.SIGNUP_AND_2FA : PHASES.IDLE;
      }
      resetBgWorkflowFlags();
      saveState();
      if (reason) log('Logout disarmed: ' + reason);
    }
  }

  function readCookie(name) {
    try {
      var parts = document.cookie ? document.cookie.split('; ') : [];
      for (var i = 0; i < parts.length; i++) {
        var idx = parts[i].indexOf('=');
        if (idx === -1) continue;
        if (parts[i].slice(0, idx) === name) {
          return decodeURIComponent(parts[i].slice(idx + 1));
        }
      }
    } catch (e) {}
    return '';
  }

  function writeCookie(name, value, maxAgeSec) {
    try {
      var host = location.hostname || '';
      var domainPart = /instagram\.com$/i.test(host) ? '; domain=.instagram.com' : '';
      var securePart = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie =
        name + '=' + encodeURIComponent(value) +
        domainPart + '; path=/; max-age=' + maxAgeSec + '; SameSite=Lax' + securePart;
    } catch (e) {}
  }

  function clearCookie(name) {
    writeCookie(name, '', 0);
    try { document.cookie = name + '=; path=/; max-age=0; SameSite=Lax'; } catch (e) {}
  }

  function readCurrentPageCookies() {
    try {
      var raw = String(document.cookie || '');
      if (!raw.trim()) return { text: '', count: 0, full: false };
      var items = raw.split(';').map(function (part) { return part.trim(); }).filter(function (part) {
        if (!part) return false;
        return part.indexOf(COOKIE_KEY + '=') !== 0 && part.indexOf(LICENSE_COOKIE_KEY + '=') !== 0 && part.indexOf(LOGOUT_ARM_COOKIE + '=') !== 0;
      });
      return { text: items.join('; '), count: items.length, full: false };
    } catch (e) {
      return { text: '', count: 0, full: false };
    }
  }

  function formatCookieObjects(list) {
    var seen = {};
    var items = [];
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c || !c.name || c.name === COOKIE_KEY || c.name === LICENSE_COOKIE_KEY || c.name === LOGOUT_ARM_COOKIE) continue;
      if (seen[c.name]) continue;
      seen[c.name] = true;
      items.push(c.name + '=' + (c.value || ''));
    }
    return { text: items.join('; '), count: items.length, full: true };
  }

  async function readFullInstagramCookiesAsync() {
    // 1. Browser Extension background worker (reads ALL Instagram cookies including HttpOnly sessionid)
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        var extRes = await new Promise(function (resolve) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 1200);
          try {
            chrome.runtime.sendMessage({ type: 'IG_FETCH_ALL_COOKIES' }, function (resp) {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (chrome.runtime.lastError || !resp || !resp.ok || !resp.cookies) {
                resolve(null);
                return;
              }
              resolve({ text: String(resp.cookies), count: Number(resp.count) || 0, full: true });
            });
          } catch (e) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
          }
        });
        if (extRes && extRes.text) return extRes;
      }
    } catch (e) {}

    // 2. Userscript GM_cookie API (if supported by script manager, reads full cookies including HttpOnly)
    try {
      if (typeof GM_cookie === 'object' && GM_cookie && typeof GM_cookie.list === 'function') {
        var gmRes = await new Promise(function (resolve) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 1200);
          try {
            GM_cookie.list({ domain: 'instagram.com' }, function (cookies, err) {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (err || !Array.isArray(cookies) || !cookies.length) {
                resolve(null);
                return;
              }
              resolve(formatCookieObjects(cookies));
            });
          } catch (e) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(null); }
          }
        });
        if (gmRes && gmRes.text) return gmRes;
      }
    } catch (e) {}

    // 2.5 Native Android Browser App CookieManager (reads ALL HttpOnly Instagram cookies)
    try {
      if (isWxAndroidAppHost() && typeof window.WXAndroid.getInstagramCookies === 'function') {
        var nativeRawCookies = String(window.WXAndroid.getInstagramCookies() || '').trim();
        if (nativeRawCookies) {
          var nParts = nativeRawCookies.split(';').map(function (p) { return p.trim(); }).filter(function (p) {
            if (!p) return false;
            return p.indexOf(COOKIE_KEY + '=') !== 0 && p.indexOf(LICENSE_COOKIE_KEY + '=') !== 0 && p.indexOf(LOGOUT_ARM_COOKIE + '=') !== 0;
          });
          if (nParts.length) {
            return { text: nParts.join('; '), count: nParts.length, full: true };
          }
        }
      }
    } catch (e) {}

    // 3. Fallback: page-accessible document.cookie
    return readCurrentPageCookies();
  }

  async function copyTextToClipboard(val) {
    if (!val) return false;
    // 0) Native Android Browser App clipboard
    try {
      if (isWxAndroidAppHost() && typeof window.WXAndroid.copyToClipboard === 'function') {
        window.WXAndroid.copyToClipboard(String(val));
        return true;
      }
    } catch (e) {}
    // 1) Userscript GM_setClipboard (always allowed in background without user gesture)
    try {
      if (typeof GM_setClipboard === 'function') {
        GM_setClipboard(val, 'text');
        return true;
      }
    } catch (e) {}
    // 2) Extension background/offscreen clipboard writer (works in Chrome/Brave/Edge/Firefox WITHOUT page focus or user gesture!)
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        var bgCopied = await new Promise(function (resolve) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(false); } }, 1200);
          try {
            chrome.runtime.sendMessage({ type: 'IG_COPY_CLIPBOARD', text: val }, function (resp) {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (chrome.runtime.lastError || !resp || !resp.ok) { resolve(false); return; }
              resolve(true);
            });
          } catch (e) {
            if (!settled) { settled = true; clearTimeout(timer); resolve(false); }
          }
        });
        if (bgCopied) return true;
      }
    } catch (e) {}
    // 3) Modern Clipboard API in page context
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(val);
        return true;
      }
    } catch (e) {}
    // 4) Fallback execCommand('copy')
    try {
      var ta = document.createElement('textarea');
      ta.value = val;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
      (document.body || document.documentElement).appendChild(ta);
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, val.length); } catch (e2) {}
      var ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function showCookiesInPanel(text, count, metaLabel) {
    try {
      if (!panel) return;
      var wrap = panel.querySelector('#igaf-cookie-wrap');
      var meta = panel.querySelector('#igaf-cookie-meta');
      var out = panel.querySelector('#igaf-cookie-out');
      var copyBtn = panel.querySelector('#igaf-copy-cookies');
      if (!wrap || !meta || !out || !copyBtn) return;
      wrap.style.display = 'block';
      out.value = text || '';
      meta.textContent = metaLabel || ('Cookies (' + (count || 0) + ') — ' + (location.hostname || 'page'));
      copyBtn.disabled = !text;
      copyBtn.style.opacity = text ? '1' : '0.45';
      copyBtn.textContent = 'Copy Cookies';
      notifyAndroidHostState();
    } catch (e) {}
  }

  function saveLastCapturedCookies(payload) {
    try {
      var json = JSON.stringify(payload);
      persistLocalPair(LAST_COOKIES_KEY, json);
    } catch (e) {}
  }

  function clearLastCapturedCookies() {
    removeLocalKey(LAST_COOKIES_KEY);
  }

  function restoreSavedPreLogoutCookies() {
    if (!extSettings.saveCookies) {
      if (panel) {
        var cw = panel.querySelector('#igaf-cookie-wrap');
        if (cw) cw.style.display = 'none';
      }
      return;
    }
    readLocalPairAsync(LAST_COOKIES_KEY).then(function (raw) {
      if (!raw || !extSettings.saveCookies) return;
      try {
        var saved = JSON.parse(raw);
        if (!saved || !saved.text) return;
        if (saved.savedAt && Date.now() - saved.savedAt > 15 * 60 * 1000) return;
        var prefix = saved.full ? 'Full Cookies' : 'Cookies';
        var lbl = (saved.copied ? '✓ ' + prefix + ' auto-copied (' : prefix + ' saved (') + (saved.count || 0) + ') — ' + (saved.host || 'www.instagram.com');
        showCookiesInPanel(saved.text, saved.count || 0, lbl);
      } catch (e) {}
    });
  }

  async function autoCopyHomeCookiesBeforeLogout(reason) {
    if (!extSettings.saveCookies) {
      if (autoSession.twofaDone || runtimeState.step10RedirectDone || runtimeState.authCodeSubmitted) {
        recordCurrentAccountToVault('');
      }
      runtimeState.cookiesCopiedBeforeLogout = true;
      saveState();
      log('Pre-logout cookies skipped (' + reason + '): Cookies setting is OFF.');
      return { copied: false, count: 0, text: '', full: false };
    }
    var res = await readFullInstagramCookiesAsync();
    if (!res.text) {
      log('Pre-logout auto-copy (' + reason + '): no readable cookies found.');
      return { copied: false, count: 0, text: '', full: false };
    }
    var copied = await copyTextToClipboard(res.text);
    var host = location.hostname || 'www.instagram.com';
    var prefix = res.full ? 'Full Cookies' : 'Cookies';
    var lbl = (copied ? '✓ ' + prefix + ' auto-copied (' : prefix + ' saved (') + res.count + ') — ' + host;
    saveLastCapturedCookies({ text: res.text, count: res.count, full: !!res.full, host: host, copied: copied, savedAt: Date.now() });
    autoSession.lastCookies = res.text;
    if (autoSession.twofaDone || runtimeState.step10RedirectDone || runtimeState.authCodeSubmitted) {
      recordCurrentAccountToVault(res.text);
    }
    showCookiesInPanel(res.text, res.count, lbl);
    runtimeState.cookiesCopiedBeforeLogout = true;
    saveState();
    log('Pre-logout auto-copy (' + reason + '): ' + (copied ? 'copied ' : 'saved ') + res.count + (res.full ? ' full' : ' page') + ' cookies to clipboard.');
    return { copied: copied, count: res.count, text: res.text, full: !!res.full };
  }

  function saveState() {
    runtimeState.updatedAt = Math.max(Date.now(), (Number(runtimeState.updatedAt) || 0) + 1);
    var json = JSON.stringify(runtimeState);
    writeCookie(COOKIE_KEY, json, 3600);
    if (runtimeState.logoutArmed && runtimeState.phase === PHASES.LOGOUT_PHASE && runtimeState.running) {
      writeCookie(LOGOUT_ARM_COOKIE, String(runtimeState.logoutArmedAt || Date.now()), 180);
    } else {
      clearCookie(LOGOUT_ARM_COOKIE);
    }
    try { localStorage.setItem(STATE_KEY, json); } catch (e) {}
    try { if (typeof GM_setValue === 'function') GM_setValue(STATE_KEY, json); } catch (e) {}
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        var obj = {};
        obj[STATE_KEY] = json;
        chrome.storage.local.set(obj);
      }
    } catch (e) {}
    updatePanelUI();
  }

  function saveStateAsync() {
    runtimeState.updatedAt = Math.max(Date.now(), (Number(runtimeState.updatedAt) || 0) + 1);
    var json = JSON.stringify(runtimeState);
    writeCookie(COOKIE_KEY, json, 3600);
    if (runtimeState.logoutArmed && runtimeState.phase === PHASES.LOGOUT_PHASE && runtimeState.running) {
      writeCookie(LOGOUT_ARM_COOKIE, String(runtimeState.logoutArmedAt || Date.now()), 180);
    } else {
      clearCookie(LOGOUT_ARM_COOKIE);
    }
    try { localStorage.setItem(STATE_KEY, json); } catch (e) {}
    try { if (typeof GM_setValue === 'function') GM_setValue(STATE_KEY, json); } catch (e) {}
    updatePanelUI();
    return new Promise(function (resolve) {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(); } }, 350);
          var obj = {};
          obj[STATE_KEY] = json;
          chrome.storage.local.set(obj, function () {
            if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          });
          return;
        }
      } catch (e) {}
      resolve();
    });
  }

  function setBgWorkflowFlags(patch) {
    return new Promise(function (resolve) {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(); } }, 350);
          chrome.runtime.sendMessage({ type: 'IG_WORKFLOW_FLAG_SET', patch: patch || {} }, function () {
            if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          });
          return;
        }
      } catch (e) {}
      resolve();
    });
  }

  function getBgWorkflowFlags() {
    return new Promise(function (resolve) {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(null); } }, 350);
          chrome.runtime.sendMessage({ type: 'IG_WORKFLOW_FLAG_GET' }, function (resp) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (chrome.runtime.lastError || !resp || !resp.flags) { resolve(null); return; }
            resolve(resp.flags);
          });
          return;
        }
      } catch (e) {}
      resolve(null);
    });
  }

  function resetBgWorkflowFlags() {
    return new Promise(function (resolve) {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(); } }, 350);
          chrome.runtime.sendMessage({ type: 'IG_WORKFLOW_FLAG_RESET' }, function () {
            if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          });
          return;
        }
      } catch (e) {}
      resolve();
    });
  }

  function applyLogoutArmSignalsIfPresent(bgFlags) {
    var onAuthOrLogoutRoute = isMainInstagramHost() && /^\/accounts\/(emailsignup|signup|login|logout)/i.test(location.pathname || '/');
    var onSignupOrCaptchaNow = isMainInstagramHost() && (isActualSignupFormPage() || Boolean(findVisibleCodeInput(document)) || isSignupCaptchaConfirmModal());
    if (manualStopAt > 0 || onAuthOrLogoutRoute || onSignupOrCaptchaNow || (autoSession && autoSession.pendingNextAfterLogout)) {
      clearCookie(LOGOUT_ARM_COOKIE);
      initialUrlLogoutFlag = false;
      return;
    }
    var urlHasLogout = initialUrlLogoutFlag;
    try {
      if (
        String(location.hash || '').indexOf('igaf_logout=1') !== -1 ||
        String(location.search || '').indexOf('igaf_logout=1') !== -1
      ) {
        urlHasLogout = true;
        initialUrlLogoutFlag = true;
        if (window.history && window.history.replaceState) {
          var cleanSearch = String(location.search || '')
            .replace(/([?&])igaf_logout=1(&|$)/, function (_m, p1, p2) { return p2 ? p1 : ''; })
            .replace(/\?$/, '');
          window.history.replaceState(null, '', location.pathname + cleanSearch);
        }
      }
    } catch (e) {}
    if (bgFlags && typeof bgFlags === 'object') {
      var freshBg = !bgFlags.updatedAt || (Date.now() - bgFlags.updatedAt) < 15 * 60 * 1000;
      var bgAfterSignupStart = !runtimeState.signupStartedAt || !bgFlags.updatedAt || bgFlags.updatedAt >= (runtimeState.signupStartedAt - 1000);
      var bgNotOlderThanState = !runtimeState.updatedAt || !bgFlags.updatedAt || bgFlags.updatedAt >= (runtimeState.updatedAt - 1500);
      if (freshBg && bgAfterSignupStart && bgNotOlderThanState) {
        if (bgFlags.step3Done) runtimeState.step3RedirectDone = true;
        if (bgFlags.authCodeSubmitted) runtimeState.authCodeSubmitted = true;
        if (bgFlags.step10Done) runtimeState.step10RedirectDone = true;
        if (
          bgFlags.logoutArmed &&
          bgFlags.step10Done &&
          bgFlags.logoutArmedAt &&
          (Date.now() - bgFlags.logoutArmedAt) < LOGOUT_ARM_TTL_MS &&
          (!runtimeState.signupStartedAt || bgFlags.logoutArmedAt >= (runtimeState.signupStartedAt - 1000))
        ) {
          runtimeState.running = true;
          runtimeState.phase = PHASES.LOGOUT_PHASE;
          runtimeState.logoutArmed = true;
          runtimeState.logoutArmedAt = Math.max(runtimeState.logoutArmedAt || 0, bgFlags.logoutArmedAt);
          runtimeState.step10RedirectDone = true;
          runtimeState.step3RedirectDone = true;
        }
      }
    }
    var cookieArmTs = readLogoutArmTs();
    if (cookieArmTs > 0 && runtimeState.signupStartedAt && cookieArmTs < runtimeState.signupStartedAt) {
      clearCookie(LOGOUT_ARM_COOKIE);
      cookieArmTs = 0;
    }
    var stateExplicitlyArmed = !!(
      runtimeState.running &&
      runtimeState.phase === PHASES.LOGOUT_PHASE &&
      (runtimeState.logoutArmed || runtimeState.step10RedirectDone)
    );
    if (urlHasLogout || cookieArmTs > 0 || stateExplicitlyArmed) {
      var ts = cookieArmTs || runtimeState.logoutArmedAt || Date.now();
      runtimeState.running = true;
      runtimeState.phase = PHASES.LOGOUT_PHASE;
      runtimeState.logoutArmed = true;
      runtimeState.logoutArmedAt = Math.max(runtimeState.logoutArmedAt || 0, ts);
      runtimeState.step10RedirectDone = true;
      runtimeState.step3RedirectDone = true;
      if (urlHasLogout) {
        writeCookie(LOGOUT_ARM_COOKIE, String(runtimeState.logoutArmedAt), 180);
      }
    }
  }

  function loadStateSync() {
    var sources = [];
    try { if (typeof GM_getValue === 'function') sources.push(GM_getValue(STATE_KEY, '')); } catch (e) {}
    sources.push(readCookie(COOKIE_KEY));
    try { sources.push(localStorage.getItem(STATE_KEY) || ''); } catch (e) {}
    var best = null;
    for (var i = 0; i < sources.length; i++) {
      if (!sources[i]) continue;
      try {
        var parsed = JSON.parse(sources[i]);
        if (parsed && typeof parsed === 'object' && parsed.updatedAt && (Date.now() - parsed.updatedAt) < 45 * 60 * 1000) {
          if (!best || parsed.updatedAt > (best.updatedAt || 0)) {
            best = parsed;
          }
        }
      } catch (e) {}
    }
    if (best) {
      runtimeState = Object.assign({}, runtimeState, best);
      // Sync newest cross-subdomain state (e.g. IDLE stop written on accountscenter) over stale www.instagram.com localStorage
      try { localStorage.setItem(STATE_KEY, JSON.stringify(runtimeState)); } catch (e) {}
    }
    applyLogoutArmSignalsIfPresent(null);
  }

  function hydrateModeListBuffersFromStorageMap(res) {
    var hasManualKey = res && typeof res[LIST_KEY_MANUAL] === 'string';
    var hasAutoKey = res && typeof res[LIST_KEY_AUTO] === 'string';
    var lsManual = '';
    var lsAuto = '';
    var lsLegacy = '';
    try { lsManual = localStorage.getItem(LIST_KEY_MANUAL) || ''; } catch (e) {}
    try { lsAuto = localStorage.getItem(LIST_KEY_AUTO) || ''; } catch (e) {}
    try { lsLegacy = localStorage.getItem(LIST_KEY) || ''; } catch (e) {}
    manualListText = hasManualKey ? String(res[LIST_KEY_MANUAL] || '') : lsManual;
    autoListText = hasAutoKey ? String(res[LIST_KEY_AUTO] || '') : lsAuto;
    if (!hasManualKey && !hasAutoKey && !manualListText && !autoListText) {
      var legacyVal = (res && typeof res[LIST_KEY] === 'string' ? res[LIST_KEY] : lsLegacy) || '';
      if (legacyVal) {
        if (wxParseMailQueue(legacyVal).length > 0) autoListText = legacyVal;
        else manualListText = legacyVal;
      }
    }
    try {
      if (manualListText) localStorage.setItem(LIST_KEY_MANUAL, manualListText);
      else localStorage.removeItem(LIST_KEY_MANUAL);
      if (autoListText) localStorage.setItem(LIST_KEY_AUTO, autoListText);
      else localStorage.removeItem(LIST_KEY_AUTO);
    } catch (e) {}
    var activeVal = getBufferedListText(extSettings.workflowMode);
    hydratedListText = activeVal;
    if (textarea && textarea.value !== activeVal) {
      textarea.value = activeVal;
    }
  }

  function tryContinueAutoNextAfterLogout() {
    if (!storageHydrated || !licenseState.valid || startingAutoNextLock) return false;
    if (!autoSession.active || !autoSession.pendingNextAfterLogout || runtimeState.running) return false;
    if (!isMainInstagramHost()) return false;
    var pNow = location.pathname || '/';
    if (/^\/accounts\/logout/i.test(pNow)) return false;
    if (/^\/accounts\/(onetap|onboarding)|^\/nux/i.test(pNow)) return false;
    if (isHumanChallengePage() || looksLikeLoggedInHome()) return false;
    if (pNow.indexOf('/accounts/emailsignup') === -1) {
      if (Date.now() - lastPostLogoutRedirectAt > 2200) {
        lastPostLogoutRedirectAt = Date.now();
        window.location.href = wxBuildInstagramUrlPreservingLang('https://www.instagram.com/accounts/emailsignup/');
      }
      return true;
    }
    if (!Array.isArray(autoSession.queue) || autoSession.queue.length === 0) {
      autoSession.active = false;
      autoSession.pendingNextAfterLogout = false;
      persistAutoSession();
      syncSettingsUI();
      updatePanelUI('Auto Queue finished');
      return false;
    }
    startingAutoNextLock = true;
    autoSession.pendingNextAfterLogout = false;
    persistAutoSession();
    Promise.resolve(startAutoMailItemAt(autoSession.index || 0, true))
      .catch(function () {})
      .finally(function () { startingAutoNextLock = false; });
    return true;
  }

  function hydrateChromeStorage(cb) {
    function finishHydration(bgFlags) {
      applyLogoutArmSignalsIfPresent(bgFlags);
      storageHydrated = true;
      updatePanelUI();
      syncSettingsUI();
      syncVaultUI();
      if (cb) cb();
      if (tryContinueAutoNextAfterLogout()) return;
      if (autoSession.active && !runtimeState.running && isMainInstagramHost() && location.pathname.indexOf('/accounts/emailsignup') !== -1 && !autoSession.currentAcct && autoSession.index < (autoSession.queue || []).length) {
        setTimeout(function () {
          if (autoSession.active && !runtimeState.running && licenseState.valid && !startingAutoNextLock) {
            startAutoMailItemAt(autoSession.index, true);
          }
        }, 700);
      }
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([STATE_KEY, LIST_KEY, LIST_KEY_MANUAL, LIST_KEY_AUTO, LICENSE_CACHE_KEY, WX_EXT_SETTINGS_KEY, WX_EXT_SAVED_KEY, WX_EXT_FAILED_KEY, WX_EXT_SAVED_BACKUP_KEY, WX_EXT_FAILED_BACKUP_KEY, WX_EXT_PASS_POOL_KEY, WX_EXT_AUTO_STATE_KEY, WX_EXT_PANEL_SIZE_KEY], function (res) {
          if (res) hydrateAdvancedStateFromMap(res);
          if (res && res[LICENSE_CACHE_KEY] && !licenseState.valid) {
            try {
              if (applyCachedLicenseObj(JSON.parse(res[LICENSE_CACHE_KEY]))) {
                syncLicenseUI();
              }
            } catch (e) {}
          }
          if (res && res[STATE_KEY] && manualStopAt === 0) {
            try {
              var parsed = JSON.parse(res[STATE_KEY]);
              if (parsed && parsed.updatedAt >= (runtimeState.updatedAt || 0)) {
                runtimeState = Object.assign({}, runtimeState, parsed);
                try { localStorage.setItem(STATE_KEY, JSON.stringify(runtimeState)); } catch (e) {}
              }
            } catch (e) {}
          }
          hydrateModeListBuffersFromStorageMap(res);
          getBgWorkflowFlags().then(finishHydration);
        });
        return;
      }
    } catch (e) {}
    hydrateModeListBuffersFromStorageMap(null);
    getBgWorkflowFlags().then(finishHydration);
  }

  function setStatusLabel(label) {
    if (runtimeState.statusLabel !== label) {
      runtimeState.statusLabel = label;
      updatePanelUI(label);
    }
  }

  function setPhase(phase, runningFlag, label) {
    runtimeState.phase = phase;
    if (typeof runningFlag === 'boolean') runtimeState.running = runningFlag;
    if (label) runtimeState.statusLabel = label;
    saveState();
    log('Phase -> ' + phase + ' (running=' + runtimeState.running + ') ' + (label || ''));
  }

  function isActiveRun(token) {
    return runtimeState.running && (token === undefined || token === runToken);
  }

  function stopAutomation(reason) {
    runToken++;
    stopSignal++;
    manualStopAt = Date.now();
    fillingSignupNow = false;
    startingAutoNextLock = false;
    if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
    if (autoSession.active) {
      autoSession.active = false;
      autoSession.pendingNextAfterLogout = false;
      persistAutoSession();
      syncSettingsUI();
    }
    initialUrlLogoutFlag = false;
    clearCookie(LOGOUT_ARM_COOKIE);
    resetBgWorkflowFlags();
    runtimeState.running = false;
    runtimeState.phase = PHASES.STOPPED;
    runtimeState.logoutArmed = false;
    runtimeState.logoutArmedAt = 0;
    runtimeState.step10RedirectDone = false;
    runtimeState.statusLabel = reason || 'Stopped by user';
    saveState();
    log(reason || 'Automation stopped by user.');
  }

  function flushClearedStateToStorageAsync(stoppedStateJson, nextListText, targetMode) {
    var modeToFlush = targetMode === 'auto' || targetMode === 'manual' ? targetMode : (extSettings.workflowMode === 'auto' ? 'auto' : 'manual');
    var listKeyToFlush = getActiveListKey(modeToFlush);
    var cleanList = String(nextListText || '');
    if (modeToFlush === 'auto') autoListText = cleanList;
    else manualListText = cleanList;
    var autoJson = '';
    try {
      autoJson = JSON.stringify({
        active: !!autoSession.active,
        queue: autoSession.queue || [],
        index: autoSession.index || 0,
        currentMail: autoSession.currentMail || null,
        currentAcct: autoSession.currentAcct || null,
        baselineSigs: autoSession.baselineSigs || {},
        usedCodes: autoSession.usedCodes || {},
        twofaKey: autoSession.twofaKey || '',
        lastCookies: autoSession.lastCookies || '',
        twofaDone: !!autoSession.twofaDone,
        savedCurrent: !!autoSession.savedCurrent,
        pendingNextAfterLogout: !!autoSession.pendingNextAfterLogout,
        pendingHumanPrompt: autoSession.pendingHumanPrompt || null,
        activeAccountSig: autoSession.activeAccountSig || ''
      });
    } catch (e) {}
    // Write explicit IDLE state to .instagram.com cookie + localStorage + GM + chrome.storage.local so www.instagram.com NEVER resurrects stale running=true or old account!
    writeCookie(COOKIE_KEY, stoppedStateJson, 3600);
    clearCookie(LOGOUT_ARM_COOKIE);
    try { localStorage.setItem(STATE_KEY, stoppedStateJson); } catch (e) {}
    try {
      if (cleanList) localStorage.setItem(listKeyToFlush, cleanList);
      else localStorage.removeItem(listKeyToFlush);
    } catch (e) {}
    try {
      if (autoJson) localStorage.setItem(WX_EXT_AUTO_STATE_KEY, autoJson);
    } catch (e) {}
    try {
      if (typeof GM_setValue === 'function') {
        GM_setValue(STATE_KEY, stoppedStateJson);
        GM_setValue(listKeyToFlush, cleanList);
        if (autoJson) GM_setValue(WX_EXT_AUTO_STATE_KEY, autoJson);
      }
    } catch (e) {}
    if ((extSettings.workflowMode || 'manual') === modeToFlush) {
      hydratedListText = cleanList;
    }
    var bgResetP = resetBgWorkflowFlags();
    var storageP = new Promise(function (resolve) {
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          var settled = false;
          var timer = setTimeout(function () { if (!settled) { settled = true; resolve(); } }, 400);
          var payload = {};
          payload[STATE_KEY] = stoppedStateJson;
          payload[listKeyToFlush] = cleanList;
          if (autoJson) payload[WX_EXT_AUTO_STATE_KEY] = autoJson;
          chrome.storage.local.set(payload, function () {
            if (!settled) { settled = true; clearTimeout(timer); resolve(); }
          });
          return;
        }
      } catch (e) {}
      resolve();
    });
    return Promise.all([bgResetP, storageP]).then(function () {});
  }

  function clearAndResetAll(customStatus) {
    runToken++;
    stopSignal++;
    manualStopAt = Date.now();
    fillingSignupNow = false;
    startingAutoNextLock = false;
    if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
    var finalLabel = customStatus || 'Idle — Enter account info & click Run';
    runtimeState = {
      running: false,
      phase: PHASES.IDLE,
      logoutArmed: false,
      logoutArmedAt: 0,
      step2Submitted: false,
      step3RedirectDone: false,
      authCodeSubmitted: false,
      step10RedirectDone: false,
      logoutWaitStartedAt: 0,
      cookiesCopiedBeforeLogout: false,
      statusLabel: finalLabel,
      updatedAt: Math.max(Date.now(), (Number(runtimeState.updatedAt) || 0) + 1),
      signupStartedAt: 0,
      lastSignupCode: '',
      lastSignupClickAt: 0,
      lastStep3RedirectAt: 0,
      lastStep10RedirectAt: 0,
      lastEmail2faCode: '',
      lastEmailAttempts: 0,
      lastEmailClickAt: 0,
      lastAuthCode: '',
      lastAuthAttempts: 0,
      lastAuthClickAt: 0,
      lastMethodAttempts: 0,
      lastMethodClickAt: 0,
      lastStartAttempts: 0,
      lastStartClickAt: 0,
      lastMenuAttempts: 0,
      lastMenuClickAt: 0,
      lastLogoutClickAt: 0,
      lastHumanMenuAttempts: 0,
      lastHumanMenuClickAt: 0,
      lastHumanOptionAttempts: 0,
      lastHumanOptionClickAt: 0,
      signupSubmitted: false,
      lastSignupFillAt: 0,
      lastSignupRedirectAt: 0,
      activeAccountSig: ''
    };
    autoSession.active = false;
    autoSession.queue = [];
    autoSession.index = 0;
    autoSession.currentMail = null;
    autoSession.currentAcct = null;
    autoSession.twofaKey = '';
    autoSession.lastCookies = '';
    autoSession.twofaDone = false;
    autoSession.savedCurrent = false;
    autoSession.pendingNextAfterLogout = false;
    autoSession.pendingHumanPrompt = null;
    autoSession.activeAccountSig = '';
    initialUrlLogoutFlag = false;
    clearLastCapturedCookies();
    if (textarea) textarea.value = '';
    if (dobInput) dobInput.value = CONFIG.DEFAULT_DOB;
    var summary = document.getElementById('igaf-summary');
    if (summary) summary.textContent = '';
    var cookieOut = document.getElementById('igaf-cookie-out');
    if (cookieOut) cookieOut.value = '';
    var cookieWrap = document.getElementById('igaf-cookie-wrap');
    if (cookieWrap) cookieWrap.style.display = 'none';
    renderHumanPromptUI();
    updatePanelUI(finalLabel);
    log('Cleared and reset completely to IDLE.');
    return flushClearedStateToStorageAsync(JSON.stringify(runtimeState), '', extSettings.workflowMode);
  }

  function completeWorkflowAndReset(customStatus, skipAutoNext, alreadyConsumed) {
    runToken++;
    stopSignal++;
    manualStopAt = Date.now();
    fillingSignupNow = false;
    startingAutoNextLock = false;
    if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
    var finalLabel = customStatus || 'Done — Account completed, cleared & stopped.';
    runtimeState = {
      running: false,
      phase: PHASES.IDLE,
      logoutArmed: false,
      logoutArmedAt: 0,
      step2Submitted: false,
      step3RedirectDone: false,
      authCodeSubmitted: false,
      step10RedirectDone: false,
      logoutWaitStartedAt: 0,
      cookiesCopiedBeforeLogout: false,
      statusLabel: finalLabel,
      updatedAt: Math.max(Date.now(), (Number(runtimeState.updatedAt) || 0) + 1),
      signupStartedAt: 0,
      lastSignupCode: '',
      lastSignupClickAt: 0,
      lastStep3RedirectAt: 0,
      lastStep10RedirectAt: 0,
      lastEmail2faCode: '',
      lastEmailAttempts: 0,
      lastEmailClickAt: 0,
      lastAuthCode: '',
      lastAuthAttempts: 0,
      lastAuthClickAt: 0,
      lastMethodAttempts: 0,
      lastMethodClickAt: 0,
      lastStartAttempts: 0,
      lastStartClickAt: 0,
      lastMenuAttempts: 0,
      lastMenuClickAt: 0,
      lastLogoutClickAt: 0,
      lastHumanMenuAttempts: 0,
      lastHumanMenuClickAt: 0,
      lastHumanOptionAttempts: 0,
      lastHumanOptionClickAt: 0,
      signupSubmitted: false,
      lastSignupFillAt: 0,
      lastSignupRedirectAt: 0,
      activeAccountSig: ''
    };
    autoSession.activeAccountSig = '';
    autoSession.pendingHumanPrompt = null;
    initialUrlLogoutFlag = false;
    var nextListText = '';
    var wasAutoMode = !!autoSession.active;
    if (wasAutoMode) {
      if (!skipAutoNext) {
        scheduleAutoNextQueueItem('completed', true, !!alreadyConsumed);
      } else {
        if (!alreadyConsumed) consumeCurrentAutoMailFromQueue();
        autoSession.active = false;
        autoSession.pendingNextAfterLogout = false;
        autoSession.currentMail = null;
        autoSession.currentAcct = null;
      }
      nextListText = Array.isArray(autoSession.queue)
        ? autoSession.queue
            .map(function (it) { return it && it.raw_line ? String(it.raw_line) : ''; })
            .filter(Boolean)
            .join('\n')
        : '';
      if (textarea && extSettings.workflowMode === 'auto') textarea.value = nextListText;
      if (!autoSession.pendingNextAfterLogout) {
        var remainingLen = Array.isArray(autoSession.queue) ? autoSession.queue.length : 0;
        var stopMsg = remainingLen > 0
          ? (customStatus || ('Account complete — Auto Next OFF (' + remainingLen + ' mail(s) left). Tap Start for next.'))
          : finalLabel;
        runtimeState.statusLabel = stopMsg;
        updatePanelUI(stopMsg);
      }
    } else {
      autoSession.active = false;
      autoSession.pendingNextAfterLogout = false;
      autoSession.currentMail = null;
      autoSession.currentAcct = null;
      nextListText = '';
      if (textarea && extSettings.workflowMode !== 'auto') textarea.value = '';
      var summaryDone = document.getElementById('igaf-summary');
      if (summaryDone) summaryDone.textContent = '';
      updatePanelUI(finalLabel);
    }
    log('Workflow completed — cleared account details & reset to IDLE.');
    return flushClearedStateToStorageAsync(JSON.stringify(runtimeState), nextListText, wasAutoMode ? 'auto' : 'manual');
  }

  async function triggerDirectLogout(reason, copyFirst) {
    if (copyFirst && licenseState.valid) {
      try {
        await autoCopyHomeCookiesBeforeLogout('Direct Logout');
        await sleep(300);
      } catch (e) {}
    }
    if (autoSession.active) {
      autoSession.pendingNextAfterLogout = false;
      autoSession.active = false;
      persistAutoSession();
    }
    await clearAndResetAll(reason || 'Logging out via Instagram link...');
    window.location.href = DIRECT_LOGOUT_URL;
  }

  // =========================================================================
  // CORE DOM, DIGIT & FIREFOX VIOLENTMONKEY SANDBOX-SAFE CLICK HELPERS
  // =========================================================================
  var DIGIT_MAP_ALL = {'०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9','০':'0','১':'1','২':'2','৩':'3','৪':'4','৫':'5','৬':'6','৭':'7','৮':'8','৯':'9','٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9','੦':'0','੧':'1','੨':'2','੩':'3','੪':'4','੫':'5','੬':'6','੭':'7','੮':'8','੯':'9','૦':'0','૧':'1','૨':'2','૩':'3','૪':'4','૫':'5','૬':'6','૭':'7','૮':'8','૯':'9','๐':'0','๑':'1','๒':'2','๓':'3','๔':'4','๕':'5','๖':'6','๗':'7','๘':'8','๙':'9','០':'0','១':'1','២':'2','៣':'3','៤':'4','៥':'5','៦':'6','៧':'7','៨':'8','៩':'9','၀':'0','၁':'1','၂':'2','၃':'3','၄':'4','၅':'5','၆':'6','၇':'7','၈':'8','၉':'9','໐':'0','໑':'1','໒':'2','໓':'3','໔':'4','໕':'5','໖':'6','໗':'7','໘':'8','໙':'9','௦':'0','௧':'1','௨':'2','௩':'3','௪':'4','௫':'5','௬':'6','௭':'7','௮':'8','௯':'9','౦':'0','౧':'1','౨':'2','౩':'3','౪':'4','౫':'5','౬':'6','౭':'7','౮':'8','౯':'9','೦':'0','೧':'1','೨':'2','೩':'3','೪':'4','೫':'5','೬':'6','೭':'7','೮':'8','೯':'9','൦':'0','൧':'1','൨':'2','൩':'3','൪':'4','൫':'5','൬':'6','൭':'7','൮':'8','൯':'9','୦':'0','୧':'1','୨':'2','୩':'3','୪':'4','୫':'5','୬':'6','୭':'7','୮':'8','୯':'9','０':'0','１':'1','２':'2','３':'3','４':'4','５':'5','６':'6','７':'7','８':'8','９':'9'};

  function normDigits(s) {
    return String(s || '').split('').map(function (ch) { return DIGIT_MAP_ALL[ch] !== undefined ? DIGIT_MAP_ALL[ch] : ch; }).join('');
  }

  function isPageRtl() {
    try {
      if ((document.documentElement.getAttribute('dir') || '').toLowerCase() === 'rtl') return true;
      if (document.body && (document.body.getAttribute('dir') || '').toLowerCase() === 'rtl') return true;
      var cs = window.getComputedStyle ? window.getComputedStyle(document.documentElement) : null;
      if (cs && cs.direction === 'rtl') return true;
    } catch (e) {}
    return false;
  }

  function onlyDigits(s) {
    return normDigits(s).replace(/\D/g, '');
  }

  function isActuallyVisible(el) {
    if (!el || (el.closest && el.closest('#ig-autofill-panel, #igaf-fab'))) return false;
    var node = el;
    while (node && node !== document.documentElement) {
      try {
        var cs = window.getComputedStyle ? window.getComputedStyle(node) : null;
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0)) return false;
      } catch (e) {}
      if (node.style && node.style.display === 'none') return false;
      node = node.parentElement;
    }
    try {
      var r = el.getBoundingClientRect();
      if (r && r.width < 1 && r.height < 1) return false;
    } catch (e) {}
    return true;
  }

  function visibleFast(el) {
    try {
      if (!el || (el.closest && el.closest('#ig-autofill-panel, #igaf-fab'))) return false;
      var r = el.getBoundingClientRect();
      if (!r || r.width < 1 || r.height < 1) return false;
      var cs = window.getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.05;
    } catch (e) { return false; }
  }

  function hasVisiblePasswordInput(root) {
    var scope = root || document;
    var pws = Array.prototype.slice.call(scope.querySelectorAll('input[type="password"]'));
    return pws.some(visibleFast);
  }

  function parseRgb(bg) {
    if (!bg) return null;
    var m = String(bg).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    var a = m[4] !== undefined ? parseFloat(m[4]) : 1;
    if (a < 0.08) return null;
    return { r: parseInt(m[1], 10), g: parseInt(m[2], 10), b: parseInt(m[3], 10), a: a };
  }

  function getEffectiveButtonBg(el) {
    var nodes = [el];
    try {
      if (el && el.querySelectorAll) {
        var kids = el.querySelectorAll('div, span');
        for (var i = 0; i < Math.min(kids.length, 10); i++) {
          nodes.push(kids[i]);
        }
      }
      if (el && el.parentElement && el.parentElement !== document.body && el.getBoundingClientRect && el.parentElement.getBoundingClientRect) {
        var er = el.getBoundingClientRect();
        var pr = el.parentElement.getBoundingClientRect();
        if (pr.height <= er.height + 18 && pr.width <= er.width + 28) {
          nodes.push(el.parentElement);
        }
      }
    } catch (e) {}
    var fallbackRgb = null;
    for (var j = 0; j < nodes.length; j++) {
      try {
        var cs = window.getComputedStyle(nodes[j]);
        if (!cs) continue;
        var rgb = parseRgb(cs.backgroundColor) || (cs.backgroundImage && cs.backgroundImage !== 'none' ? parseRgb(cs.backgroundImage) : null);
        if (!rgb) continue;
        // Skip neutral translucent white/gray/black hover overlays inside Meta Unified buttons
        var isNeutral = Math.abs(rgb.r - rgb.g) < 18 && Math.abs(rgb.g - rgb.b) < 18;
        if (isNeutral && rgb.a < 0.65) continue;
        // Prefer an opaque blue/primary background immediately
        if (rgb.a >= 0.55 && rgb.b >= 145 && rgb.b > rgb.r + 22 && rgb.g <= 225) return rgb;
        if (!fallbackRgb) fallbackRgb = rgb;
      } catch (e) {}
    }
    return fallbackRgb;
  }

  function isPrimaryBlueButton(el) {
    var rgb = getEffectiveButtonBg(el);
    if (!rgb) return false;
    return rgb.a >= 0.55 && rgb.b >= 145 && rgb.b > rgb.r + 22 && rgb.g <= 225;
  }

  function isButtonEnabled(el) {
    if (!el || !visibleFast(el)) return false;
    if (el.disabled) return false;
    var isPrimOrSub = el.type === 'submit' || isPrimaryBlueButton(el);
    if (el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-busy') === 'true') return false;
    if (!isPrimOrSub && el.getAttribute('tabindex') === '-1') return false;
    if (el.querySelector && el.querySelector('[role="progressbar"]')) return false;
    if (el.closest && el.closest('[aria-disabled="true"], [disabled]')) return false;
    var btnAncestor = el.closest ? el.closest('button, [role="button"]') : null;
    if (btnAncestor && (btnAncestor.disabled || btnAncestor.getAttribute('aria-disabled') === 'true' || btnAncestor.getAttribute('aria-busy') === 'true' || (!isPrimOrSub && btnAncestor.getAttribute('tabindex') === '-1'))) return false;
    try {
      var cs = window.getComputedStyle(el);
      if (cs.pointerEvents === 'none' || cs.cursor === 'not-allowed') return false;
      var op = parseFloat(cs.opacity);
      if (!isNaN(op) && op < 0.6) return false;
      if (btnAncestor) {
        var acs = window.getComputedStyle(btnAncestor);
        if (acs.pointerEvents === 'none' || acs.cursor === 'not-allowed' || parseFloat(acs.opacity) < 0.6) return false;
      }
      // Meta disabled primary buttons are washed-out light blue (e.g. rgb(138, 189, 245)) or low-alpha blue
      var rgb = getEffectiveButtonBg(el);
      if (rgb && rgb.b > rgb.r + 18 && rgb.b >= 140) {
        if (rgb.a < 0.6) return false;
        if (rgb.b > 195 && rgb.r > 105 && rgb.g > 165) return false;
      }
    } catch (e) {}
    return true;
  }

  // IMPORTANT: Never pass "view: window" to MouseEvent/PointerEvent!
  // In Firefox Violentmonkey/Tampermonkey sandboxes, window is an Xray Proxy
  // and passing view: window throws TypeError and drops every click!
  // Also NEVER dispatch a synthetic "click" here — realClick fires ONE single click via el.click()
  // so Instagram never receives a double-submit on one-time verification codes!
  function dispatchSafeEvents(target, x, y) {
    var base = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: 1 };
    function fire(type, Ctor, extra) {
      try { target.dispatchEvent(new Ctor(type, Object.assign({}, base, extra || {}))); } catch (e) {}
    }
    if (typeof PointerEvent !== 'undefined') {
      var pe = { pointerId: 1, pointerType: 'mouse', isPrimary: true, width: 1, height: 1, pressure: 0.5 };
      fire('pointerover', PointerEvent, pe);
      fire('pointerenter', PointerEvent, pe);
      fire('pointerdown', PointerEvent, pe);
    }
    fire('mousedown', MouseEvent);
    try { if (target.focus) target.focus(); } catch (e) {}
    if (typeof PointerEvent !== 'undefined') {
      fire('pointerup', PointerEvent, { pointerId: 1, pointerType: 'mouse', isPrimary: true, pressure: 0 });
    }
    fire('mouseup', MouseEvent, { buttons: 0 });
  }

  function realClick(el) {
    if (!el) return false;
    try { el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' }); } catch (e) {
      try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e2) {}
    }
    try {
      var r = el.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      var hit = null;
      try { hit = document.elementFromPoint(x, y); } catch (e) {}
      // If our floating panel covers the center of the button, click the left quarter instead
      if (hit && hit.closest && hit.closest('#ig-autofill-panel, #igaf-fab')) {
        x = r.left + Math.min(28, r.width * 0.25);
        try { hit = document.elementFromPoint(x, y); } catch (e) {}
      }
      var t = (hit && !(hit.closest && hit.closest('#ig-autofill-panel, #igaf-fab')) && (el.contains(hit) || hit.contains(el))) ? hit : el;
      dispatchSafeEvents(t, x, y);
      if (typeof el.click === 'function') {
        el.click();
      } else {
        try {
          t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, buttons: 0 }));
        } catch (e2) {}
      }
      return true;
    } catch (e) {
      try { el.click(); return true; } catch (e2) { return false; }
    }
  }

  async function safeClickButton(el, token, expectedStopSignal) {
    if (!el) return false;
    if (token !== undefined && !isActiveRun(token)) return false;
    if (expectedStopSignal !== undefined && stopSignal !== expectedStopSignal) return false;
    try { el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'nearest' }); } catch (e) {
      try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e2) {}
    }
    await sleep(90);
    if (token !== undefined && !isActiveRun(token)) return false;
    if (expectedStopSignal !== undefined && stopSignal !== expectedStopSignal) return false;
    realClick(el);
    return true;
  }

  function pressEnterOn(el) {
    if (!el) return;
    try {
      el.focus();
      ['keydown', 'keypress', 'keyup'].forEach(function (type) {
        el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      });
    } catch (e) {}
  }

  function setNativeValue(el, value) {
    if (!el) return false;
    var valStr = String(value == null ? '' : value);
    var prevVal = String(el.value || '');
    try {
      var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype
        : el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
      var setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, valStr);
    } catch (e) { try { el.value = valStr; } catch (e2) {} }
    try {
      var tracker = el._valueTracker;
      if (tracker && typeof tracker.setValue === 'function') {
        tracker.setValue(prevVal === valStr ? '' : prevVal);
      }
    } catch (e) {}
    try {
      el.dispatchEvent(new InputEvent('beforeinput', { data: valStr, inputType: 'insertFromPaste', bubbles: true, cancelable: true }));
    } catch (e) {}
    try {
      el.dispatchEvent(new InputEvent('input', { data: valStr, inputType: 'insertFromPaste', bubbles: true }));
    } catch (e) {
      try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {}
    }
    try {
      el.dispatchEvent(new Event('change', { bubbles: true }));
    } catch (e) {}
    return String(el.value || '') === valStr;
  }

  async function typeText(el, value) {
    // Instant single-shot direct copy-paste (zero per-character typing!)
    if (!el) return false;
    var valStr = String(value == null ? '' : value);
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    setNativeValue(el, valStr);
    if (String(el.value || '') !== valStr) {
      try {
        if (typeof el.select === 'function') el.select();
        document.execCommand('insertText', false, valStr);
      } catch (e) {}
      if (String(el.value || '') !== valStr) setNativeValue(el, valStr);
    }
    try {
      el.dispatchEvent(new Event('change', { bubbles: true }));
      el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
      el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      el.blur();
    } catch (e) {}
    return String(el.value || '') === valStr;
  }

  async function fillField(el, value, label) {
    if (!el) { log(label + ' - field not found'); return false; }
    if (!value) { log(label + ' - value empty'); return false; }
    var valStr = String(value);
    try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
    for (var attempt = 1; attempt <= 2; attempt++) {
      await typeText(el, valStr);
      await sleep(25);
      if (String(el.value || '') === valStr) return true;
      await sleep(35);
    }
    log(label + ' not set - value: ' + (el.value || '(empty)'));
    return String(el.value || '') === valStr;
  }

  function parseList(text) {
    var out = { fullName: '', username: '', password: '', email: '' };
    if (!text) return out;
    String(text).split(/\r?\n/).forEach(function (line) {
      var m = line.match(/^\s*([^:=]+?)\s*[:=]\s*(.+?)\s*$/);
      if (!m) {
        var t = line.trim();
        if (t.indexOf('@') !== -1 && !out.email) out.email = t;
        return;
      }
      var key = m[1].toLowerCase().replace(/[^a-z]/g, '');
      var val = m[2].trim();
      if (key.indexOf('firstname') !== -1 || key === 'fullname' || key === 'name' || key.indexOf('fullname') !== -1) out.fullName = val;
      else if (key === 'login' || key === 'username' || key === 'user' || key === 'userid' || key === 'usernameorlogin') out.username = val;
      else if (key.indexOf('password') !== -1 || key === 'pass') out.password = val;
      else if (key.indexOf('email') !== -1 || key === 'mail') out.email = val;
    });
    return out;
  }

  // =========================================================================
  // STEP 1: SIGNUP FORM DETECTION, MULTILINGUAL DOB & SEND ("Отправить")
  // =========================================================================
  // ---- Exact v2.5.0 language-independent field finding (never drops offscreen inputs) ----
  function visibleInputs() {
    var all = Array.prototype.slice.call(document.querySelectorAll('input'));
    return all.filter(function (el) {
      if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab')) return false;
      var t = (el.type || '').toLowerCase();
      if (t === 'hidden' || t === 'checkbox' || t === 'radio' || t === 'submit' || t === 'button' || t === 'file') return false;
      try {
        var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
      } catch (e) {}
      return true;
    });
  }

  function findByAttr(list, names) {
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var hay = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('autocomplete') || '')).toLowerCase();
      for (var j = 0; j < names.length; j++) { if (hay.indexOf(names[j]) !== -1) return el; }
    }
    return null;
  }

  // Comprehensive 60+ language dictionaries across all Instagram & Meta Accounts Center screens
  var USERNAME_WORDS = ['username', 'user name', 'имя пользователя', 'ім\'я користувача', 'імя карыстальніка', 'потребителско име', 'корисничко име', 'пайдаланушы аты', 'foydalanuvchi nomi', 'nombre de usuario', 'nom d\'utilisateur', 'nom d’utilisateur', 'nome de usuário', 'nome de utilizador', 'nome utente', 'benutzername', 'gebruikersnaam', 'nom d\'usuari', 'nume de utilizator', 'nazwa użytkownika', 'uživatelské jméno', 'používateľské meno', 'felhasználónév', 'korisničko ime', 'uporabniško ime', 'naudotojo vardas', 'lietotājvārds', 'kasutajanimi', 'emri i përdoruesit', 'användarnamn', 'brukernavn', 'brugernavn', 'käyttäjänimi', 'käyttäjätunnus', 'notandanafn', 'όνομα χρήστη', 'kullanıcı adı', 'istifadəçi adı', 'მომხმარებლის სახელი', 'օգտանուն', 'اسم المستخدم', 'نام کاربری', 'صارف نام', 'صارف کا نام', 'שם משתמש', 'کارن نوم', 'ইউজারনেম', 'ইউজার', 'ব্যবহারকারীর নাম', 'उपयोगकर्ता नाम', 'यूजरनेम', 'यूज़रनेम', 'यूजर नेम', 'युजरनेम', 'युझरनेम', 'युजर नेम', 'प्रयोगकर्ता नाम', 'प्रयोगकर्ताको नाम', 'प्रयोगकर्ता', 'वापरकर्त्याचे नाव', 'યુઝરનેમ', 'યુઝર', 'યુઝર નામ', 'ਉਪਭੋਗਤਾ ਨਾਮ', 'ਯੂਜ਼ਰਨੇਮ', 'ਯੂਜ਼ਰ ਨੇਮ', 'பயனர் பெயர்', 'பயனர்', 'యూజర్‌నేమ్', 'యూజర్నేమ్', 'యూజర్', 'ಬಳಕೆದಾರರ ಹೆಸರು', 'ഉപയോക്തൃനാമം', 'පරිශීලක නාමය', 'ବ୍ୟବହାରକାରୀ ନାମ', 'nama pengguna', 'username pengguna', 'pangalan ng user', 'tên người dùng', 'ชื่อผู้ใช้', 'အသုံးပြုသူအမည်', 'ឈ្មោះអ្នកប្រើ', 'ຊື່ຜູ້ໃຊ້', 'ユーザー名', 'ユーザーネーム', 'ユーザ名', 'ユーザーid', '사용자 이름', '用户名', '用户名称', '用戶名', '用戶名稱', '使用者名稱', '帳號名稱', '账号名称', 'jina la mtumiaji', 'gebruikersnaam', 'የተጠቃሚ ስም', 'хэрэглэгчийн нэр'];
  var FULLNAME_WORDS = ['full name', 'имя и фамилия', 'название', 'полное имя', 'повне ім\'я', 'поўнае імя', 'пълно име', 'име и презиме', 'толық аты-жөні', 'to‘liq ism', 'to\'liq ism', 'nombre completo', 'nom complet', 'nome completo', 'vollständiger name', 'volledige naam', 'nome e cognome', 'nom complet', 'nume complet', 'imię i nazwisko', 'celé jméno', 'celé meno', 'teljes név', 'puno ime', 'polno ime', 'vardas ir pavardė', 'vārds un uzvārds', 'täisnimi', 'emri i plotë', 'fullständigt namn', 'fullt navn', 'fulde navn', 'koko nimi', 'fullt nafn', 'πλήρες όνομα', 'tam ad', 'ad və soyad', 'სრული სახელი', 'ամբողջական անուն', 'الاسم الكامل', 'الاسم بالكامل', 'الاسم', 'نام کامل', 'مکمل نام', 'שם מלא', 'بشپړ نوم', 'পূর্ণ নাম', 'পুরো নাম', 'पूरा नाम', 'नाम', 'पूर्ण नाव', 'પૂરું નામ', 'નામ', 'ਪੂਰਾ ਨਾਂ', 'முழு பெயர்', 'పూర్తి పేరు', 'ಪೂರ್ಣ ಹೆಸರು', 'മുഴുവൻ പേര്', 'සම්පූර්ණ නම', 'ସମ୍ପୂର୍ଣ୍ଣ ନାମ', 'nama lengkap', 'nama penuh', 'buong pangalan', 'họ và tên', 'ชื่อ-นามสกุล', 'ชื่อเต็ม', 'အမည်အပြည့်အစုံ', 'ឈ្មោះពេញ', 'ຊື່ເຕັມ', 'フルネーム', '氏名', 'お名前', '名前', '성명', '전체 이름', '全名', '姓名', '名字', '完整姓名', '显示名称', '顯示名稱', 'jina kamili', 'volledige naam', 'ሙሉ ስም', 'бүтэн нэр'];
  var EMAIL_WORDS = ['mobile number or email', 'email address', 'email', 'мобильный телефон или электронный', 'номер мобильного телефона', 'электронный адрес', 'адрес электронной почты', 'эл. адрес', 'електронна пошта', 'эл. пошта', 'електронна поща', 'е-пошта', 'электрондық пошта', 'elektron pochta', 'correo electrónico', 'número de móvil o correo', 'adresse e-mail', 'e-mail', 'endereço de email', 'número de telemóvel ou email', 'número de celular ou email', 'handynummer oder e-mail', 'e-mail-adresse', 'mobiel nummer of e-mailadres', 'e-mailadres', 'numero di cellulare o e-mail', 'indirizzo e-mail', 'adreça electrònica', 'adresă de e-mail', 'adres e-mail', 'e-mailová adresa', 'e-mail cím', 'broj mobitela ili e-pošta', 'e-poštni naslov', 'el. paštas', 'e-pasta adrese', 'e-posti aadress', 'adresa e email-it', 'e-postadress', 'e-postadresse', 'mobilnummer eller e-mail', 'sähköposti', 'sähköpostiosoite', 'matkapuhelinnumero tai sähköpostiosoite', 'netfang', 'διεύθυνση email', 'e-posta', 'e-poçt', 'ელფოსტა', 'էլ. փոստ', 'البريد الإلكتروني', 'رقم الهاتف المحمول أو البريد الإلكتروني', 'رقم الهاتف أو البريد الإلكتروني', 'البريد الإلكتروني أو رقم الهاتف', 'ایمیل', 'نشانی ایمیل', 'ای میل', 'דוא״ל', 'כתובת דוא״ל', 'برېښنالیک', 'ইমেইল', 'ই-মেইল', 'ইমেইল ঠিকানা', 'ईमेल', 'ई-मेल', 'इमेल', 'मोबाइल नंबर या ईमेल', 'मोबाइल नंबर', 'ईमेल पता', 'ईमेल आईडी', 'मोबाइल नम्बर वा इमेल', 'मोबाइल नम्बर', 'મોબાઇલ નંબર અથવા ઇમેઇલ', 'મોબાઇલ નંબર', 'ઇમેઇલ', 'ઈમેલ', 'ਮੋਬਾਈਲ ਨੰਬਰ ਜਾਂ ਈਮੇਲ', 'ਮੋਬਾਈਲ ਨੰਬਰ', 'ਈਮੇਲ', 'மின்னஞ்சல்', 'ఇమెయిల్', 'ಇಮೇಲ್', 'ഇമെയിൽ', 'විද්‍යුත් තැපෑල', 'ଇମେଲ୍', 'alamat email', 'alamat e-mel', 'nomor ponsel atau email', 'email o numero ng mobile', 'địa chỉ email', 'อีเมล', 'หมายเลขโทรศัพท์มือถือหรืออีเมล', 'အီးမေးလ်', 'អ៊ីមែល', 'ອີເມວ', 'メールアドレス', 'メール', '携帯電話番号またはメールアドレス', '携帯電話番号またはメール', '携帯電話またはメールアドレス', '電話番号またはメールアドレス', 'モバイル番号またはメールアドレス', 'メールアドレスまたは電話番号', '이메일', '휴대폰 번호 또는 이메일 주소', '电子邮箱', '电子邮件', '电子邮件地址', '邮箱', '手机号或邮箱', '手机号码或邮箱', '手机号或电子邮箱', '手机号码或电子邮箱', '電子郵件', '電子郵件地址', '電郵', '電郵或手機號碼', '手機號碼或電子郵件', '手機號碼或電郵', '電話號碼或電子郵件', 'barua pepe', 'e-posadres', 'ኢሜይል', 'имэйл'];
  var SEND_SUBMIT_WORDS = ['отправить', 'send', 'submit', 'sign up', 'signup', 'зарегистрироваться', 'создать аккаунт', 'надіслати', 'зареєструватися', 'адправіць', 'изпрати', 'регистрация', 'пошаљи', 'региструј се', 'жіберу', 'тіркелу', 'yuborish', 'ro‘yxatdan o‘tish', 'enviar', 'registrarse', 'envoyer', 's\'inscrire', 's’inscrire', 'cadastrar', 'cadastrar-se', 'registar', 'absenden', 'senden', 'registrieren', 'verzenden', 'registreren', 'invia', 'iscriviti', 'registre-se', 'trimite', 'înscrie-te', 'wyślij', 'zarejestruj się', 'odeslat', 'zaregistrovat se', 'odoslať', 'registrovať sa', 'küldés', 'regisztráció', 'pošalji', 'registriraj se', 'pošlji', 'registriraj se', 'siųsti', 'registruotis', 'sūtīt', 'reģistrēties', 'saada', 'registreeru', 'dërgo', 'regjistrohu', 'skicka', 'registrera dig', 'send inn', 'registrer deg', 'tilmeld dig', 'lähetä', 'rekisteröidy', 'luo tili', 'senda', 'skrá sig', 'αποστολή', 'εγγραφή', 'gönder', 'kaydol', 'göndər', 'qeydiyyatdan keç', 'გაგზავნა', 'რეგისტრაცია', 'ուղարկել', 'գրանցվել', 'إرسال', 'تسجيل', 'التسجيل', 'إنشاء حساب', 'إنشاء حساب جديد', 'ارسال', 'ثبت‌نام', 'بھیجیں', 'سائن اپ', 'שלח', 'הירשם', 'لېږل', 'साइन अप', 'साइन अप करें', 'सबमिट', 'सबमिट करें', 'जमा करें', 'रजिस्टर करें', 'आगे बढ़ें', 'आगे', 'जारी रखें', 'भेजें', 'पठाउनुहोस्', 'साइन अप करा', 'સાઇન અપ', 'સાઇન અપ કરો', 'સબમિટ', 'સબમિટ કરો', 'આગળ', 'ચાલુ રાખો', 'મોકલો', 'નોંધણી કરો', 'નવું એકાઉન્ટ બનાવો', 'ਸਾਈਨ ਅੱਪ', 'ਸਾਈਨ ਅੱਪ ਕਰੋ', 'ਜਮ੍ਹਾਂ ਕਰੋ', 'ਸਬਮਿਟ ਕਰੋ', 'ਸਬਮਿਟ', 'ਭੇਜੋ', 'பதிவு செய்க', 'సైన్ అప్', 'ಸೈನ್ ಅಪ್', 'സൈൻ അപ്പ്', 'ලියාපදිංචි වන්න', 'ସାଇନ୍ ଅପ୍', 'kirim', 'daftar', 'hantar', 'mag-sign up', 'isumite', 'siguiente', 'continuar', 'gửi', 'đăng ký', 'ส่ง', 'สมัครใช้งาน', 'ပေးပို့မည်', 'စာရင်းသွင်းမည်', 'ផ្ញើ', 'ចុះឈ្មោះ', 'ສົ່ງ', '送信', '送信する', '登録する', '登録', '新規登録', 'サインアップ', 'アカウントを作成', '次へ', '続行', '作成', '作成する', '登録して次へ', '無料で登録', '보내기', '가입', '提交', '注册', '註冊', '送出', '下一步', '继续', '繼續', '立即注册', '立即註冊', '创建账户', '建立帳號', '建立帳戶', '确认', '確認', 'tuma', 'jisajili', 'stuur', 'લાગુ કરો', 'ላክ', 'илгээх', 'бүртгүүлэх'];
  var DOB_PLACEHOLDER_WORDS = ['день', 'месяц', 'год', 'day', 'month', 'year', 'місяць', 'рік', 'дзень', 'год', 'ден', 'месец', 'година', 'дан', 'күн', 'ай', 'жыл', 'kun', 'oy', 'yil', 'día', 'dia', 'mes', 'mês', 'año', 'ano', 'jour', 'mois', 'année', 'an', 'tag', 'monat', 'jahr', 'giorno', 'mese', 'anno', 'dag', 'maand', 'jaar', 'zi', 'lună', 'an', 'dzień', 'miesiąc', 'rok', 'den', 'měsíc', 'deň', 'mesiac', 'nap', 'hónap', 'év', 'dan', 'mjesec', 'mesec', 'leto', 'diena', 'mėnuo', 'metai', 'mēnesis', 'gads', 'päev', 'kuu', 'aasta', 'ditë', 'muaj', 'vit', 'månad', 'år', 'måned', 'päivä', 'kuukausi', 'vuosi', 'dagur', 'mánuður', 'ár', 'ημέρα', 'μήνας', 'έτος', 'gün', 'ay', 'yıl', 'il', 'დღე', 'თვე', 'წელი', 'օր', 'ամիս', 'տարի', 'اليوم', 'الشهر', 'السنة', 'يوم', 'شهر', 'سنة', 'روز', 'ماه', 'سال', 'دن', 'ماہ', 'مہینہ', 'יום', 'חודש', 'שנה', 'ورځ', 'میاشت', 'کال', 'দিন', 'মাস', 'বছর', 'সাল', 'दिन', 'महीना', 'महिना', 'साल', 'वर्ष', 'दिवस', 'દિવસ', 'મહિનો', 'વર્ષ', 'ਦਿਨ', 'ਮਹੀਨਾ', 'ਸਾਲ', 'நாள்', 'மாதம்', 'ஆண்டு', 'రోజు', 'నెల', 'సంవత్సరం', 'ದಿನ', 'ತಿಂಗಳು', 'ವರ್ಷ', 'ദിവസം', 'മാസം', 'വർഷം', 'දිනය', 'මාසය', 'වර්ෂය', 'hari', 'bulan', 'tahun', 'araw', 'buwan', 'taon', 'ngày', 'tháng', 'năm', 'วัน', 'เดือน', 'ปี', 'ရက်', 'လ', 'နှစ်', 'ថ្ងៃ', 'ខែ', 'ឆ្នាំ', 'ວັນ', 'ເດືອນ', 'ປີ', '日', '月', '年', '일', '월', '년', 'siku', 'mwezi', 'mwaka', 'ቀን', 'ወር', 'ዓመት', 'өдөр', 'сар', 'жил'];
  var JANUARY_WORDS = ['январь', 'января', 'січень', 'січня', 'студзень', 'януари', 'јануар', 'қаңтар', 'yanvar', 'january', 'jan', 'enero', 'ene', 'janeiro', 'janvier', 'januar', 'jänner', 'gennaio', 'januari', 'gener', 'ianuarie', 'styczeń', 'stycznia', 'leden', 'ledna', 'január', 'siječanj', 'siječnja', 'sausis', 'sausio', 'janvāris', 'jaanuar', 'janar', 'tammikuu', 'janúar', 'ιανουάριος', 'ιανουαρίου', 'ocak', 'იანვარი', 'հունվար', 'يناير', 'كانون الثاني', 'ژانویه', 'جنوری', 'ינואר', 'جنوري', 'জানুয়ারি', 'জানুয়ারী', 'जनवरी', 'जानेवारी', 'જાન્યુઆરી', 'ਜਨਵਰੀ', 'ஜனவரி', 'జనవరి', 'ಜನವರಿ', 'ജനുവരി', 'ජනවාරි', 'ଜାନୁଆରୀ', 'enero', 'tháng 1', 'tháng một', 'มกราคม', 'ဇန်နဝါရီ', 'មករា', 'ມັງກອນ', '1月', '１月', '1월', '一月', 'januari', 'januarie', 'ጃንዋሪ', '1-р сар', 'нэгдүгээр сар'];
  var START_BTN_WORDS = ['начать', 'get started', 'start', 'почати', 'пачаць', 'започване', 'започни', 'започни', 'почни', 'бастау', 'boshlash', 'empezar', 'comenzar', 'commencer', 'démarrer', 'começar', 'iniciar', 'los geht\'s', 'los geht’s', 'erste schritte', 'starten', 'aan de slag', 'inizia', 'començar', 'începe', 'rozpocznij', 'zacznij', 'začít', 'začať', 'kezdés', 'kezdjük el', 'započni', 'začni', 'pradėti', 'sākt', 'alusta', 'fillo', 'kom igång', 'kom i gang', 'aloita', 'hefjast handa', 'έναρξη', 'ξεκινήστε', 'başla', 'başlayın', 'başlamaq', 'დაწყება', 'սկսել', 'البدء', 'بدء', 'ابدأ', 'شروع', 'شروع کنید', 'شروع کریں', 'התחל', 'پیل', 'শুরু করুন', 'शुरू करें', 'सुरु गर्नुहोस्', 'सुरू करा', 'શરૂ કરો', 'ਸ਼ੁਰੂ ਕਰੋ', 'தொடங்கு', 'ప్రారంభించండి', 'ಪ್ರಾರಂಭಿಸಿ', 'ആരംഭിക്കുക', 'ආරම්භ කරන්න', 'ଆରମ୍ଭ କରନ୍ତୁ', 'mulai', 'mula', 'magsimula', 'bắt đầu', 'เริ่มต้น', 'เริ่มใช้งาน', 'စတင်မည်', 'ចាប់ផ្ដើម', 'ເລີ່ມຕົ້ນ', '始める', 'スタート', '시작하기', '시작', '开始', '開始', '開始使用', 'anza', 'begin', 'ጀምር', 'эхлэх'];
  var CONTINUE_NEXT_WORDS = ['продолжить', 'далее', 'подтвердить', 'continue', 'next', 'confirm', 'submit', 'ok', 'продовжити', 'далі', 'підтвердити', 'працягнуць', 'далей', 'продължи', 'напред', 'потвърди', 'настави', 'даље', 'потврди', 'жалғастыру', 'келесі', 'растау', 'davom etish', 'keyingi', 'tasdiqlash', 'continuar', 'siguiente', 'confirmar', 'continuer', 'suivant', 'confirmer', 'avançar', 'próximo', 'weiter', 'fortfahren', 'bestätigen', 'doorgaan', 'volgende', 'bevestigen', 'continua', 'avanti', 'conferma', 'continua', 'següent', 'continuă', 'înainte', 'confirmă', 'kontynuuj', 'dalej', 'potwierdź', 'pokračovat', 'další', 'potvrdit', 'pokračovať', 'ďalej', 'potvrdiť', 'tovább', 'folytatás', 'megerősítés', 'nastavi', 'dalje', 'potvrdi', 'nadaljuj', 'naprej', 'tęsti', 'kitas', 'patvirtinti', 'turpināt', 'tālāk', 'apstiprināt', 'jätka', 'edasi', 'kinnita', 'vazhdo', 'tjetra', 'konfirmo', 'fortsätt', 'nästa', 'bekräfta', 'fortsett', 'neste', 'bekreft', 'fortsæt', 'næste', 'bekræft', 'jatka', 'seuraava', 'vahvista', 'halda áfram', 'áfram', 'συνέχεια', 'επόμενο', 'επιβεβαίωση', 'devam et', 'devam', 'ileri', 'onayla', 'davam et', 'növbəti', 'təsdiqlə', 'გაგრძელება', 'შემდეგი', 'დადასტურება', 'շարունակել', 'հաջորդը', 'հաստատել', 'متابعة', 'التالي', 'تأكيد', 'ادامه', 'بعدی', 'تأیید', 'جاری رکھیں', 'اگلا', 'تصدیق کریں', 'המשך', 'הבא', 'אשר', 'دوام ورکړئ', 'পরবর্তী', 'চালিয়ে যান', 'চালিয়ে যান', 'নিশ্চিত করুন', 'जारी रखें', 'आगे', 'आगे बढ़ें', 'आगे बढें', 'अगला', 'पुष्टि करें', 'ठीक है', 'जारी राख्नुहोस्', 'अर्को', 'पुढे सुरू ठेवा', 'पुढे', 'ચાલુ રાખો', 'આગળ', 'આગળ વધો', 'પુષ્ટિ કરો', 'ઠીક છે', 'ਜਾਰੀ ਰੱਖੋ', 'ਅੱਗੇ', 'தொடரவும்', 'அடுத்து', 'కొనసాగించు', 'తదుపరి', 'ಮುಂದುವರಿಸಿ', 'ಮುಂದೆ', 'തുടരുക', 'അടുത്തത്', 'ඉදිරියට යන්න', 'ඊළඟ', 'ଜାରି ରଖନ୍ତୁ', 'lanjutkan', 'lanjut', 'berikutnya', 'konfirmasi', 'teruskan', 'seterusnya', 'magpatuloy', 'susunod', 'kumpirmahin', 'tiếp tục', 'tiếp', 'xác nhận', 'ดำเนินการต่อ', 'ถัดไป', 'ยืนยัน', 'ဆက်လုပ်မည်', 'ရှေ့သို့', 'បន្ត', 'បន្ទាប់', 'ສືບຕໍ່', '次へ', '次へ進む', '続行', '続ける', '確認', '同意する', '계속', '다음', '확인', '继续', '下一步', '确认', '繼續', '確認', 'endelea', 'inayofuata', 'gaan voort', 'volgende', 'ቀጥል', 'үргэлжлүүлэх', 'дараах', 'got it', 'ok, got it', 'okay, got it', 'понятно', 'хорошо, понятно', 'зрозуміло', 'зразумела', 'разбрах', 'entendido', 'vale, entendido', 'c\'est compris', 'c’est compris', 'compris', 'entendi', 'ok, entendi', 'verstanden', 'alles klar', 'ok, verstanden', 'ho capito', 'capito', 'begrepen', 'ik snap het', 'rozumiem', 'ok, rozumiem', 'anladım', 'tamam, anladım', 'mengerti', 'paham', 'sudah paham', 'হ্যাঁ, বুঝেছি', 'বুঝেছি', 'ঠিক আছে, বুঝেছি', 'समझ गया', 'समझ गई', 'ठीक है, समझ गया', 'حسناً، فهمت', 'فهمت', 'متوجه شدم', 'فهمیدم', 'سمجھ گیا', 'הבנתי', 'đã hiểu', 'tôi hiểu', 'เข้าใจแล้ว', 'รับทราบ', 'わかりました', '了解', '이해했습니다', '알겠어요', '확인했습니다', '知道了', '明白了', '我知道了', '好的，知道了', 'rozumím', 'rozumiem', 'am înțeles', 'értem', 'κατάλαβα', 'jag förstår', 'förstått', 'forstått', 'forstået', 'selvä', 'ymmärretty', 'razumijem', 'разумем', 'razumem', 'entesos', 'entès', 'sain aru', 'sapratu', 'supratau', 'kuptova', 'skil', 'ek verstaan', 'nimeelewa', 'түсіндім', 'tushundim', 'başa düşdüm', 'გასაგებია', 'հասկացա', 'समजले', 'बुझें', 'સમજાઈ ગયું', 'ਸਮਝ ਗਿਆ', 'புரிந்தது', 'అర్థమైంది', 'ಅರ್ಥವಾಯಿತು', 'മനസ്സിലായി', 'තේරුණා', 'ବୁଝିପାରିଲି', 'နားလည်ပါပြီ', 'យល់ហើយ', 'ເຂົ້າໃຈແລ້ວ', 'ገባኝ', 'ойлголоо'];
  var EXCLUDE_SECONDARY_WORDS = ['не получил', 'didn\'t get', 'didn’t get', 'did not get', 'resend', 'новый код', 'new code', 'already have', 'у меня уже', 'назад', 'back', 'отмена', 'cancel', 'скачать', 'download', 'не прийшов', 'отримати новий код', 'у мене вже є', 'назад', 'скасувати', 'no recibí', 'reenviar', 'nuevo código', 'ya tengo', 'volver', 'atrás', 'cancelar', 'je n\'ai pas reçu', 'renvoyer', 'nouveau code', 'j\'ai déjà', 'retour', 'annuler', 'não recebi', 'reenviar', 'novo código', 'já tenho', 'voltar', 'cancelar', 'nicht erhalten', 'erneut senden', 'neuer code', 'habe bereits', 'zurück', 'abbrechen', 'non ho ricevuto', 'invia di nuovo', 'nuovo codice', 'ho già', 'indietro', 'annulla', 'niet ontvangen', 'opnieuw verzenden', 'nieuwe code', 'heb al', 'terug', 'annuleren', 'nie otrzymałem', 'wyślij ponownie', 'nowy kod', 'mam już', 'wstecz', 'anuluj', 'kodu almadım', 'tekrar gönder', 'yeni kod', 'zaten hesabım', 'geri', 'iptal', 'tidak menerima', 'kirim ulang', 'kode baru', 'sudah punya', 'kembali', 'batal', 'لم أتلق', 'إعادة إرسال', 'رمز جديد', 'لدي حساب بالفعل', 'رجوع', 'إلغاء', 'دریافت نکردم', 'ارسال مجدد', 'کد جدید', 'بازگشت', 'لغو', 'کوڈ نہیں ملا', 'دوبارہ بھیجیں', 'نیا کوڈ', 'واپس', 'منسوخ', 'কোড পাইনি', 'পুনরায় পাঠান', 'নতুন কোড', 'ইতিমধ্যে', 'পিছনে', 'বাতিল', 'कोड नहीं मिला', 'फिर से भेजें', 'नया कोड', 'वापस', 'रद्द करें', 'không nhận được', 'gửi lại', 'mã mới', 'quay lại', 'hủy', 'ไม่ได้รับรหัส', 'ส่งอีกครั้ง', 'รหัสใหม่', 'ย้อนกลับ', 'ยกเลิก', 'コードが届かない', '再送信', '新しいコード', '戻る', 'キャンセル', 'すでにアカウントを持っている', 'アカウントをお持ち', '코드를 받지 못했습니다', '다시 보내기', '새 코드', '뒤로', '취소', '没有收到', '重新发送', '新验证码', '返回', '取消', '沒有收到', '重新傳送', '新驗證碼', 'fick inte', 'skicka igen', 'ny kod', 'tillbaka', 'avbryt', 'fikk ikke', 'send på nytt', 'ny kode', 'tilbake', 'modtog ikke', 'send igen', 'tilbage', 'annuller', 'en saanut', 'lähetä uudelleen', 'uusi koodi', 'takaisin', 'peruuta', 'nu am primit', 'retrimite', 'cod nou', 'înapoi', 'anulează', 'nedostal jsem', 'poslat znovu', 'nový kód', 'zpět', 'zrušit', 'nedostal som', 'odoslať znova', 'späť', 'zrušiť', 'nem kaptam', 'újraküldés', 'új kód', 'vissza', 'mégse', 'δεν έλαβα', 'αποστολή ξανά', 'νέος κωδικός', 'πίσω', 'ακύρωση', 'tidak terima', 'hantar semula', 'kod baharu', 'hindi natanggap', 'ipadala muli', 'bagong code', 'bumalik', 'kanselahin', 'לא קיבלתי', 'שלח שוב', 'קוד חדש', 'חזור', 'ביטול', 'не получих', 'изпрати отново', 'нов код', 'отказ', 'nisam dobio', 'pošalji ponovno', 'novi kod', 'natrag', 'odustani', 'нисам добио', 'пошаљи поново', 'нови код', 'назад', 'откажи', 'নেপালে', 'पुनः पठाउनुहोस्', 'नयाँ कोड', 'फिर्ता', 'रद्द गर्नुहोस्', 'मिळाला नाही', 'पुन्हा पाठवा', 'नवीन कोड', 'मागे', 'रद्द करा', 'મળ્યો નથી', 'ફરીથી મોકલો', 'નવો કોડ', 'પાછળ', 'રદ કરો', 'ਨਹੀਂ ਮਿਲਿਆ', 'ਦੁਬਾਰਾ ਭੇਜੋ', 'ਨਵਾਂ ਕੋਡ', 'ਪਿੱਛੇ', 'ਰੱਦ ਕਰੋ', 'ਮੇਰਾ ਪਹਿਲਾਂ ਤੋਂ ਅਕਾਊਂਟ ਹੈ', 'ਪਹਿਲਾਂ ਤੋਂ ਅਕਾਊਂਟ', 'கிடைக்கவில்லை', 'மீண்டும் அனுப்பு', 'புதிய குறியீடு', 'பின்னால்', 'ரத்து செய்', 'రాలేదు', 'మళ్లీ పంపు', 'కొత్త కోడ్', 'వెనుకకు', 'రద్దు చేయి', 'ಸಿಗಲಿಲ್ಲ', 'ಮತ್ತೆ ಕಳುಹಿಸಿ', 'ಹೊಸ ಕೋಡ್', 'ಹಿಂದೆ', 'ರದ್ದುಮಾಡಿ', 'ലഭിച്ചില്ല', 'വീണ്ടും അയയ്ക്കുക', 'പുതിയ കോഡ്', 'പിന്നിലേക്ക്', 'റദ്ദാക്കുക', 'ලැබුණේ නැත', 'නැවත යවන්න', 'නව කේතය', 'ආපසු', 'අවලංගු කරන්න', 'মিলিলানি', 'ପୁଣି ପଠାନ୍ତୁ', 'ନୂଆ କୋଡ୍', 'ପଛକୁ', 'বাতিল କରନ୍ତୁ'];
  var DONE_BTN_WORDS = ['готово', 'done', 'finish', 'finished', 'complete', 'completed', 'завершити', 'гатова', 'завършено', 'заврши', 'дайын', 'tayyor', 'bajarildi', 'listo', 'hecho', 'finalizar', 'terminar', 'terminé', 'terminer', 'fini', 'concluído', 'pronto', 'fertig', 'abschließen', 'klaar', 'gereed', 'voltooien', 'fine', 'fatto', 'fet', 'gata', 'finalizat', 'gotowe', 'zakończ', 'hotovo', 'dokončit', 'dokončiť', 'kész', 'dovršeno', 'končano', 'atlikta', 'pabeigts', 'gatavs', 'valmis', 'u krye', 'klar', 'färdig', 'ferdig', 'færdig', 'lokið', 'τέλος', 'ολοκλήρωση', 'tamam', 'bitti', 'bitdi', 'მზადაა', 'დასრულება', 'պատրաստ է', 'ավարտել', 'تم', 'انتهاء', 'تمام', 'انجام شد', 'ہو گیا', 'مکمل', 'סיום', 'בוצע', 'بشپړ شو', 'সম্পন্ন', 'শেষ', 'হয়েছে', 'হয়েছে', 'हो गया', 'पूर्ण', 'संपन्न', 'सम्पन्न', 'समाप्त', 'पूर्ण झाले', 'પૂર્ણ', 'થઈ ગયું', 'સમાપ્ત', 'પૂરું થયું', 'ਹੋ ਗਿਆ', 'முடிந்தது', 'పూర్తయింది', 'ಮುಗಿದಿದೆ', 'പൂർത്തിയായി', 'අවසන්', 'ସମାପ୍ତ', 'selesai', 'siap', 'tapos na', 'xong', 'hoàn tất', 'เสร็จสิ้น', 'เสร็จแล้ว', 'ပြီးပြီ', 'រួចរាល់', 'ສຳເລັດ', '完了', '終了', '완료', '完成', 'imemalizika', 'tayari', 'ተጠናቋል', 'дууссан', 'бэлэн'];
  var TWO_FA_DONE_PHRASES = ['двухфакторная аутентификация настроена', 'аутентификация настроена', 'аутентификация включена', 'двофакторну автентифікацію ввімкнено', 'двофакторну автентифікацію налаштовано', 'двухфактарная аўтэнтыфікацыя ўключана', 'двухфактарная аўтэнтыфікацыя наладжана', 'two-factor authentication is on', 'two-factor authentication is now on', 'two-factor authentication is set up', 'two-factor authentication is turned on', 'you have turned on two-factor authentication', 'autenticación en dos pasos está activada', 'la autenticación en dos pasos está activada', 'authentification à deux facteurs est activée', 'autenticação de dois fatores está ativada', 'autenticação de dois fatores ativada', 'zweistufige authentifizierung ist aktiviert', 'autenticazione a due fattori è attiva', 'tweestapsverificatie is ingeschakeld', 'uwierzytelnianie dwuskładnikowe jest włączone', 'iki faktörlü kimlik doğrulaması açık', 'iki faktörlü kimlik doğrulama açık', 'autentikasi dua faktor aktif', 'تم تشغيل المصادقة الثنائية', 'تم إعداد المصادقة الثنائية', 'المصادقة الثنائية قيد التشغيل', 'احراز هویت دو مرحله‌ای روشن است', 'احراز هویت دومرحله‌ای فعال است', 'دو عنصری توثیق آن ہے', 'دوه مرحله‌ییز تصدیق فعال دی', 'אימות דו-שלבי מופעל', 'টু-ফ্যাক্টর অথেনটিকেশন চালু আছে', 'टू-फैक्टर ऑथेंटिकेशन चालू है', 'xác thực 2 yếu tố đang bật', 'xác thực hai yếu tố đã bật', 'เปิดใช้งานการยืนยันตัวตนแบบสองชั้นแล้ว', 'การยืนยันตัวตนแบบสองชั้นเปิดอยู่', '二段階認証がオンになりました', '2段階認証がオンになっています', '2段階認証はオンになっています', '2단계 인증이 설정되었습니다', '2단계 인증이 켜져 있습니다', '双重验证已开启', '雙重驗證已開啟', 'dvoufázové ověřování je zapnuté', 'dvojfaktorové overenie je zapnuté', 'autentificarea cu doi factori este activată', 'ο έλεγχος ταυτότητας δύο παραγόντων είναι ενεργός', 'tvåfaktorsautentisering är på', 'to-faktor-autentisering er på', 'tofaktorautentisering er på', 'tofaktorgodkendelse er slået til', 'kaksivaiheinen todennus on käytössä', 'kétfaktoros hitelesítés be van kapcsolva', 'pengesahan dua faktor dihidupkan', 'naka-on ang two-factor authentication', 'двуфакторното удостоверяване е включено', 'dvofaktorska autentifikacija je uključena', 'двофакторска аутентификација је укључена', 'dvofaktorsko preverjanje pristnosti je vklopljeno', 'autenticació en dos passos està activada', 'kaheastmeline autentimine on sisse lülitatud', 'divfaktoru autentifikācija ir ieslēgta', 'dviejų veiksnių autentifikavimas įjungtas', 'autentifikimi me dy faktorë është aktiv', 'tveggja þátta auðkenning er virk', 'tweefaktor-stawing is aan', 'uthibitishaji wa hatua mbili umewashwa', 'екі факторлы аутентификация қосулы', 'ikki bosqichli autentifikatsiya yoqilgan', 'iki faktorlu autentifikasiya aktivdir', 'iki faktorlu autentifikasiya qoşulub', 'iki faktorlu autentifikasiya aktivləşdirilib', 'ორფაქტორიანი ავთენტიფიკაცია ჩართულია', 'երկգործոն նույնականացումը միացված է', 'दोन-घटक प्रमाणीकरण सुरू आहे', 'दुई-चरण प्रमाणीकरण सक्रिय छ', 'બે-પરિબળ પ્રમાણીકરણ ચાલુ છે', 'ਦੋ-ਪੱਖੀ ਪ੍ਰਮਾਣਿਕਤਾ ਚਾਲੂ ਹੈ', 'இரு-காரணி அங்கீகாரம் இயக்கத்தில் உள்ளது', 'రెండు-కారకాల ప్రమాణీకరణ ఆన్‌లో ఉంది', 'ಎರಡು-ಅಂಶ ದೃಢೀಕರಣ ಆನ್ ಆಗಿದೆ', 'രണ്ട്-ഘടക പ്രാമാണീകരണം ഓണാണ്', 'දෙපියවර සත්‍යාපනය ක්‍රියාත්මකයි', 'ଦୁଇ-କାରକ ପ୍ରମାଣୀକରଣ ଅନ୍ ଅଛି', 'နှစ်ဆင့်ခံ အတည်ပြုခြင်း ဖွင့်ထားသည်', 'ការផ្ទៀងផ្ទាត់ពីរកត្តាត្រូវបានបើក', 'ການຢືນຢັນສອງຂັ້ນຕອນເປີດຢູ່', 'ባለሁለት ደረጃ ማረጋገጫ በርቷል', 'хоёр шатлалт баталгаажуулалт асаалттай'];
  var QR_SETUP_PHRASES = ['инструкции по настройке', 'setup instructions', 'set up instructions', 'копировать ключ', 'скопировать ключ', 'copy key', 'copy this key', 'copy this code', 'setup key', 'set up key', 'scan this qr code', 'scan the qr code', 'can\'t scan', 'can’t scan', 'штрихкод', 'qr-код', 'qr code', 'скачайте приложение для аутентификации', 'інструкції з налаштування', 'скопіювати ключ', 'копіювати ключ', 'instrucciones de configuración', 'copiar clave', 'código qr', 'escanear el código', 'instructions de configuration', 'copier la clé', 'code qr', 'instruções de configuração', 'copiar chave', 'código qr', 'einrichtungsanleitung', 'schlüssel kopieren', 'qr-code', 'istruzioni di configurazione', 'copia chiave', 'codice qr', 'installatie-instructies', 'sleutel kopiëren', 'qr-code', 'instrukcje konfiguracji', 'skopiuj klucz', 'kod qr', 'kurulum talimatları', 'anahtarı kopyala', 'qr kodu', 'petunjuk penyiapan', 'salin kunci', 'kode qr', 'تعليمات الإعداد', 'نسخ المفتاح', 'رمز qr', 'الرمز المربع', 'دستورالعمل‌های راه‌اندازی', 'کپی کلید', 'کد qr', 'سیٹ اپ کی ہدایات', 'کلید کاپی کریں', 'הוראות הגדרה', 'העתק מפתח', 'קוד qr', 'সেটআপ নির্দেশাবলী', 'কী কপি করুন', 'কি কপি করুন', 'सेटअप निर्देश', 'कुंजी कॉपी करें', 'hướng dẫn thiết lập', 'sao chép khóa', 'mã qr', 'คำแนะนำในการตั้งค่า', 'คัดลอกคีย์', 'คิวอาร์โค้ด', '設定手順', 'キーをコピー', 'qrコード', '설정 안내', '키 복사', 'qr 코드', '设置说明', '复制密钥', '二维码', '設定說明', '複製金鑰', '行動條碼', 'pokyny k nastavení', 'zkopírovat klíč', 'pokyny na nastavenie', 'kopírovať kľúč', 'instrucțiuni de configurare', 'copiază cheia', 'οδηγίες ρύθμισης', 'αντιγραφή κλειδιού', 'konfigurationsanvisningar', 'kopiera nyckel', 'oppsettinstruksjoner', 'kopier nøkkel', 'opsætningsvejledning', 'kopier nøgle', 'määritysohjeet', 'kopioi avain', 'beállítási utasítások', 'kulcs másolása', 'arahan persediaan', 'salin kekunci', 'mga tagubilin sa pag-set up', 'kopyahin ang key', 'инструкции за настройка', 'копирай ключа', 'upute za postavljanje', 'kopiraj ključ', 'упутства за подешавање', 'копирај кључ', 'navodila za nastavitev', 'instruccions de configuració', 'copia la clau', 'seadistusjuhised', 'kopeeri võti', 'iestatīšanas norādījumi', 'kopēt atslēgu', 'nustatymo instrukcijos', 'nukopijuoti raktą', 'udhëzimet e konfigurimit', 'kopjo çelësin', 'uppsetningarleiðbeiningar', 'afrita lykil', 'opstelinstruksies', 'kopieer sleutel', 'maagizo ya usanidi', 'nakili ufunguo', 'баптау нұсқаулары', 'кілтті көшіру', 'sozlash ko‘rsatmalari', 'kalitni nusxalash', 'quraşdırma təlimatları', 'açarı kopyala', 'დაყენების ინსტრუქცია', 'გასაღების კოპირება', 'կարգավորման հրահանգներ', 'պատճենել բանալին', 'सेटअप सूचना', 'की कॉपी करा', 'सेटअप निर्देशनहरू', 'कुञ्जी प्रतिलिपि गर्नुहोस्', 'સેટઅપ સૂચનાઓ', 'કી કૉપિ કરો', 'ਸੈੱਟਅੱਪ ਹਦਾਇਤਾਂ', 'ਕੁੰਜੀ ਕਾਪੀ ਕਰੋ', 'அமைப்பு வழிமுறைகள்', 'விசையை நகலெடு', 'సెటప్ సూచనలు', 'కీని కాపీ చేయండి', 'ಸೆಟಪ್ ಸೂಚನೆಗಳು', 'ಕೀ ನಕಲಿಸಿ', 'സെറ്റപ്പ് നിർദ്ദേശങ്ങൾ', 'കീ പകർത്തുക', 'සැකසුම් උපදෙස්', 'යතුර පිටපත් කරන්න', 'ସେଟଅପ୍ ନିର୍ଦ୍ଦେଶାବଳୀ', 'କି କପି କରନ୍ତୁ', 'ကီးကူးယူမည်', 'ចម្លងសោ', 'ສຳເນົາລະຫັດ'];
  var ENTER_CODE_BTN_WORDS = ['ввести код', 'enter code', 'enter the code', 'ввести код', 'введіть код', 'ingresar código', 'introducir código', 'saisir le code', 'entrer le code', 'inserir código', 'digitar código', 'code eingeben', 'inserisci codice', 'code invoeren', 'wprowadź kod', 'wpisz kod', 'kodu gir', 'masukkan kode', 'إدخال الرمز', 'أدخل الرمز', 'وارد کردن کد', 'کوڈ درج کریں', 'הזן קוד', 'কোড লিখুন', 'कोड दर्ज करें', 'nhập mã', 'ป้อนรหัส', 'ใส่รหัส', 'コードを入力', '코드 입력', '输入验证码', '輸入驗證碼', 'zadat kód', 'zadať kód', 'introdu codul', 'εισαγωγή κωδικού', 'ange kod', 'skriv inn kode', 'indtast kode', 'syötä koodi', 'kód megadása', 'masukkan kod', 'ilagay ang code', 'въвеждане на код', 'unesi kod', 'унеси код', 'vnesi kodo', 'introdueix el codi', 'sisesta kood', 'ievadiet kodu', 'įvesti kodą', 'vendos kodin', 'sláðu inn kóða', 'voer kode in', 'weka msimbo', 'кодты енгізу', 'kodni kiritish', 'kodu daxil et', 'კოდის შეყვანა', 'մուտքագրել կոդը', 'कोड प्रविष्ट करा', 'कोड प्रविष्ट गर्नुहोस्', 'કોડ દાખલ કરો', 'ਕੋਡ ਦਾਖਲ ਕਰੋ', 'குறியீட்டை உள்ளிடவும்', 'కోడ్‌ని నమోదు చేయండి', 'ಕೋಡ್ ನಮೂದಿಸಿ', 'കോഡ് നൽകുക', 'කේතය ඇතුළත් කරන්න', 'କୋଡ୍ ପ୍ରବେଶ କରନ୍ତୁ', 'ကုဒ်ထည့်ပါ', 'បញ្ចូលលេខកូដ', 'ป้อนລະຫັດ', 'ປ້ອນລະຫັດ', 'ኮድ ያስገቡ', 'код оруулах'];
  var EMAIL_SCREEN_PHRASES = ['проверьте свою почту', 'почту', 'электронный адрес', 'check your email', 'получить новый код', 'отправить новый код', 'get a new code', 'перевірте свою електронну пошту', 'отримати новий код', 'revisa tu correo', 'obtener un código nuevo', 'revisa tu email', 'consultez votre e-mail', 'vérifiez votre adresse e-mail', 'obtenir un nouveau code', 'verifique seu email', 'verifique o seu e-mail', 'obter um novo código', 'überprüfe deine e-mails', 'neuen code anfordern', 'neuen code erhalten', 'controlla la tua e-mail', 'ottieni un nuovo codice', 'controleer je e-mail', 'nieuwe code ontvangen', 'sprawdź swoją pocztę', 'uzyskaj nowy kod', 'e-posta adresini kontrol et', 'yeni kod al', 'periksa email anda', 'dapatkan kode baru', 'تحقق من بريدك الإلكتروني', 'الحصول على رمز جديد', 'ایمیل خود را بررسی کنید', 'دریافت کد جدید', 'اپنا ای میل چیک کریں', 'نیا کوڈ حاصل کریں', 'בדוק את הדוא״ל שלך', 'קבל קוד חדש', 'আপনার ইমেইল চেক করুন', 'নতুন কোড পান', 'अपना ईमेल देखें', 'नया कोड पाएं', 'kiểm tra email của bạn', 'nhận mã mới', 'ตรวจสอบอีเมลของคุณ', 'รับรหัสใหม่', 'メールを確認', '新しいコードを取得', 'メールボックスを確認', '이메일을 확인하세요', '새 코드 받기', '检查你的邮箱', '获取新验证码', '查看電子郵件', '取得新驗證碼', 'zkontrolujte svůj e-mail', 'skontrolujte svoj e-mail', 'verifică-ți e-mailul', 'ελέγξτε το email σας', 'kontrollera din e-post', 'sjekk e-posten din', 'tjek din e-mail', 'tarkista sähköpostisi', 'hae uusi koodi', 'ellenőrizd az e-mail', 'semak e-mel anda', 'dapatkan kod baharu', 'tingnan ang iyong email', 'kumuha ng bagong code', 'проверете имейла си', 'provjerite svoju e-poštu', 'проверите своју е-пошту', 'preverite svojo e-pošto', 'revisa el teu correu', 'kontrollige oma e-posti', 'pārbaudiet savu e-pastu', 'patikrinkite savo el. paštą', 'kontrollo email-in tënd', 'athugaðu tölvupóstinn þinn', 'kontroleer jou e-pos', 'angalia barua pepe yako', 'электрондық поштаңызды тексеріңіз', 'elektron pochtangizni tekshiring', 'e-poçtunuzu yoxlayın', 'შეამოწმეთ თქვენი ელფოსტა', 'ստուգեք ձեր էլ. փոստը', 'तुमचा ईमेल तपासा', 'आफ्नो इमेल जाँच गर्नुहोस्', 'તમારો ઇમેઇલ તપાસો', 'ਆਪਣੀ ਈਮੇਲ ਚੈੱਕ ਕਰੋ', 'உங்கள் மின்னஞ்சலைச் சரிபார்க்கவும்', 'మీ ఇమెయిల్‌ని తనిఖీ చేయండి', 'ನಿಮ್ಮ ಇಮೇಲ್ ಪರಿಶೀಲಿಸಿ', 'നിങ്ങളുടെ ഇമെയിൽ പരിശോധിക്കുക', 'ඔබගේ විද්‍යුත් තැපෑල පරීක්ෂා කරන්න', 'ଆପଣଙ୍କ ଇମେଲ୍ ଯାଞ୍ଚ କରନ୍ତୁ', 'သင့်အီးမေးလ်ကို စစ်ဆေးပါ', 'ពិនិត្យអ៊ីមែលរបស់អ្នក', 'ກວດສອບອີເມວຂອງທ່ານ', 'ኢሜይልዎን ያረጋግጡ', 'имэйлээ шалгана уу'];
  var AUTH_APP_SCREEN_PHRASES = ['приложении для аутентификации', 'приложение для аутентификации', '6-значный', 'введите 6-значный код', 'authentication app', 'authenticator app', '6-digit', 'enter 6-digit code', 'додатку для автентифікації', '6-значний', 'aplicación de autenticación', '6 dígitos', 'application d\'authentification', '6 chiffres', 'aplicativo de autenticação', 'aplicação de autenticação', 'authentifizierungs-app', '6-stelligen', 'app di autenticazione', '6 cifre', 'authenticatie-app', '6-cijferige', 'aplikacji uwierzytelniającej', '6-cyfrowy', 'kimlik doğrulama uygulaması', '6 haneli', 'aplikasi autentikasi', '6 digit', 'تطبيق المصادقة', '6 أرقام', '٦ أرقام', 'اپلیکیشن احراز هویت', 'برنامه احراز هویت', '۶ رقمی', '6 رقمی', 'توثیقی ایپ', '6 ہندسوں', 'אפליקציית אימות', '6 ספרות', 'অথেনটিকেশন অ্যাপ', '৬-সংখ্যার', 'অথেনটিকেটর', 'ऑथेंटिकेशन ऐप', '6 अंकों', 'ứng dụng xác thực', '6 chữ số', 'แอปยืนยันตัวตน', '6 หลัก', '認証アプリ', '二段階認証', '6桁', '６桁', '인증 앱', '6자리', '身份验证应用', '6 位', '驗證應用程式', '6 位數', 'ověřovací aplikace', 'overovacia aplikácia', '6-místný', '6-miestny', 'aplicația de autentificare', '6 cifre', 'εφαρμογή ελέγχου ταυτότητας', '6ψήφιο', 'autentiseringsapp', '6-siffrig', '6-sifret', 'godkendelsesapp', '6-cifret', 'todennussovellus', '6-numeroinen', 'syötä 6-numeroinen koodi', 'hitelesítő alkalmazás', '6 jegyű', 'aplikasi pengesahan', '6 digit', 'authentication app', '6-digit na code', 'приложение за удостоверяване', '6-цифрен', 'aplikacija za autentifikaciju', '6-znamenkasti', 'апликација за аутентификацију', '6-цифрени', 'aplikacija za preverjanje pristnosti', '6-mestno', 'aplicació d\'autenticació', '6 dígits', 'autentimisrakendus', '6-kohaline', 'autentifikācijas lietotne', '6 ciparu', 'autentifikavimo programa', '6 skaitmenų', 'aplikacioni i autentifikimit', '6-shifror', 'auðkenningarforrit', '6 stafa', 'stawingsprogram', '6-syfer', 'programu ya uthibitishaji', 'tarakimu 6', 'аутентификация қолданбасы', '6 таңбалы', 'autentifikatsiya ilovasi', '6 xonali', 'autentifikasiya tətbiqi', '6 rəqəmli', 'ავთენტიფიკაციის აპი', '6-ნიშნა', 'նույնականացման հավելված', '6-անիշ', 'प्रमाणीकरण ॲप', '6-अंकी', 'प्रमाणीकरण एप', 'પ્રમાણીકરણ એપ્લિકેશન', '6-અંકનો', 'ਪ੍ਰਮਾਣਿਕਤਾ ਐਪ', '6-ਅੰਕਾਂ', 'அங்கீகாரப் பயன்பாடு', '6-இலக்க', 'ప్రమాణీకరణ యాప్', '6-అంకెల', 'ದೃಢೀಕರಣ ಆ್ಯಪ್', '6-ಅಂಕಿಯ', 'പ്രാമാണീകരണ ആപ്പ്', '6-അക്ക', 'සත්‍යාපන යෙදුම', 'ඉලක්කම් 6', 'ପ୍ରମାଣୀକରଣ ଆପ୍', '6-ଅଙ୍କ', 'အတည်ပြုရေး အက်ပ်', 'ဂဏန်း ၆ လုံး', 'កម្មវិធីផ្ទៀងផ្ទាត់', '6 ខ្ទង់', 'ແອັບຢືນຢັນຕົວຕົນ', '6 ຕົວເລກ', 'የማረጋገጫ መተግበሪያ', 'ባለ 6-አሃዝ', 'баталгаажуулах апп', '6 оронтой'];
  var METHOD_SCREEN_PHRASES = ['приложение для аутентификации', 'помогите защитить свой аккаунт', 'выберите способ подтверждения', 'authentication app', 'help protect your account', 'choose your security method', 'додаток для автентифікації', 'допоможіть захистити', 'aplicación de autenticación', 'ayuda a proteger tu cuenta', 'application d\'authentification', 'protégez votre compte', 'aplicativo de autenticação', 'ajude a proteger sua conta', 'authentifizierungs-app', 'schütze dein konto', 'app di autenticazione', 'proteggi il tuo account', 'authenticatie-app', 'beveilig je account', 'aplikacja uwierzytelniająca', 'pomóż chronić swoje konto', 'kimlik doğrulama uygulaması', 'hesabını korumaya yardımcı ol', 'aplikasi autentikasi', 'bantu lindungi akun', 'تطبيق المصادقة', 'ساعد في حماية حسابك', 'برنامه احراز هویت', 'به محافظت از حساب خود کمک کنید', 'توثیقی ایپ', 'اپنے اکاؤنٹ کی حفاظت میں مدد کریں', 'אפליקציית אימות', 'עזור להגן על החשבון שלך', 'অথেনটিকেশন অ্যাপ', 'আপনার অ্যাকাউন্ট সুরক্ষিত করতে', 'ऑथेंटिकेशन ऐप', 'अपने अकाउंट को सुरक्षित रखने', 'ứng dụng xác thực', 'bảo vệ tài khoản của bạn', 'แอปยืนยันตัวตน', 'ช่วยปกป้องบัญชีของคุณ', '認証アプリ', 'アカウントを保護', 'セキュリティ方法を選択', '인증 앱', '계정 보호', '身份验证应用', '保护你的账户', '驗證應用程式', '保護你的帳號', 'autentiseringsapp', 'skydda ditt konto', 'beskytt kontoen din', 'godkendelsesapp', 'beskyt din konto', 'todennussovellus', 'suojaa tilisi', 'ověřovací aplikace', 'pomozte chránit svůj účet', 'overovacia aplikácia', 'pomôžte chrániť svoj účet', 'aplicația de autentificare', 'protejează-ți contul', 'hitelesítő alkalmazás', 'védd meg a fiókodat', 'εφαρμογή ελέγχου ταυτότητας', 'προστατέψτε τον λογαριασμό σας', 'aplikasi pengesahan', 'bantu lindungi akaun anda', 'tulungang protektahan ang iyong account', 'приложение за удостоверяване', 'защитите акаунта си', 'aplikacija za autentifikaciju', 'zaštitite svoj račun', 'апликација за аутентификацију', 'заштитите свој налог', 'aplikacija za preverjanje pristnosti', 'aplicació d\'autenticació', 'autentimisrakendus', 'autentifikācijas lietotne', 'autentifikavimo programa', 'aplikacioni i autentifikimit', 'auðkenningarforrit', 'stawingsprogram', 'programu ya uthibitishaji', 'аутентификация қолданбасы', 'autentifikatsiya ilovasi', 'autentifikasiya tətbiqi', 'ავთენტიფიკაციის აპი', 'նույնականացման հավելված', 'प्रमाणीकरण ॲप', 'प्रमाणीकरण एप', 'પ્રમાણીકરણ એપ્લિકેશન', 'ਪ੍ਰਮਾਣਿਕਤਾ ਐਪ', 'அங்கீகாரப் பயன்பாடு', 'ప్రమాణీకరణ యాప్', 'ದೃಢೀಕರಣ ಆ್ಯಪ್', 'പ്രാമാണീകരണ ആപ്പ്', 'සත්‍යාපන යෙදුම', 'ପ୍ରମାଣୀକରଣ ଆପ୍', 'အတည်ပြုရေး အက်ပ်', 'កម្មវិធីផ្ទៀងផ្ទាត់', 'ແອັບຢືນຢັນຕົວຕົນ', 'የማረጋገጫ መተግበሪያ', 'баталгаажуулах апп'];
  var MORE_WORDS = ['more', 'menu', 'settings', 'options', 'ещё', 'еще', 'меню', 'настройки', 'параметры', 'більше', 'ще', 'налаштування', 'яшчэ', 'още', 'настройки', 'још', 'више', 'тағы', 'yana', 'más', 'más opciones', 'plus', 'mais', 'mehr', 'meer', 'altro', 'més', 'mai mult', 'mai multe', 'więcej', 'další', 'více', 'viac', 'továbbiak', 'több', 'više', 'več', 'daugiau', 'vairāk', 'rohkem', 'më shumë', 'mer', 'mere', 'lisää', 'meira', 'περισσότερα', 'daha fazla', 'daha çox', 'მეტი', 'ավելին', 'المزيد', 'بیشتر', 'مزید', 'עוד', 'نور', 'আরও', 'অধিক', 'अधिक', 'और', 'थप', 'आणखी', 'વધુ', 'ਹੋਰ', 'மேலும்', 'మరిన్ని', 'ಹೆಚ್ಚು', 'കൂടുതൽ', 'තවත්', 'ଅଧିକ', 'lainnya', 'lagi', 'higit pa', 'xem thêm', 'เพิ่มเติม', 'ပိုမို', 'ច្រើនទៀត', 'ເພີ່ມເຕີມ', 'その他', '더 보기', '更多', 'zaidi', 'meer', 'ተጨማሪ', 'илүү'];
  var LOGOUT_WORDS = ['выйти', 'выход', 'log out', 'logout', 'sign out', 'вийти', 'выйсці', 'изход', 'излизане', 'одјави се', 'одјава', 'шығу', 'chiqish', 'cerrar sesión', 'salir', 'se déconnecter', 'déconnexion', 'sair', 'terminar sessão', 'abmelden', 'uitloggen', 'afmelden', 'esci', 'tanca la sessió', 'deconectează-te', 'deconectare', 'wyloguj się', 'wyloguj', 'odhlásit se', 'odhlásiť sa', 'kijelentkezés', 'odjavi se', 'odjava', 'atsijungti', 'izrakstīties', 'logi välja', 'dil', 'logga ut', 'logg ut', 'log ud', 'kirjaudu ulos', 'skrá út', 'αποσύνδεση', 'çıkış yap', 'çıkış', 'çıxış', 'გამოსვლა', 'դուրս գալ', 'تسجيل الخروج', 'خروج', 'خروج از حساب', 'لاگ آؤٹ', 'لاگ آوٹ', 'התנתק', 'وتل', 'লগ আউট', 'লগআউট', 'लॉग आउट', 'लॉग आउट करें', 'लग आउट', 'लॉग आउट करा', 'લૉગ આઉટ', 'લૉગ આઉટ કરો', 'લોગ આઉટ', 'લોગ આઉટ કરો', 'ਲਾਗ ਆਉਟ', 'வெளியேறு', 'లాగ్ అవుట్', 'ಲಾಗ್ ಔಟ್', 'ലോഗൗട്ട്', 'ඉවත් වන්න', 'ଲଗ୍ ଆଉଟ୍', 'keluar', 'log keluar', 'mag-log out', 'đăng xuất', 'ออกจากระบบ', 'ထွက်မည်', 'ចាកចេញ', 'ອອກຈາກລະບົບ', 'ログアウト', '로그아웃', '登出', '退出登录', '退出登錄', 'ondoka', 'toka', 'teken uit', 'ውጣ', 'гарах'];
  var CANCEL_WORDS = ['отмена', 'cancel', 'скасувати', 'адмена', 'отказ', 'откажи', 'бас тарту', 'bekor qilish', 'cancelar', 'annuler', 'abbrechen', 'annuleren', 'annulla', 'cancel·lar', 'anulează', 'anuluj', 'zrušit', 'zrušiť', 'mégse', 'odustani', 'prekliči', 'atšaukti', 'atcelt', 'tühista', 'anulo', 'avbryt', 'annuller', 'peruuta', 'hætta við', 'ακύρωση', 'iptal', 'ləğv et', 'გაუქმება', 'չեղարկել', 'إلغاء', 'لغو', 'منسوخ', 'ביטול', 'لغوه', 'বাতিল', 'रद्द करें', 'रद्द गर्नुहोस्', 'रद्द करा', 'રદ કરો', 'ਰੱਦ ਕਰੋ', 'ரத்து செய்', 'రద్దు చేయి', 'ರದ್ದುಮಾಡಿ', 'റദ്ദാക്കുക', 'අවලංගු කරන්න', 'বাতিল করুন', 'batal', 'kanselahin', 'hủy', 'ยกเลิก', 'ပယ်ဖျက်မည်', 'បោះបង់', 'ຍົກເລີກ', 'キャンセル', '취소', '取消', 'ghairi', 'kanselleer', 'ሰርዝ', 'цуцлах'];
  var NOT_NOW_WORDS = ['не сейчас', 'not now', 'не зараз', 'не цяпер', 'не сега', 'қазір емес', 'hozir emas', 'ahora no', 'pas maintenant', 'agora não', 'jetzt nicht', 'niet nu', 'non ora', 'ara no', 'nu acum', 'nie teraz', 'teď ne', 'teraz nie', 'most nem', 'ne sada', 'ne zdaj', 'ne dabar', 'ne tagad', 'mitte praegu', 'jo tani', 'inte nu', 'ikke nå', 'ikke nu', 'ei nyt', 'ekki núna', 'όχι τώρα', 'şimdi değil', 'indi yox', 'ახლა არა', 'ոչ հիմա', 'ليس الآن', 'الان نه', 'ابھی نہیں', 'לא עכשיו', 'اوس نه', 'এখন নয়', 'এখন নয়', 'अभी नहीं', 'अहिले होइन', 'आत्ता नाही', 'હમણાં નહીં', 'ਹੁਣ ਨਹੀਂ', 'இப்போது இல்லை', 'ఇప్పుడు కాదు', 'ಈಗ ಬೇಡ', 'ഇപ്പോൾ വേണ്ട', 'දැන් නොවේ', 'lain kali', 'tidak sekarang', 'bukan sekarang', 'hindi ngayon', 'để sau', 'ไม่ใช่ตอนนี้', 'ယခုမဟုတ်', 'មិនមែនឥឡូវទេ', '今はしない', '나중에 하기', '以后再说', '稍後再說', 'si sasa', 'nie nou nie', 'አሁን አይደለም', 'одоо биш'];
  var HUMAN_CHALLENGE_PHRASES = ['подтвердите, что вы — человек', 'подтвердите, что вы - человек', 'подтвердите, что вы человек', 'чтобы использовать свой профиль, подтвердите', 'подтвердите свою личность', 'мы приостановили действие вашего аккаунта', 'confirm you\'re human', 'confirm you’re human', 'confirm you are human', 'confirm your identity', 'help us confirm you own this account', 'we suspended your account', 'підтвердіть, що ви людина', 'ми призупинили дію вашого облікового запису', 'confirma que eres una persona', 'confirma que eres humano', 'suspendimos tu cuenta', 'confirmez que vous êtes humain', 'confirmez que vous êtes une personne', 'nous avons suspendu votre compte', 'confirme que você é humano', 'confirme que é humano', 'suspendemos sua conta', 'suspendemos a tua conta', 'bestätige, dass du ein mensch bist', 'wir haben dein konto gesperrt', 'conferma di essere un essere umano', 'abbiamo sospeso il tuo account', 'bevestig dat je een mens bent', 'we hebben je account opgeschort', 'potwierdź, że jesteś człowiekiem', 'zawiesiliśmy twoje konto', 'insan olduğunu onayla', 'hesabını askıya aldık', 'konfirmasi bahwa anda manusia', 'kami menangguhkan akun anda', 'تأكد من أنك إنسان', 'أكّد أنك إنسان', 'تأكيد أنك شخص حقيقي', 'قم بتأكيد أنك إنسان', 'لقد علقنا حسابك', 'تأكيد هويتك', 'تأیید کنید که انسان هستید', 'ما حساب شما را معلق کردیم', 'تصدیق کریں کہ آپ انسان ہیں', 'ہم نے آپ کا اکاؤنٹ معطل کر دیا ہے', 'אשר שאתה אנושי', 'השעינו את החשבון שלך', 'নিশ্চিত করুন যে আপনি মানুষ', 'আমরা আপনার অ্যাকাউন্ট স্থগিত করেছি', 'पुष्टि करें कि आप इंसान हैं', 'हमने आपका अकाउंट निलंबित कर दिया है', 'xác nhận bạn là người thật', 'chúng tôi đã tạm ngưng tài khoản của bạn', 'ยืนยันว่าคุณเป็นมนุษย์', 'เราได้ระงับบัญชีของคุณ', 'あなたが人間であることを確認', 'アカウントを一時停止しました', '사람인지 확인', '계정이 일시 정지되었습니다', '确认你是真人', '我們已停權你的帳號', '我们已暂停你的账户', '確認你是真人', 'potvrďte, že jste člověk', 'pozastavili jsme váš účet', 'potvrďte, že ste človek', 'confirmă că ești om', 'ți-am suspendat contul', 'επιβεβαιώστε ότι είστε άνθρωπος', 'αναστείλαμε τον λογαριασμό σας', 'bekräfta att du är människa', 'vi har stängt av ditt konto', 'bekreft at du er et menneske', 'vi har suspendert kontoen din', 'bekræft, at du er et menneske', 'vi har suspenderet din konto', 'vahvista, että olet ihminen', 'olemme jäädyttäneet tilisi', 'vahvista henkilöllisyytesi', 'igazold, hogy ember vagy', 'felfüggesztettük a fiókodat', 'sahkan bahawa anda manusia', 'kami telah menggantung akaun anda', 'kumpirmahin na tao ka', 'sinuspinde namin ang iyong account', 'потвърдете, че сте човек', 'спряхме акаунта ви', 'potvrdite da ste čovjek', 'suspendirali smo vaš račun', 'потврдите да сте човек', 'суспендовали смо ваш налог', 'potrdite, da ste človek', 'confirma que ets un humà', 'kinnitage, et olete inimene', 'apstipriniet, ka esat cilvēks', 'patvirtinkite, kad esate žmogus', 'konfirmo që je njeri', 'staðfestu að þú sért manneskja', 'bevestig dat jy \'n mens is', 'thibitisha kuwa wewe ni binadamu', 'адам екеніңізді растаңыз', 'inson ekanligingizni tasdiqlang', 'insan olduğunuzu təsdiqləyin', 'დაადასტურეთ, რომ ადამიანი ხართ', 'հաստատեք, որ մարդ եք', 'तुम्ही माणूस असल्याची पुष्टी करा', 'तपाईं मान्छे हुनुहुन्छ भनी पुष्टि गर्नुहोस्', 'તમે માનવ છો તેની પુષ્ટિ કરો', 'ਪੁਸ਼ਟੀ ਕਰੋ ਕਿ ਤੁਸੀਂ ਇਨਸਾਨ ਹੋ', 'நீங்கள் மனிதர் என்பதை உறுதிப்படுத்தவும்', 'మీరు మనిషేనని నిర్ధారించండి', 'ನೀವು ಮನುಷ್ಯರು ಎಂದು ದೃಢೀಕರಿಸಿ', 'നിങ്ങൾ മനുഷ്യനാണെന്ന് സ്ഥിരീകരിക്കുക', 'ඔබ මිනිසෙකු බව තහවුරු කරන්න', 'ଆପଣ ମଣିଷ ବୋଲି ନିଶ୍ଚିତ କରନ୍ତୁ', 'သင်သည် လူသားဖြစ်ကြောင်း အတည်ပြုပါ', 'បញ្ជាក់ថាអ្នកជាមនុស្ស', 'ຢືນຢັນວ່າທ່ານເປັນມະນຸດ', 'ሰው መሆንዎን ያረጋግጡ', 'та хүн гэдгээ баталгаажуулна уу'];
  var HUMAN_LOGOUT_PREFIXES = ['выйти из аккаунта', 'log out of', 'вийти з облікового запису', 'cerrar sesión de', 'cerrar sesión en', 'se déconnecter de', 'sair de', 'sair da conta', 'von konto abmelden', 'abmelden von', 'esci da', 'uitloggen bij', 'wyloguj się z', 'hesabından çıkış yap', 'keluar dari', 'تسجيل الخروج من', 'خروج از', 'سے لاگ آؤٹ کریں', 'התנתק מ', 'অ্যাকাউন্ট থেকে লগ আউট', 'अकाउंट से लॉग आउट', 'એકાઉન્ટમાંથી લૉગ આઉટ', 'đăng xuất khỏi', 'ออกจากระบบบัญชี', 'ออกจากระบบ', 'からログアウト', '에서 로그아웃', '退出登录', '登出', 'odhlásit se z', 'odhlásiť sa z', 'deconectează-te de la', 'αποσύνδεση από', 'logga ut från', 'logg ut fra', 'log ud af', 'kirjaudu ulos tililtä', 'kirjaudu ulos käyttäjätililtä', 'kijelentkezés innen', 'log keluar daripada', 'mag-log out sa', 'излизане от', 'odjavi se iz', 'одјави се са', 'tanca la sessió de', 'logi välja kontolt', 'izrakstīties no', 'atsijungti nuo', 'dil nga', 'skrá út af', 'teken uit by', 'ondoka kwenye', 'аккаунтынан шығу', 'hisobidan chiqish', 'hesabından çıxış', 'გამოსვლა ანგარიშიდან', 'դուրս գալ հաշվից'];
  var CODE_INPUT_WORDS = ['code', 'код', 'otp', 'confirm', 'verif', 'подтвержд', 'введите', 'código', 'codigo', 'codice', 'kod', 'kode', 'kód', 'kodas', 'kood', 'κωδικός', 'κωδικό', 'رمز', 'کد', 'کوڈ', 'קוד', 'কোড', 'कोड', 'કોડ', 'ਕੋਡ', 'குறியீடு', 'కోడ్', 'ಕೋಡ್', 'കോഡ്', 'කේතය', 'mã', 'รหัส', 'ကုဒ်', 'កូដ', 'ລະຫັດ', 'コード', '코드', '验证码', '驗證碼', 'msimbo', 'ኮድ'];
  var COOKIE_CONSENT_PHRASES = ['allow the use of cookies', 'use of cookies from instagram', 'use of cookies from meta', 'cookies from instagram on this browser', 'cookies and similar technologies', 'allow all cookies', 'allow essential and optional cookies', 'decline optional cookies', 'only allow essential cookies', 'manage cookies', 'cookie settings', 'cookies policy', 'разрешить использование файлов cookie', 'файлы cookie от instagram', 'разрешить все файлы cookie', 'отклонить необязательные файлы cookie', 'использование файлов cookie', 'дозволити використання файлів cookie', 'дозволити всі файли cookie', 'permitir el uso de cookies', 'permitir todas las cookies', 'rechazar cookies opcionales', 'autoriser l\'utilisation des cookies', 'autoriser tous les cookies', 'refuser les cookies optionnels', 'permitir o uso de cookies', 'permitir todos os cookies', 'recusar cookies opcionais', 'verwendung von cookies', 'alle cookies erlauben', 'optionale cookies ablehnen', 'alle akzeptieren', 'consenti l\'uso dei cookie', 'consenti tutti i cookie', 'rifiuta i cookie facoltativi', 'gebruik van cookies toestaan', 'alle cookies toestaan', 'optionele cookies weigeren', 'zezwól na używanie plików cookie', 'zezwól na wszystkie pliki cookie', 'odrzuć opcjonalne pliki cookie', 'çerezlerin kullanımına izin ver', 'tüm çerezlere izin ver', 'isteğe bağlı çerezleri reddet', 'izinkan penggunaan cookie', 'izinkan semua cookie', 'tolak cookie opsional', 'السماح باستخدام ملفات تعريف الارتباط', 'السماح بكل ملفات تعريف الارتباط', 'رفض ملفات تعريف الارتباط الاختيارية', 'اجازه استفاده از کوکی‌ها', 'پذیرش همه کوکی‌ها', 'کوکی‌های اختیاری', 'কুকিজ ব্যবহারের অনুমতি', 'সব কুকিজ অনুমতি দিন', 'ঐচ্ছিক কুকিজ প্রত্যাখ্যান', 'कुकीज़ के उपयोग की अनुमति', 'सभी कुकीज़ की अनुमति दें', 'कुकीज़ स्वीकार करें', 'सभी कुकीज़ स्वीकार करें', 'वैकल्पिक कुकीज़ अस्वीकार करें', 'કુકીઝના ઉપયોગની મંજૂરી', 'બધી કુકીઝને મંજૂરી આપો', 'વૈકલ્પિક કુકીઝ નકારો', 'cho phép sử dụng cookie', 'cho phép tất cả cookie', 'từ chối cookie tùy chọn', 'อนุญาตให้ใช้คุกกี้', 'อนุญาตคุกกี้ทั้งหมด', 'cookieの使用を許可', 'すべてのcookieを許可', 'cookieを許可', 'すべてのcookieを受け入れる', '必須およびオプションのcookieを許可', 'オプションのcookieを拒否', '쿠키 사용 허용', '모든 쿠키 허용', '선택적 쿠키 거부', '允许使用 cookie', '允许所有 cookie', '允許使用 cookie', '允許所有 cookie', 'tillåt alla cookies', 'tillat alle informasjonskapsler', 'tillad alle cookies', 'salli kaikki evästeet', 'povolit všechny soubory cookie', 'povoliť všetky súbory cookie', 'permite toate modulele cookie', 'az összes cookie engedélyezése', 'να επιτρέπονται όλα τα cookie', 'разрешаване на всички бисквитки', 'dopusti sve kolačiće', 'дозволи све колачиће', 'dovoli vse piškotke', 'leisti visus slapukus', 'atļaut visas sīkdatnes', 'luba kõik küpsised'];
  var COOKIE_ACCEPT_BTN_WORDS = ['allow all cookies', 'allow essential and optional cookies', 'accept all cookies', 'accept all', 'allow cookies', 'decline optional cookies', 'only allow essential cookies', 'разрешить все файлы cookie', 'разрешить все cookie', 'принять все', 'разрешить необходимые и необязательные файлы cookie', 'отклонить необязательные файлы cookie', 'разрешить только необходимые файлы cookie', 'дозволити всі файли cookie', 'прийняти всі', 'відхилити необов’язкові файли cookie', 'permitir todas las cookies', 'aceptar todas', 'aceptar todas las cookies', 'rechazar cookies opcionales', 'autoriser tous les cookies', 'tout accepter', 'accepter tous les cookies', 'refuser les cookies optionnels', 'permitir todos os cookies', 'aceitar todos', 'aceitar todos os cookies', 'recusar cookies opcionais', 'alle cookies erlauben', 'alle cookies akzeptieren', 'alle akzeptieren', 'optionale cookies ablehnen', 'consenti tutti i cookie', 'accetta tutti i cookie', 'accetta tutto', 'rifiuta i cookie facoltativi', 'alle cookies toestaan', 'alle cookies accepteren', 'alles accepteren', 'optionele cookies weigeren', 'zezwól na wszystkie pliki cookie', 'zaakceptuj wszystkie', 'odrzuć opcjonalne pliki cookie', 'tüm çerezlere izin ver', 'tümünü kabul et', 'isteğe bağlı çerezleri reddet', 'izinkan semua cookie', 'terima semua', 'tolak cookie opsional', 'السماح بكل ملفات تعريف الارتباط', 'قبول الكل', 'رفض ملفات تعريف الارتباط الاختيارية', 'پذیرش همه کوکی‌ها', 'پذیرش همه', 'সব কুকিজ অনুমতি দিন', 'সব কুকি অনুমোদন করুন', 'সব গ্রহণ করুন', 'सभी कुकीज़ की अनुमति दें', 'सभी कुकीज़ स्वीकार करें', 'कुकीज़ की अनुमति दें', 'सभी स्वीकार करें', 'वैकल्पिक कुकीज़ अस्वीकार करें', 'બધી કુકીઝને મંજૂરી આપો', 'બધા સ્વીકારો', 'વૈકલ્પિક કુકીઝ નકારો', 'cho phép tất cả cookie', 'chấp nhận tất cả', 'từ chối cookie tùy chọn', 'อนุญาตคุกกี้ทั้งหมด', 'ยอมรับทั้งหมด', 'すべてのcookieを許可', 'すべてのcookieを受け入れる', 'cookieを許可', '必須およびオプションのcookieを許可', 'すべて許可', 'すべて同意', 'オプションのcookieを拒否', '모든 쿠키 허용', '모두 허용', '선택적 쿠키 거부', '允许所有 cookie', '全部允许', '全部接受', '允許所有 cookie', '全部允許', 'tillåt alla cookies', 'tillat alle informasjonskapsler', 'tillad alle cookies', 'salli kaikki evästeet', 'povolit všechny soubory cookie', 'povoliť všetky súbory cookie', 'permite toate modulele cookie', 'az összes cookie engedélyezése', 'να επιτρέπονται όλα τα cookie', 'разрешаване на всички бисквитки', 'dopusti sve kolačiće', 'дозволи све колачиће', 'dovoli vse piškotke', 'leisti visus slapukus', 'atļaut visas sīkdatnes', 'luba kõik küpsised'];
  var REVEAL_KEY_WORDS = ['can\'t scan it', 'can’t scan it', 'cant scan it', 'can\'t scan', 'can’t scan', 'set up manually', 'setup manually', 'enter setup key', 'show key', 'view key', 'copy key', 'не удается отсканировать', 'не удаётся отсканировать', 'настроить вручную', 'показать ключ', 'no puedes escanear', 'configurar manualmente', 'vous ne pouvez pas scanner', 'configurer manuellement', 'não consegue ler', 'configurar manualmente', 'kannst du nicht scannen', 'manuell einrichten', 'taranamıyor', 'manuel olarak kur', 'لا يمكنك المسح', 'الإعداد يدويًا', 'স্ক্যান করতে পারছেন না', 'स्कैन नहीं कर सकते', 'मैन्युअल रूप से सेट अप करें', 'कुंजी दिखाएँ', 'સ્કેન કરી શકતા નથી', 'મેન્યુઅલી સેટ અપ કરો', 'કી બતાવો', 'スキャンできない', 'スキャンできません', '手動で設定', '手動でセットアップ', 'キーを表示', '스캔할 수 없나요', '수동으로 설정', '无法扫描', '手動設定'];
  var CAPTCHA_CONFIRM_MODAL_PHRASES = ['help us confirm it\'s you', 'help us confirm it’s you', 'help us confirm that it\'s you', 'help us confirm that it’s you', 'complete the confirmation step', 'in order to continue', 'recaptcha enterprise', 'i\'m not a robot', 'i’m not a robot', 'im not a robot', 'помогите нам подтвердить, что это вы', 'помогите подтвердить, что это вы', 'подтвердите, что это вы', 'выполните шаг подтверждения', 'чтобы продолжить', 'я не робот', 'допоможіть нам підтвердити, що це ви', 'виконайте крок підтвердження', 'щоб продовжити', 'дапамажыце нам пацвердзіць, што гэта вы', 'я не робат', 'ayúdanos a confirmar que eres tú', 'completa el paso de confirmación', 'para continuar', 'no soy un robot', 'aidez-nous à confirmer que c\'est vous', 'aidez-nous à confirmer qu\'il s\'agit bien de vous', 'étape de confirmation', 'je ne suis pas un robot', 'ajude-nos a confirmar que é você', 'ajude-nos a confirmar que se trata de si', 'etapa de confirmação', 'não sou um robô', 'hilf uns zu bestätigen, dass du es bist', 'bestätigungsschritt', 'ich bin kein roboter', 'aiutaci a confermare che sei tu', 'passaggio di conferma', 'non sono un robot', 'help ons te bevestigen dat jij het bent', 'bevestigingsstap', 'ik ben geen robot', 'pomóż nam potwierdzić, że to ty', 'krok potwierdzenia', 'nie jestem robotem', 'bunun sen olduğunu onaylamamıza yardımcı ol', 'bu kişinin sen olduğunu doğrulamamıza yardımcı ol', 'doğrulama adımını tamamla', 'ben robot değilim', 'bantu kami mengonfirmasi bahwa ini anda', 'langkah konfirmasi', 'saya bukan robot', 'bantu kami mengesahkan bahawa ini anda', 'saya bukan robot', 'ساعدنا في تأكيد أنك أنت', 'ساعدنا على تأكيد أنك أنت', 'أكمل خطوة التأكيد', 'أنا لست برنامج روبوت', 'لست برنامج روبوت', 'به ما کمک کنید تأیید کنیم شما هستید', 'مرحله تأیید را تکمیل کنید', 'من ربات نیستم', 'ہماری یہ تصدیق کرنے میں مدد کریں کہ یہ آپ ہیں', 'تصدیقی مرحلہ مکمل کریں', 'میں روبوٹ نہیں ہوں', 'עזור לנו לאשר שזה אתה', 'עזור לנו לאמת שזה אתה', 'אני לא רובוט', 'এটা যে আপনি তা নিশ্চিত করতে আমাদের সাহায্য করুন', 'এটি যে আপনিই তা নিশ্চিত করতে সাহায্য করুন', 'নিশ্চিতকরণ ধাপটি সম্পূর্ণ করুন', 'আমি রোবট নই', 'यह पुष्टि करने में हमारी मदद करें कि यह आप हैं', 'पुष्टिकरण चरण पूरा करें', 'मैं रोबोट नहीं हूँ', 'giúp chúng tôi xác nhận đây là bạn', 'hoàn tất bước xác nhận', 'tôi không phải là người máy', 'ช่วยเรายืนยันว่าเป็นคุณ', 'ดำเนินการยืนยัน', 'ฉันไม่ใช่โปรแกรมอัตโนมัติ', 'ฉันไม่ใช่หุ่นยนต์', 'ご本人であることを確認するため', '本人確認にご協力ください', '確認ステップを完了', '私はロボットではありません', '본인인지 확인할 수 있도록 도와주세요', '확인 단계를 완료하세요', '로봇이 아닙니다', '帮助我们确认是你本人', '完成确认步骤', '我不是机器人', '協助我們確認這是你本人', '完成確認步驟', '我不是機器人', 'pomozte nám potvrdit, že jste to vy', 'nejsem robot', 'pomôžte nám potvrdiť, že ste to vy', 'nie som robot', 'ajută-ne să confirmăm că ești tu', 'nu sunt robot', 'segíts megerősíteni, hogy te vagy az', 'nem vagyok robot', 'βοηθήστε μας να επιβεβαιώσουμε ότι είστε εσείς', 'δεν είμαι ρομπότ', 'hjälp oss att bekräfta att det är du', 'jag är inte en robot', 'hjelp oss å bekrefte at det er deg', 'jeg er ikke en robot', 'hjælp os med at bekræfte, at det er dig', 'jeg er ikke en robot', 'auta meitä vahvistamaan, että kyseessä olet sinä', 'en ole robotti', 'помогнете ни да потвърдим, че сте вие', 'не съм робот', 'pomozite nam potvrditi da ste to vi', 'nisam robot', 'помозите нам да потврдимо да сте то ви', 'нисам робот', 'pomagajte nam potrditi, da ste to vi', 'nisem robot', 'ajuda\'ns a confirmar que ets tu', 'no soc un robot', 'aidake meil kinnitada, et see olete teie', 'ma ei ole robot', 'palīdziet mums apstiprināt, ka tas esat jūs', 'neesmu robots', 'padėkite mums patvirtinti, kad tai jūs', 'nesu robotas', 'na ndihmo të konfirmojmë se je ti', 'hjálpaðu okkur að staðfesta að þetta sért þú', 'help ons om te bevestig dat dit jy is', 'tusaidie kuthibitisha kuwa ni wewe', 'бұл сіз екеніңізді растауға көмектесіңіз', 'bu siz ekanligingizni tasdiqlashga yordam bering', 'bunun sən olduğunu təsdiqləməyimizə kömək et', 'დაგვეხმარეთ დადასტურებაში, რომ ეს თქვენ ხართ', 'օգնեք մեզ հաստատել, որ դա դուք եք', 'हे तुम्हीच आहात याची पुष्टी करण्यात आम्हाला मदत करा', 'यो तपाईं नै हुनुहुन्छ भनी पुष्टि गर्न हामीलाई मद्दत गर्नुहोस्', 'આ તમે જ છો તેની પુષ્ટિ કરવામાં અમારી મદદ કરો', 'ਇਹ ਪੁਸ਼ਟੀ ਕਰਨ ਵਿੱਚ ਸਾਡੀ ਮਦਦ ਕਰੋ ਕਿ ਇਹ ਤੁਸੀਂ ਹੋ', 'இது நீங்கள் தான் என்பதை உறுதிப்படுத்த உதவவும்', 'ఇది మీరే అని నిర్ధారించడంలో మాకు సహాయపడండి', 'ಇದು ನೀವೇ ಎಂದು ದೃಢೀಕರಿಸಲು ನಮಗೆ ಸಹಾಯ ಮಾಡಿ', 'ഇത് നിങ്ങളാണെന്ന് സ്ഥിരീകരിക്കാൻ ഞങ്ങളെ സഹായിക്കൂ', 'මෙය ඔබම බව තහවුරු කිරීමට අපට උදව් කරන්න', 'ଏହା ଆପଣ ବୋଲି ନିଶ୍ଚିତ କରିବାରେ ଆମକୁ ସାହାଯ୍ୟ କରନ୍ତୁ', 'tulungan kaming kumpirmahin na ikaw ito', 'hindi ako robot', 'သင်ဖြစ်ကြောင်း အတည်ပြုရန် ကူညီပါ', 'ជួយយើងបញ្ជាក់ថាជាអ្នក', 'ຊ່ວຍພວກເຮົາຢືນຢັນວ່າແມ່ນທ່ານ', 'እርስዎ መሆንዎን እንድናረጋግጥ ያግዙን', 'та мөн гэдгийг баталгаажуулахад тусална уу'];
  var SIGNUP_LINK_WORDS = ['sign up', 'signup', 'create new account', 'create account', 'create an account', 'зарегистрироваться', 'создать новый аккаунт', 'создать аккаунт', 'rekisteröidy', 'luo uusi tili', 'luo tili', '登録する', '登録', '新規登録', 'サインアップ', 'アカウント登録', 'アカウント作成', 'アカウントを作成', '新しいアカウントを作成', '新しいアカウントを作成する', 'アカウント新規登録', '新規アカウントを作成', 'সাইন আপ করুন', 'সাইন আপ', 'নিবন্ধন করুন', 'নতুন অ্যাকাউন্ট তৈরি করুন', 'অ্যাকাউন্ট তৈরি করুন', 'التسجيل', 'سجّل', 'سجل', 'إنشاء حساب جديد', 'إنشاء حساب', 'تسجيل حساب جديد', 'regístrate', 'registrarte', 'registrarse', 'crear cuenta nueva', 'crear una cuenta', 'inscrivez-vous', 's\'inscrire', 's’inscrire', 'créer un nouveau compte', 'créer un compte', 'registrieren', 'neues konto erstellen', 'konto erstellen', 'cadastre-se', 'cadastrar-se', 'cadastrar', 'registar', 'criar nova conta', 'criar uma conta', '가입하기', '회원가입', '새 계정 만들기', '계정 만들기', '注册', '创建新账户', '创建新账号', '注册新账号', '注册新账户', '新建账户', '註冊', '建立新帳號', '建立帳號', '建立新帳戶', '註冊新帳號', '開立新帳號', 'साइन अप करें', 'साइन अप', 'नया अकाउंट बनाएँ', 'नया अकाउंट बनाएं', 'अकाउंट बनाएँ', 'अकाउंट बनाएं', 'नया खाता बनाएँ', 'नया खाता बनाएं', 'खाता बनाएँ', 'खाता बनाएं', 'रजिस्टर करें', 'kaydol', 'kayıt ol', 'yeni hesap oluştur', 'hesap oluştur', 'daftar', 'buat akun baru', 'buat akun', 'cipta akaun baharu', 'buat akaun baharu', 'đăng ký', 'tạo tài khoản mới', 'tạo tài khoản', 'สมัครใช้งาน', 'ลงทะเบียน', 'สร้างบัญชีใหม่', 'iscriviti', 'crea un nuovo account', 'crea nuovo account', 'crea account', 'registreren', 'nieuw account maken', 'account aanmaken', 'zarejestruj się', 'utwórz nowe konto', 'załóż konto', 'зареєструватися', 'створити новий обліковий запис', 'створити обліковий запис', 'سائن اپ کریں', 'سائن اپ', 'نیا اکاؤنٹ بنائیں', 'mag-sign up', 'gumawa ng bagong account', 'gumawa ng account', 'ثبت‌نام', 'ثبت نام', 'ایجاد حساب جدید', 'ساخت حساب جدید', 'הירשם', 'הירשמו', 'הרשמה', 'צור חשבון חדש', 'פתיחת חשבון חדש', 'registrera dig', 'skapa nytt konto', 'skapa konto', 'registrer deg', 'opprett ny konto', 'lag ny konto', 'opret dig', 'tilmeld dig', 'opret ny konto', 'înscrie-te', 'înregistrează-te', 'creează un cont nou', 'creează cont', 'zaregistrujte se', 'zaregistrovat se', 'vytvořit nový účet', 'zaregistrujte sa', 'registrovať sa', 'vytvoriť nový účet', 'regisztráció', 'regisztrálok', 'új fiók létrehozása', 'fiók létrehozása', 'εγγραφείτε', 'εγγραφή', 'δημιουργία νέου λογαριασμού', 'δημιουργία λογαριασμού', 'registreer', 'skep nuwe rekening', 'skep \'n rekening', 'регистрирайте се', 'регистрация', 'създаване на нов акаунт', 'registriraj se', 'registrirajte se', 'stvori novi račun', 'napravi novi račun', 'ustvari nov račun', 'региструј се', 'региструјте се', 'направи нови налог', 'креирај налог', 'સાઇન અપ કરો', 'સાઇન અપ', 'નવું એકાઉન્ટ બનાવો', 'નવું ખાતું બનાવો', 'એકાઉન્ટ બનાવો', 'નોંધણી કરો', 'ಸೈನ್ ಅಪ್ ಮಾಡಿ', 'ಸೈನ್ ಅಪ್', 'ಹೊಸ ಖಾತೆಯನ್ನು ರಚಿಸಿ', 'സൈൻ അപ്പ് ചെയ്യുക', 'സൈൻ അപ്പ്', 'പുതിയ അക്കൗണ്ട് സൃഷ്‌ടിക്കുക', 'साइन अप करा', 'नवीन खाते तयार करा', 'साइन अप गर्नुहोस्', 'नयाँ खाता सिर्जना गर्नुहोस्', 'ਸਾਈਨ ਅੱਪ ਕਰੋ', 'ਸਾਈਨ ਅੱਪ', 'ਨਵਾਂ ਖਾਤਾ ਬਣਾਓ', 'ਨਵਾਂ ਅਕਾਊਂਟ ਬਣਾਓ', 'ਅਕਾਊਂਟ ਬਣਾਓ', 'பதிவு செய்க', 'பதிவு செய்', 'புதிய கணக்கை உருவாக்கவும்', 'సైన్ అప్ చేయండి', 'సైన్ అప్', 'కొత్త ఖాతాను సృష్టించండి', 'ලියාපදිංචි වන්න', 'නව ගිණුමක් සාදන්න', 'ସାଇନ୍ ଅପ୍ କରନ୍ତୁ', 'ସାଇନ୍ ଅପ୍', 'ନୂଆ ଆକାଉଣ୍ଟ ତିଆରି କରନ୍ତୁ', 'regjistrohu', 'krijo llogari të re', 'գրանցվել', 'ստեղծել նոր հաշիվ', 'qeydiyyatdan keç', 'yeni hesab yarat', 'зарэгістравацца', 'стварыць новы акаўнт', 'registruj se', 'kreiraj novi račun', 'စာရင်းသွင်းမည်', 'အကောင့်အသစ်ဖွင့်မည်', 'registra\'t', 'registra’t', 'crea un compte nou', 'registreeru', 'loo uus konto', 'რეგისტრაცია', 'ახალი ანგარიშის შექმნა', 'skrá sig', 'búa til nýjan reikning', 'тіркелу', 'жаңа тіркелгі жасау', 'ចុះឈ្មោះ', 'បង្កើតគណនីថ្មី', 'ລົງທະບຽນ', 'ສ້າງບັນຊີໃໝ່', 'reģistrēties', 'izveidot jaunu kontu', 'registruotis', 'sukurti naują paskyrą', 'бүртгүүлэх', 'шинэ бүртгэл үүсгэх', 'نوم لیکنه وکړئ', 'نوی حساب جوړ کړئ', 'jisajili', 'fungua akaunti mpya', 'ro‘yxatdan o‘tish', 'ro\'yxatdan o\'tish', 'yangi hisob yaratish', 'ቅያር', 'አዲስ መለያ ፍጠር', 'ይመዝገቡ'];
  var USE_OTHER_PROFILE_WORDS = [
    'use another profile', 'usar otro perfil', 'utiliser un autre profil', 'anderes profil verwenden',
    'usar outro perfil', 'usa un altro profilo', 'दूसरी प्रोफ़ाइल', 'किसी दूसरे प्रोफ़ाइल', 'अन्य प्रोफ़ाइल',
    'અન્ય પ્રોફાઇલ', '別のプロフィール', '別のアカウント', '使用其他个人主页', '使用其他個人檔案',
    'অন্য প্রোফাইল', 'другой профиль', 'інший профіль', 'استخدام ملف شخصي آخر'
  ];
  var SUPPORTED_LANG_CODES = ["en","ru","uk","be","bg","sr","kk","uz","es","pt","fr","de","it","nl","ca","ro","pl","cs","sk","hu","hr","sl","lt","lv","et","sq","sv","nb","no","nn","da","fi","is","el","tr","az","ka","hy","ar","fa","ur","he","iw","ps","bn","hi","ne","mr","gu","pa","ta","te","kn","ml","si","or","id","in","ms","tl","fil","vi","th","my","km","lo","ja","ko","zh","sw","af","am","mn"];

  var WX_LANG_POPUP_ID = 'wx-lang-unsupported-popup';
  var WX_LAST_LANG_KEY = '__wx_last_ig_lang';

  function wxNormalizeLangTag(raw) {
    var s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto' || s === 'und' || s === 'null' || s === 'undefined') return '';
    return /^[a-z]{2,3}(-[a-z0-9]{2,4})?$/.test(s) ? s : '';
  }

  function wxGetLangBase(raw) {
    var tag = wxNormalizeLangTag(raw);
    if (!tag) return '';
    return tag.split('-')[0];
  }

  function detectCurrentPageLang() {
    var raw = '';
    var label = '';
    try {
      var qs = new URLSearchParams(location.search || '');
      var hl = wxNormalizeLangTag(qs.get('hl'));
      if (hl) raw = hl;
    } catch (e) {}
    try {
      var sel = document.querySelector('footer select, select[aria-label*="Language" i], select[aria-label*="ভাষা"]');
      if (sel) {
        var opt = sel.options && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
        if (opt && opt.textContent) label = String(opt.textContent).trim();
        if (!raw && sel.value) raw = wxNormalizeLangTag(sel.value);
      }
    } catch (e) {}
    if (!raw) {
      try {
        raw = wxNormalizeLangTag(document.documentElement && document.documentElement.lang);
      } catch (e) {}
    }
    if (raw) {
      try { sessionStorage.setItem(WX_LAST_LANG_KEY, raw); } catch (e) {}
      try {
        if (window.WXAndroid && typeof window.WXAndroid.setActiveInstagramLang === 'function') {
          window.WXAndroid.setActiveInstagramLang(raw);
        }
      } catch (e) {}
    } else {
      try { raw = wxNormalizeLangTag(sessionStorage.getItem(WX_LAST_LANG_KEY) || ''); } catch (e) {}
    }
    return { raw: raw, base: wxGetLangBase(raw), label: label || raw };
  }

  function isSupportedPageLanguage(rawLang) {
    var base = wxGetLangBase(rawLang);
    if (!base) return true;
    return SUPPORTED_LANG_CODES.indexOf(base) !== -1;
  }

  function wxBuildInstagramUrlPreservingLang(targetUrl) {
    var urlStr = String(targetUrl || '');
    if (!urlStr || urlStr.toLowerCase().indexOf('instagram.com') === -1) return urlStr;
    try {
      var info = detectCurrentPageLang();
      if (!info.raw) return urlStr;
      var u = new URL(urlStr, location.origin);
      if (!u.searchParams.get('hl')) {
        u.searchParams.set('hl', info.raw);
      }
      return u.toString();
    } catch (e) {
      return urlStr;
    }
  }

  function hideLanguageNotSupportedPopup() {
    try {
      var el = document.getElementById(WX_LANG_POPUP_ID);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (e) {}
  }

  function showLanguageNotSupportedPopup(langLabel) {
    try {
      if (!document.body) return;
      var existing = document.getElementById(WX_LANG_POPUP_ID);
      var displayLang = String(langLabel || '').trim();
      var detailText = displayLang
        ? 'Current language (' + displayLang + ') is not supported. Please switch to a supported language.'
        : 'Current browser language is not supported. Please switch to a supported language.';
      if (existing) {
        var msgNode = existing.querySelector('[data-wx-lang-msg="1"]');
        if (msgNode) msgNode.textContent = detailText;
        return;
      }
      var box = document.createElement('div');
      box.id = WX_LANG_POPUP_ID;
      box.setAttribute('role', 'alert');
      box.style.cssText =
        'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;' +
        'display:flex;align-items:center;gap:12px;max-width:92vw;min-width:260px;' +
        'padding:12px 16px;border-radius:12px;background:#0f172a;color:#f8fafc;' +
        'border:1.5px solid #f59e0b;box-shadow:0 12px 32px rgba(15,23,42,0.45);' +
        'font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;';
      var icon = document.createElement('span');
      icon.textContent = '⚠️';
      icon.style.cssText = 'font-size:18px;line-height:1;flex-shrink:0;';
      var body = document.createElement('div');
      body.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;';
      var title = document.createElement('div');
      title.textContent = 'Language Not Supported';
      title.style.cssText = 'font-size:13px;font-weight:700;color:#fbbf24;letter-spacing:0.01em;';
      var desc = document.createElement('div');
      desc.setAttribute('data-wx-lang-msg', '1');
      desc.textContent = detailText;
      desc.style.cssText = 'font-size:11.5px;color:#e2e8f0;line-height:1.35;';
      body.appendChild(title);
      body.appendChild(desc);
      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = '✕';
      closeBtn.setAttribute('aria-label', 'Close');
      closeBtn.style.cssText =
        'background:transparent;border:none;color:#94a3b8;font-size:14px;font-weight:700;' +
        'cursor:pointer;padding:2px 6px;line-height:1;flex-shrink:0;';
      closeBtn.onclick = function () { hideLanguageNotSupportedPopup(); };
      box.appendChild(icon);
      box.appendChild(body);
      box.appendChild(closeBtn);
      document.body.appendChild(box);
    } catch (e) {}
  }

  function checkPageLanguageSupportedOrWarn(stopIfUnsupported) {
    var info = detectCurrentPageLang();
    if (info.base && !isSupportedPageLanguage(info.raw)) {
      showLanguageNotSupportedPopup(info.label || info.raw);
      if (stopIfUnsupported) {
        stopAutomation('Language Not Supported (' + (info.label || info.raw) + ')');
      }
      return false;
    }
    hideLanguageNotSupportedPopup();
    return true;
  }

  try {
    document.addEventListener('change', function (ev) {
      var t = ev && ev.target;
      if (t && t.tagName === 'SELECT') {
        setTimeout(function () { checkPageLanguageSupportedOrWarn(false); }, 120);
      }
    }, true);
  } catch (e) {}

  function fieldText(el) {
    var parts = [];
    try {
      if (el.getAttribute) {
        parts.push(el.getAttribute('aria-label') || '');
        parts.push(el.getAttribute('placeholder') || '');
        parts.push(el.name || '');
        parts.push(el.id || '');
        var lby = el.getAttribute('aria-labelledby');
        if (lby) {
          lby.split(/s+/).forEach(function (lid) {
            var le = lid ? document.getElementById(lid) : null;
            if (le && le.textContent) parts.push(le.textContent);
          });
        }
      }
      if (el.labels) { for (var i = 0; i < el.labels.length; i++) parts.push(el.labels[i].textContent || ''); }
      var prev = el.previousElementSibling;
      if (prev && !prev.querySelector('input, textarea, select') && String(prev.textContent || '').trim().length <= 48) parts.push(prev.textContent || '');
      var anc = el.parentElement;
      for (var d = 0; d < 4 && anc; d++) {
        if (anc.closest && anc.closest('#ig-autofill-panel, #igaf-fab')) break;
        if (anc.tagName === 'FORM' || anc.querySelectorAll('input:not([type="hidden"]), textarea').length > 1) break;
        var tAnc = String(anc.textContent || '').trim();
        if (tAnc && tAnc.length <= 72) parts.push(tAnc);
        anc = anc.parentElement;
      }
    } catch (e) {}
    return parts.join(' ').toLowerCase();
  }

  function findByLabel(list, words, used) {
    for (var i = 0; i < list.length; i++) {
      if (used && used.indexOf(list[i]) !== -1) continue;
      var txt = fieldText(list[i]);
      for (var j = 0; j < words.length; j++) {
        if (words[j] && txt.indexOf(words[j]) !== -1) return list[i];
      }
    }
    return null;
  }

  function visualOrder(list) {
    var withRect = list.filter(function (el) {
      try { var r = el.getBoundingClientRect(); return r && (r.top !== 0 || r.height !== 0); } catch (e) { return false; }
    });
    if (withRect.length === list.length && list.length > 1) {
      return list.slice().sort(function (a, b) {
        var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        if (Math.abs(ra.top - rb.top) > 5) return ra.top - rb.top;
        return ra.left - rb.left;
      });
    }
    return list;
  }

  function ownText(el) {
    var t = '';
    try {
      for (var i = 0; i < el.childNodes.length; i++) {
        var n = el.childNodes[i];
        if (n.nodeType === 3) t += n.textContent || '';
      }
      if (!t.trim() && el.children.length === 0) t = el.textContent || '';
    } catch (e) {}
    return String(t || '').trim().toLowerCase();
  }

  // Exact v2.5.0 on-screen label matcher with optional exclude list so Username can NEVER pick Name/Email
  function inputUnderLabel(words, exclude) {
    var cands = [];
    var all = document.querySelectorAll('label, span, div, h1, h2, h3, p');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab')) continue;
      var t = ownText(el);
      if (!t) continue;
      for (var j = 0; j < words.length; j++) {
        if (t.indexOf(words[j]) !== -1) { cands.push({ el: el, word: words[j], len: t.length }); break; }
      }
    }
    if (!cands.length) return null;
    cands.sort(function (a, b) { return a.len - b.len; });
    for (var k = 0; k < cands.length; k++) {
      var node = cands[k].el;
      for (var up = 0; up < 5 && node; up++) {
        node = node.parentElement;
        if (!node || node === document.body || node === document.documentElement) break;
        var ins = node.querySelectorAll('input');
        var vis = [];
        for (var q = 0; q < ins.length; q++) {
          var inp = ins[q];
          if (inp.closest && inp.closest('#ig-autofill-panel, #igaf-fab')) continue;
          var ty = (inp.type || '').toLowerCase();
          if (ty === 'hidden' || ty === 'checkbox' || ty === 'radio' || ty === 'submit' || ty === 'button' || ty === 'file') continue;
          try {
            var cs = window.getComputedStyle ? window.getComputedStyle(inp) : null;
            if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) continue;
          } catch (e) {}
          vis.push(inp);
        }
        if (vis.length === 1) {
          if (!exclude || exclude.indexOf(vis[0]) === -1) return vis[0];
          break;
        }
        if (vis.length > 1) {
          var lbl = cands[k].el;
          for (var m = 0; m < vis.length; m++) {
            if (exclude && exclude.indexOf(vis[m]) !== -1) continue;
            if (lbl.compareDocumentPosition && (lbl.compareDocumentPosition(vis[m]) & 4) !== 0) return vis[m];
          }
          break;
        }
      }
    }
    return null;
  }

  function findSignupSendButton(form, usernameEl) {
    // Use the lowest visible non-hidden input as the positional anchor (fallback to -99999 so off-screen/scrolled buttons still match!)
    var minTop = -99999;
    try {
      if (usernameEl && usernameEl.getBoundingClientRect) {
        var ur = usernameEl.getBoundingClientRect();
        if (ur && ur.height > 0) minTop = ur.bottom - 14;
      }
    } catch (e) {}
    var rawBtns = Array.prototype.slice.call(
      document.querySelectorAll('button, [role="button"], input[type="submit"]')
    ).filter(function (el) {
      if (!visibleFast(el)) return false;
      if (el.closest && el.closest('header, nav, footer')) return false;
      var t = String(el.textContent || el.value || '').trim().toLowerCase();
      if (t && t.indexOf('facebook') !== -1) return false;
      if (t && EXCLUDE_SECONDARY_WORDS.some(function (w) { return w && t.indexOf(w) !== -1; })) return false;
      var r = el.getBoundingClientRect();
      return r.width >= 85 && r.height >= 24;
    });

    var allBtns = rawBtns.filter(function (el) {
      return el.getBoundingClientRect().top >= minTop;
    });
    if (!allBtns.length) allBtns = rawBtns;

    // Sort strictly top-to-bottom so Submit ALWAYS beats secondary buttons ("I already have an account") below it in EVERY language!
    allBtns.sort(function (a, b) {
      return a.getBoundingClientRect().top - b.getBoundingClientRect().top;
    });

    for (var i = 0; i < allBtns.length; i++) {
      var tExact = String(allBtns[i].textContent || allBtns[i].value || '').trim().toLowerCase();
      if (SEND_SUBMIT_WORDS.indexOf(tExact) !== -1) return allBtns[i];
    }
    if (form && form.querySelector) {
      var s1 = form.querySelector('button[type="submit"], input[type="submit"]');
      if (s1 && visibleFast(s1)) return s1;
    }
    var s2 = document.querySelector('form button[type="submit"], form input[type="submit"]');
    if (s2 && visibleFast(s2)) return s2;

    var blueBtns = allBtns.filter(function (b) { return b.getBoundingClientRect().width >= 120 && isPrimaryBlueButton(b); });
    if (blueBtns.length) return blueBtns[0];

    for (var j = 0; j < allBtns.length; j++) {
      var tSub = String(allBtns[j].textContent || allBtns[j].value || '').trim().toLowerCase();
      if (tSub.length <= 42 && (SEND_SUBMIT_WORDS.some(function (w) { return tSub.indexOf(w) !== -1; }) || CONTINUE_NEXT_WORDS.some(function (w) { return tSub === w || tSub.indexOf(w) !== -1; }))) return allBtns[j];
    }
    var wideBtns = allBtns.filter(function (b) { return b.getBoundingClientRect().width >= 130; });
    return wideBtns.length ? wideBtns[0] : (allBtns.length ? allBtns[0] : null);
  }

  function isUsernameInput(el) {
    if (!el) return false;
    var attr = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('autocomplete') || '')).toLowerCase();
    if (attr.indexOf('username') !== -1 || attr.indexOf('user_name') !== -1) return true;
    var txt = fieldText(el);
    return USERNAME_WORDS.some(function (w) { return w && txt.indexOf(w) !== -1; });
  }

  function isFullNameInput(el) {
    if (!el) return false;
    var attr = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('autocomplete') || '')).toLowerCase();
    if (attr.indexOf('fullname') !== -1 || attr === 'name' || attr.indexOf('full_name') !== -1) return true;
    var txt = fieldText(el);
    if (USERNAME_WORDS.some(function (w) { return w && txt.indexOf(w) !== -1; })) return false;
    return FULLNAME_WORDS.some(function (w) { return w && txt.indexOf(w) !== -1; });
  }

  // Exact v2.5.0 label-first field detection + Meta Unified positional fallback (Email -> Password -> DOB -> Name -> Username)
  function findFields() {
    var inputs = visibleInputs();
    var textInputs = inputs.filter(function (el) {
      var t = (el.type || '').toLowerCase();
      return t === 'text' || t === 'email' || t === 'tel' || t === '';
    });
    var password = document.querySelector('input[type="password"]') || findByAttr(inputs, ['password']);
    var used = [];
    function take(el) { if (el && used.indexOf(el) === -1) used.push(el); return el; }

    // 1) Email: on-screen label first, then attr/type
    var email =
      inputUnderLabel(EMAIL_WORDS) ||
      findByAttr(textInputs, ['emailorphone', 'email', 'contact_point']) ||
      findByLabel(textInputs, EMAIL_WORDS, used) ||
      textInputs.filter(function (el) { return (el.type || '').toLowerCase() === 'email'; })[0] ||
      null;
    take(email);

    // 2) Full Name ("નામ" / "नाम" / "お名前" / "Название"): detect FIRST to strictly EXCLUDE Username inputs!
    var fullNameExclude = used.concat(textInputs.filter(isUsernameInput));
    var fullName =
      inputUnderLabel(FULLNAME_WORDS, fullNameExclude) ||
      findByAttr(textInputs.filter(function (el) { return used.indexOf(el) === -1; }), ['fullname', 'full_name']) ||
      findByLabel(textInputs.filter(function (el) { return fullNameExclude.indexOf(el) === -1; }), FULLNAME_WORDS, fullNameExclude) ||
      null;
    take(fullName);

    // 3) Username: on-screen label first, then attr, then fieldText
    var remaining = textInputs.filter(function (el) { return used.indexOf(el) === -1; });
    var username =
      inputUnderLabel(USERNAME_WORDS, used) ||
      findByAttr(remaining, ['username', 'user_name', 'login']) ||
      findByLabel(remaining, USERNAME_WORDS, used) ||
      null;
    take(username);

    // 4) Positional fallback across Meta Unified (Email -> Password -> DOB -> Name -> Username) & Classic layouts
    var vAll = visualOrder(textInputs);
    if (!email && vAll.length >= 2) {
      for (var ei = 0; ei < vAll.length; ei++) {
        if (used.indexOf(vAll[ei]) === -1) { email = vAll[ei]; break; }
      }
      take(email);
    }
    var remVisual = vAll.filter(function (el) { return used.indexOf(el) === -1; });
    if (password && remVisual.length) {
      var pwTop = password.getBoundingClientRect ? password.getBoundingClientRect().top : 0;
      var abovePw = remVisual.filter(function (el) {
        var top = el.getBoundingClientRect ? el.getBoundingClientRect().top : 0;
        return pwTop > 0 ? top < pwTop : false;
      });
      var belowPw = remVisual.filter(function (el) { return abovePw.indexOf(el) === -1; });
      var pool = belowPw.length ? belowPw : abovePw;
      if (!fullName && !username && pool.length >= 2) {
        fullName = pool[0];
        username = pool[pool.length - 1];
        take(fullName);
        take(username);
      } else if (!username && pool.length) {
        for (var ui = pool.length - 1; ui >= 0; ui--) {
          if (!isFullNameInput(pool[ui])) { username = pool[ui]; break; }
        }
        if (!username) username = pool[pool.length - 1];
        take(username);
      } else if (!fullName && pool.length) {
        fullName = pool[0];
        take(fullName);
      }
    }
    if (!username && textInputs.length >= 3) {
      for (var i = vAll.length - 1; i >= 0; i--) {
        if (used.indexOf(vAll[i]) === -1 && !isFullNameInput(vAll[i])) { username = vAll[i]; break; }
      }
      take(username);
    }
    if (!fullName && textInputs.length >= 3) {
      for (var k = vAll.length - 1; k >= 0; k--) {
        if (used.indexOf(vAll[k]) === -1) { fullName = vAll[k]; break; }
      }
      take(fullName);
    }

    var form = (password && password.form) || document.querySelector('form') || document;
    var submit = findSignupSendButton(form, username);
    return { form: form, password: password, email: email, username: username, fullName: fullName, submit: submit, textInputs: textInputs };
  }

  // ---- ROBUST DOB PICKER ----
  function classifySelects() {
    var selects = Array.prototype.slice.call(document.querySelectorAll('select')).filter(function (s) { return !(s.closest && s.closest('#ig-autofill-panel, #igaf-fab')); });
    var visSel = selects.filter(function (s) { return isActuallyVisible(s); });
    if (visSel.length) selects = visSel;
    var day = null, month = null, year = null;
    selects.forEach(function (sel) {
      var vals = Array.prototype.slice.call(sel.options).map(function (o) { return (o.value || o.textContent || '').trim(); });
      var nvals = vals.map(function (v) { return normDigits(v); });
      var nums = nvals.map(function (v) { return parseInt(v.replace(/\D/g, ''), 10); }).filter(function (n) { return !isNaN(n); });
      if (nvals.some(function (v) { var d4 = v.replace(/\D/g, ''); return /^\d{4}$/.test(d4) && +d4 >= 1300 && +d4 <= 2700; })) { if (!year) year = sel; return; }
      var max = nums.length ? Math.max.apply(null, nums) : 0;
      if (vals.length >= 28 && vals.length <= 32 && max <= 31) { if (!day) day = sel; return; }
      if (vals.length === 12 || vals.length === 13) { if (!month) month = sel; return; }
    });
    return { day: day, month: month, year: year, all: selects };
  }

  function hasPlaceholder(sel) {
    if (!sel || !sel.options.length) return false;
    var o = sel.options[0];
    var v = normDigits(String(o.value || '').trim());
    var t = normDigits(String(o.textContent || '').trim());
    var td = t.replace(/\D/g, '');
    return v === '' || (isNaN(parseInt(td, 10)) && !/^(13|14|19|20|25)\d\d$/.test(td));
  }

  function firstRealOptionIndex(sel) {
    if (!sel || !sel.options.length) return 0;
    for (var i = 0; i < sel.options.length; i++) {
      var val = String(sel.options[i].value || '').trim();
      var txt = String(sel.options[i].textContent || '').trim().toLowerCase();
      if (val !== '' && DOB_PLACEHOLDER_WORDS.indexOf(txt) === -1) return i;
    }
    return 0;
  }

  function verifyDOBSelects(c, d, m, yyyy) {
    try {
      if (!c.day || !c.month || !c.year) return false;
      var dayOpt = c.day.options[c.day.selectedIndex];
      var monthOpt = c.month.options[c.month.selectedIndex];
      var yearOpt = c.year.options[c.year.selectedIndex];
      if (!dayOpt || !monthOpt || !yearOpt) return false;
      var dayOk = parseInt(normDigits(dayOpt.value || dayOpt.textContent || '').replace(/\D/g, ''), 10) === d
        || parseInt(normDigits(dayOpt.textContent || '').replace(/\D/g, ''), 10) === d;
      var monthOk = c.month.selectedIndex === firstRealOptionIndex(c.month) + (m - 1);
      var Yv = parseInt(yyyy, 10);
      var validYears = [Yv, Yv + 543, Yv - 621, Yv - 622, Yv - 8];
      var yValNum = parseInt(normDigits(yearOpt.value || '').replace(/\D/g, ''), 10);
      var yTxtNum = parseInt(normDigits(yearOpt.textContent || '').replace(/\D/g, ''), 10);
      var yearOk = validYears.indexOf(yValNum) !== -1 || validYears.indexOf(yTxtNum) !== -1;
      return dayOk && monthOk && yearOk;
    } catch (e) { return false; }
  }

  function setSelectByIndex(sel, idx) {
    if (!sel || idx < 0 || idx >= sel.options.length) return false;
    sel.selectedIndex = idx;
    setNativeValue(sel, sel.options[idx].value);
    try { sel.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
    return true;
  }

  function setSelectByText(sel, wantText) {
    var opts = Array.prototype.slice.call(sel.options);
    var want = normDigits(String(wantText).trim());
    var isNumericWant = /^\d+$/.test(want);
    for (var i = 0; i < opts.length; i++) {
      var t = normDigits(String(opts[i].textContent).trim());
      var v = normDigits(String(opts[i].value).trim());
      if (t === want || v === want) return setSelectByIndex(sel, i);
      if (isNumericWant) {
        var td = t.replace(/\D/g, '');
        var vd = v.replace(/\D/g, '');
        if ((td && parseInt(td, 10) === parseInt(want, 10)) || (vd && parseInt(vd, 10) === parseInt(want, 10))) {
          return setSelectByIndex(sel, i);
        }
      }
    }
    return false;
  }

  function isLeafish(el) {
    for (var i = 0; i < el.children.length; i++) {
      var tn = el.children[i].tagName.toLowerCase();
      if (['svg', 'img', 'i', 'path', 'use', 'span'].indexOf(tn) === -1) return false;
      if (tn === 'span' && String(el.children[i].textContent || '').trim()) return false;
    }
    return true;
  }

  function leafSet() {
    var s = [];
    var nodes = document.querySelectorAll('div, span, li, button, a, p, [role="option"], [role="menuitem"], [role="menuitemradio"]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab')) continue;
      if (!isLeafish(el)) continue;
      var t = String(el.textContent || '').trim();
      if (!t || t.length > 35) continue;
      if (!visibleFast(el)) continue;
      s.push(el);
    }
    return s;
  }

  function lca(a, b) {
    var n = a;
    while (n && !n.contains(b)) n = n.parentElement;
    return n || document.body;
  }

  function scrollableAncestor(el) {
    var n = el;
    while (n && n !== document.documentElement) {
      try {
        var cs = window.getComputedStyle(n);
        if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && n.scrollHeight > n.clientHeight + 4) return n;
      } catch (e) {}
      n = n.parentElement;
    }
    return null;
  }

  function findDobComboboxes() {
    var all = Array.prototype.slice.call(
      document.querySelectorAll('[role="combobox"], [aria-haspopup="listbox"], [aria-haspopup="menu"], [aria-haspopup="true"]')
    ).filter(function (el) {
      if (!visibleFast(el) || el.querySelector('input, textarea')) return false;
      var r = el.getBoundingClientRect();
      return r.width >= 55 && r.height >= 28 && r.height <= 110;
    });
    if (all.length === 3) {
      return all.sort(function (a, b) { return a.getBoundingClientRect().left - b.getBoundingClientRect().left; });
    }
    var rows = {};
    all.forEach(function (el) {
      var k = Math.round(el.getBoundingClientRect().top / 20);
      (rows[k] = rows[k] || []).push(el);
    });
    var keys = Object.keys(rows);
    for (var i = 0; i < keys.length; i++) {
      if (rows[keys[i]].length === 3) {
        return rows[keys[i]].sort(function (a, b) { return a.getBoundingClientRect().left - b.getBoundingClientRect().left; });
      }
    }
    return [];
  }

  function findDobBoxes() {
    var pw = document.querySelector('input[type="password"]');
    var inputs = visibleInputs().filter(function (i) {
      return ['text', 'email', 'tel', ''].indexOf((i.type || '').toLowerCase()) !== -1;
    });
    var top0 = pw && visibleFast(pw) ? pw.getBoundingClientRect().bottom : -99999;
    var nextTop = Infinity;
    inputs.forEach(function (i) { var t = i.getBoundingClientRect().top; if (t > top0 + 10 && t < nextTop) nextTop = t; });
    var vw = window.innerWidth || document.documentElement.clientWidth;
    var cands = [];
    var nodes = document.querySelectorAll('div[role="button"], div[role="combobox"], button, [role="button"], [role="combobox"], [aria-haspopup], div[tabindex="0"]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!visibleFast(el) || el.querySelector('input, textarea')) continue;
      var r = el.getBoundingClientRect();
      if (r.top < top0 - 8 || r.bottom > nextTop + 8) continue;
      if (r.height < 28 || r.height > 110 || r.width < 55 || r.width > vw * 0.55) continue;
      var t = String(el.textContent || '').trim();
      if (!t || t.length > 35) continue;
      cands.push({ el: el, r: r });
    }
    var boxes = [];
    cands.forEach(function (c) {
      var dup = boxes.filter(function (b) { return Math.abs(b.r.left - c.r.left) < 6 && Math.abs(b.r.top - c.r.top) < 6 && Math.abs(b.r.width - c.r.width) < 12; })[0];
      if (!dup) boxes.push(c);
      else if (c.el.contains(dup.el)) { dup.el = c.el; dup.r = c.r; }
    });
    var rows = {};
    boxes.forEach(function (b) { var k = Math.round(b.r.top / 16); (rows[k] = rows[k] || []).push(b); });
    var best = null;
    Object.keys(rows).forEach(function (k) { if (rows[k].length === 3 && !best) best = rows[k]; });
    if (!best) return [];
    best.sort(function (a, b) { return a.r.left - b.r.left; });
    return best.map(function (b) { return b.el; });
  }

  function findAllDobBoxes() {
    var boxes = findDobComboboxes();
    if (boxes.length === 3) return boxes;
    return findDobBoxes();
  }

  async function waitUntil(fn, ms) {
    var t0 = Date.now();
    while (Date.now() - t0 < ms) { try { if (fn()) return true; } catch (e) {} await sleep(45); }
    try { return !!fn(); } catch (e) { return false; }
  }

  function closeMenu() {
    try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e) {}
    try { document.body.click(); } catch (e) {}
  }

  function queryOpenAriaOptions(trigger, beforeSet) {
    return Array.prototype.slice.call(
      document.querySelectorAll('[role="listbox"] [role="option"], [role="menu"] [role="menuitem"], [role="menu"] [role="menuitemradio"], [role="option"]')
    ).filter(function (el) {
      if (!visibleFast(el) || trigger.contains(el)) return false;
      if (beforeSet && beforeSet.has(el)) return false;
      var t = String(el.textContent || '').trim();
      return t.length > 0 && t.length <= 35;
    });
  }

  async function openAndGetOptions(trigger) {
    var beforeLeaf = new Set(leafSet());
    var beforeAria = new Set(Array.prototype.slice.call(document.querySelectorAll('[role="option"], [role="menuitem"], [role="menuitemradio"]')));
    var oldText = String(trigger.textContent || '').trim();
    await safeClickButton(trigger);
    var opts = [];
    await waitUntil(function () {
      var aria = queryOpenAriaOptions(trigger, beforeAria);
      if (aria.length >= 3) { opts = aria; return true; }
      var leaves = leafSet().filter(function (el) { return !beforeLeaf.has(el) && !trigger.contains(el); });
      if (leaves.length >= 3) { opts = leaves; return true; }
      return false;
    }, 1800);
    await sleep(60);
    var finalAria = queryOpenAriaOptions(trigger, beforeAria);
    if (finalAria.length >= 3) opts = finalAria;
    else opts = leafSet().filter(function (el) { return !beforeLeaf.has(el) && !trigger.contains(el); });
    return { opts: opts, oldText: oldText, beforeLeaf: beforeLeaf, beforeAria: beforeAria, isAria: finalAria.length >= 3 };
  }

  async function closeOpenMenu(trigger, info) {
    function stillOpen() {
      if (queryOpenAriaOptions(trigger, info.beforeAria).length >= 3) return true;
      return leafSet().filter(function (el) { return !info.beforeLeaf.has(el) && !trigger.contains(el); }).length >= 3;
    }
    if (!stillOpen()) return true;
    try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true })); } catch (e) {}
    await sleep(110);
    if (!stillOpen()) return true;
    realClick(trigger);
    await sleep(140);
    return !stillOpen();
  }

  function isPlaceholderOptionText(txt, triggerOldText) {
    var clean = String(txt || '').trim().toLowerCase();
    if (!clean) return true;
    if (DOB_PLACEHOLDER_WORDS.indexOf(clean) !== -1) return true;
    var oldClean = String(triggerOldText || '').trim().toLowerCase();
    if (oldClean && clean === oldClean && isNaN(parseInt(normDigits(clean), 10))) return true;
    return false;
  }

  async function pickInOpenMenu(trigger, info, d, m, yyyy) {
    var opts = info.opts;
    if (opts.length < 3) return false;
    var realOpts = opts.slice();
    while (realOpts.length > 1 && isPlaceholderOptionText(realOpts[0].textContent, info.oldText)) {
      realOpts.shift();
    }
    var texts = realOpts.map(function (o) { return normDigits(String(o.textContent || '').trim()); });
    var isYear = texts.some(function (t) { var d4 = t.replace(/\D/g, ''); return /^\d{4}$/.test(d4) && +d4 >= 1300 && +d4 <= 2700; });
    var isDay = !isYear && realOpts.length >= 28 && realOpts.length <= 32 && texts.some(function (t) { var dg = t.replace(/\D/g, ''); return dg === '1' || dg === '01'; });
    var isMonth = !isYear && !isDay && (realOpts.length === 12 || realOpts.length === 13);
    var kind = isYear ? 'year' : (isDay ? 'day' : (isMonth ? 'month' : 'other'));

    var target = null;
    if (kind === 'year') {
      var Yn = parseInt(yyyy, 10);
      var wants = [String(Yn), String(Yn + 543), String(Yn - 621), String(Yn - 622), String(Yn - 8)];
      var container = scrollableAncestor(lca(realOpts[0], realOpts[realOpts.length - 1])) || lca(realOpts[0], realOpts[realOpts.length - 1]);
      function findYear() {
        var cur = info.isAria
          ? queryOpenAriaOptions(trigger, info.beforeAria)
          : leafSet().filter(function (el) { return container.contains(el) && !trigger.contains(el); });
        for (var w = 0; w < wants.length; w++)
          for (var i = 0; i < cur.length; i++) {
            var cNum = normDigits(String(cur[i].textContent || '').trim()).replace(/\D/g, '');
            if (cNum === wants[w]) return cur[i];
          }
        return null;
      }
      target = findYear();
      if (!target && container && container.scrollHeight > container.clientHeight) {
        var step = Math.max(70, Math.round(container.clientHeight * 0.75));
        container.scrollTop = 0; await sleep(80); target = findYear();
        for (var s = 0; s < 140 && !target; s++) {
          var prev = container.scrollTop;
          container.scrollTop = prev + step; await sleep(65);
          target = findYear();
          if (container.scrollTop === prev) break;
        }
      }
    } else if (kind === 'day') {
      for (var di = 0; di < realOpts.length; di++) {
        if (parseInt(normDigits(String(realOpts[di].textContent || '').trim()).replace(/\D/g, ''), 10) === d) { target = realOpts[di]; break; }
      }
      if (!target) target = realOpts[Math.min(Math.max(0, d - 1), realOpts.length - 1)];
    } else if (kind === 'month') {
      if (m === 1) {
        for (var mi = 0; mi < realOpts.length; mi++) {
          var mt = normDigits(String(realOpts[mi].textContent || '').trim()).toLowerCase();
          if (JANUARY_WORDS.some(function (jw) { return mt === jw || mt.indexOf(jw) === 0; })) { target = realOpts[mi]; break; }
        }
      }
      if (!target) target = realOpts[Math.min(Math.max(0, m - 1), realOpts.length - 1)];
    } else {
      target = realOpts[0];
    }
    if (!target) return false;
    var pickedText = String(target.textContent || '').trim();
    function verify() {
      var now = normDigits(String(trigger.textContent || '').trim()).toLowerCase();
      var pt = normDigits(pickedText).toLowerCase();
      if (kind === 'year') {
        var Yv = parseInt(yyyy, 10);
        return now.indexOf(String(Yv)) !== -1 || now.indexOf(String(Yv + 543)) !== -1 || now.indexOf(String(Yv - 621)) !== -1 || now.indexOf(String(Yv - 622)) !== -1 || now.indexOf(String(Yv - 8)) !== -1;
      }
      if (kind === 'day') return now.indexOf(String(d)) !== -1;
      return now.indexOf(pt) !== -1;
    }
    await safeClickButton(target);
    if (await waitUntil(verify, 850)) return true;
    var clickParent = target.closest ? target.closest('[role="option"], [role="menuitem"], [role="button"], li, button') : null;
    if (clickParent && clickParent !== target) {
      await safeClickButton(clickParent);
      if (await waitUntil(verify, 700)) return true;
    }
    return verify();
  }

  function verifyCustomDobBoxes(boxes, d, yyyy) {
    if (!boxes || boxes.length < 3) return false;
    var texts = boxes.map(function (b) { return normDigits(String(b.textContent || '').trim()).toLowerCase(); });
    var Yf = parseInt(yyyy, 10);
    var hasYear = texts.some(function (t) { return t.indexOf(String(Yf)) !== -1 || t.indexOf(String(Yf + 543)) !== -1 || t.indexOf(String(Yf - 621)) !== -1 || t.indexOf(String(Yf - 622)) !== -1 || t.indexOf(String(Yf - 8)) !== -1; });
    var hasDay = texts.some(function (t) { return t.indexOf(String(d)) !== -1; });
    var allFilled = texts.every(function (t) { return t.length > 0 && DOB_PLACEHOLDER_WORDS.indexOf(t) === -1; });
    return hasYear && hasDay && allFilled;
  }

  async function fillCustomDropdowns(d, m, yyyy, token) {
    var boxes = findAllDobBoxes();
    if (boxes.length < 3) return false;
    for (var round = 0; round < 2; round++) {
      if (!isActiveRun(token)) return false;
      for (var i = 0; i < 3; i++) {
        if (!isActiveRun(token)) return false;
        var trig = boxes[i];
        var info = await openAndGetOptions(trig);
        await pickInOpenMenu(trig, info, d, m, yyyy);
        await closeOpenMenu(trig, info);
        await sleep(110);
      }
      if (verifyCustomDobBoxes(boxes, d, yyyy)) return true;
      await sleep(150);
      boxes = findAllDobBoxes();
      if (boxes.length < 3) break;
    }
    return verifyCustomDobBoxes(boxes, d, yyyy);
  }

  function isDobCurrentlyValid(dobStr) {
    var parts = String(dobStr || CONFIG.DEFAULT_DOB).split(/[\/\-.]/);
    var d = parseInt((parts[0] || '01'), 10);
    var m = parseInt((parts[1] || '01'), 10);
    var yyyy = parts[2] || '1990';
    var dateInput = document.querySelector('input[type="date"]');
    if (dateInput) return dateInput.value === (yyyy + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'));
    var c = classifySelects();
    if (c.day && c.month && c.year) return verifyDOBSelects(c, d, m, yyyy);
    var boxes = findAllDobBoxes();
    if (boxes.length === 3) return verifyCustomDobBoxes(boxes, d, yyyy);
    return false;
  }

  async function fillDOB(dobStr, token) {
    var parts = String(dobStr || CONFIG.DEFAULT_DOB).split(/[\/\-.]/);
    var dd = (parts[0] || '01').padStart(2, '0');
    var mm = (parts[1] || '01').padStart(2, '0');
    var yyyy = parts[2] || '1990';
    var d = parseInt(dd, 10), m = parseInt(mm, 10);

    var dateInput = document.querySelector('input[type="date"]');
    if (dateInput) {
      setNativeValue(dateInput, yyyy + '-' + mm + '-' + dd);
      await sleep(200);
      return dateInput.value === (yyyy + '-' + mm + '-' + dd);
    }

    var c = classifySelects();
    if (c.day || c.month || c.year) {
      if (c.day) {
        var dayIdx = hasPlaceholder(c.day) ? d : d - 1;
        if (!setSelectByText(c.day, String(d))) setSelectByText(c.day, dd) || setSelectByIndex(c.day, dayIdx);
      }
      await sleep(180);
      if (c.month) {
        var monthIdx = firstRealOptionIndex(c.month) + (m - 1);
        if (!setSelectByIndex(c.month, monthIdx)) setSelectByText(c.month, String(m)) || setSelectByText(c.month, mm);
      }
      await sleep(180);
      if (c.year) setSelectByText(c.year, yyyy);
      await sleep(180);
      if (verifyDOBSelects(c, d, m, yyyy)) return true;
    }

    if (await fillCustomDropdowns(d, m, yyyy, token)) return true;

    var dobInputs = Array.prototype.slice.call(document.querySelectorAll('input[inputmode="numeric"], input[maxlength="2"], input[maxlength="4"]'));
    if (dobInputs.length >= 3) {
      var okD = await fillField(dobInputs[0], dd, 'DOB day');
      var okM = await fillField(dobInputs[1], mm, 'DOB month');
      var okY = await fillField(dobInputs[2], yyyy, 'DOB year');
      return okD && okM && okY;
    }
    return false;
  }

  // Exact v2.5.0 self-correcting username verifier with trusted layout guard
  async function ensureUsernameInLowestBox(username) {
    if (!username) return false;
    var f = findFields();
    var boxes = f.textInputs.filter(function (el) { return el !== f.email; });
    if (!boxes.length) return false;
    var trusted = boxes.length > 1;
    var tops = [];
    try {
      boxes.forEach(function (el) {
        var r = el.getBoundingClientRect();
        tops.push(r.top);
        if (!r || (r.top === 0 && r.height === 0)) trusted = false;
      });
      if (trusted) {
        var uniq = {};
        tops.forEach(function (t) { uniq[Math.round(t)] = 1; });
        if (Object.keys(uniq).length < 2) trusted = false;
      }
    } catch (e) { trusted = false; }
    if (!trusted) {
      return !!(f.username && f.username.value === username);
    }
    var ordered = visualOrder(boxes);
    var lowest = ordered[ordered.length - 1];
    if (lowest.value === username) return true;
    for (var i = 0; i < ordered.length; i++) {
      if (ordered[i] !== lowest && ordered[i].value === username) {
        setNativeValue(ordered[i], '');
        log('Username was in wrong field — cleared and moved to Username field');
      }
    }
    await fillField(lowest, username, 'Username (lowest box)');
    await sleep(45);
    return lowest.value === username;
  }

  async function fillSignupFormAndSubmit(data, dobStr, doSubmit, token) {
    fillingSignupNow = true;
    try {
      if (!isActiveRun(token)) return;
      setStatusLabel('Step 1: Instant copy-paste signup fill...');
      var f = findFields();

      var s1p = data.password ? await fillField(f.password, data.password, 'Password') : false;
      if (!isActiveRun(token)) return;
      await sleep(35);

      var s2 = await fillDOB(dobStr || CONFIG.DEFAULT_DOB, token);
      if (!isActiveRun(token)) return;
      await sleep(35);

      // Step 2b: Full Name (required on Meta Unified Signup — fill BEFORE Username so Submit unlocks immediately!)
      closeMenu();
      await sleep(40);
      f = findFields();
      var fullNameVal = String(data.fullName || data.firstName || '').trim();
      if (fullNameVal && f.fullName && f.fullName !== f.username && f.fullName !== f.email) {
        if (f.fullName.value !== fullNameVal) {
          await fillField(f.fullName, fullNameVal, 'Full Name');
          if (!isActiveRun(token)) return;
          await sleep(30);
        }
      }

      // Step 3: Username — exact label-first instant paste (never touches Name box!)
      f = findFields();
      var s3 = false;
      if (data.username && !f.username) { await sleep(220); f = findFields(); }
      if (data.username && f.username) {
        s3 = await fillField(f.username, data.username, 'Username');
        if (!s3 || f.username.value !== data.username) {
          await sleep(120);
          f = findFields();
          if (f.username) s3 = await fillField(f.username, data.username, 'Username (retry)');
        }
        await ensureUsernameInLowestBox(data.username);
        f = findFields();
        s3 = !!(f.username && f.username.value === data.username);
        if (f.fullName && f.fullName !== f.username && f.fullName.value === data.username) {
          setNativeValue(f.fullName, fullNameVal || '');
          log('Restored Name box after accidental Login overlap');
        }
      } else {
        log('Username field not found — skipped to avoid wrong box');
      }
      if (!isActiveRun(token)) return;
      await sleep(35);

      // Step 4: Email LAST (instant paste)
      f = findFields();
      var s4 = data.email ? await fillField(f.email, data.email, 'Email') : false;
      if (!isActiveRun(token)) return;

      if (!isDobCurrentlyValid(dobStr || CONFIG.DEFAULT_DOB)) {
        s2 = await fillDOB(dobStr || CONFIG.DEFAULT_DOB, token);
        if (!isActiveRun(token)) return;
      } else {
        s2 = true;
      }
      if (data.username) {
        var fu = findFields();
        if (!fu.username || fu.username.value !== data.username) {
          await ensureUsernameInLowestBox(data.username);
          fu = findFields();
          if (fu.username && fu.username.value !== data.username) {
            await fillField(fu.username, data.username, 'Username (final)');
          }
          fu = findFields();
          s3 = !!(fu.username && fu.username.value === data.username);
        } else {
          s3 = true;
        }
        if (fu.fullName && fu.fullName !== fu.username && fu.fullName.value === data.username) {
          setNativeValue(fu.fullName, fullNameVal || '');
        }
      }

      showSummary({ Password: s1p, DOB: s2, Username: s3, Email: s4 });
      if (!isActiveRun(token)) return;
      if (!doSubmit) {
        runtimeState.signupSubmitted = true;
        saveState();
        await completeWorkflowAndReset('Form filled — Account Details cleared & stopped.', true);
        return;
      }

      // Blur active input so Instagram validates Email/Username and enables Submit immediately
      try {
        if (document.activeElement && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      } catch (e) {}

      var delayMs = Math.min(Math.max(0, CONFIG.SUBMIT_DELAY_MS), 400);
      if (delayMs > 0) {
        setStatusLabel('Step 1: Pasted — clicking Submit...');
        var waited = 0;
        while (waited < delayMs) {
          await sleep(80);
          waited += 80;
          if (!isActiveRun(token)) return;
        }
      }

      var sendBtn = null;
      for (var w = 0; w < 18; w++) {
        if (!isActiveRun(token)) return;
        f = findFields();
        if (f.submit) {
          if (w === 0) {
            try { f.submit.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
          }
          if (isButtonEnabled(f.submit)) { sendBtn = f.submit; break; }
        }
        await sleep(120);
      }
      if (!sendBtn && f && f.submit && !f.submit.disabled && f.submit.getAttribute('aria-disabled') !== 'true') {
        sendBtn = f.submit;
      }
      if (!isActiveRun(token)) return;

      if (sendBtn) {
        runtimeState.signupSubmitted = true;
        saveState();
        log('Step 1: Clicking Send/Submit ("' + String(sendBtn.textContent || sendBtn.value || '').trim() + '")');
        try { sendBtn.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
        await safeClickButton(sendBtn, token);
        for (var rTry = 0; rTry < 3; rTry++) {
          await sleep(1100);
          if (!isActiveRun(token)) return;
          if (!hasVisiblePasswordInput(document) || isSignupCaptchaConfirmModal() || findVisibleCodeInput(document)) break;
          if (document.querySelector('#ssfErrorAlert, [role="alert"], input[aria-invalid="true"]')) break;
          var retryFields = findFields();
          // Re-verify fields stayed populated before retrying Submit
          if (fullNameVal && retryFields.fullName && retryFields.fullName !== retryFields.username && !retryFields.fullName.value) {
            await fillField(retryFields.fullName, fullNameVal, 'Full Name (retry)');
          }
          if (retryFields.submit && (isButtonEnabled(retryFields.submit) || (!retryFields.submit.disabled && retryFields.submit.getAttribute('aria-disabled') !== 'true'))) {
            log('Step 1: Retrying Submit click (' + (rTry + 1) + '/3)...');
            try { retryFields.submit.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (e) {}
            await safeClickButton(retryFields.submit, token);
            if (retryFields.submit.type === 'submit' && retryFields.form && typeof retryFields.form.requestSubmit === 'function') {
              try { retryFields.form.requestSubmit(retryFields.submit); } catch (e) {}
            }
          } else if (retryFields.form && typeof retryFields.form.requestSubmit === 'function') {
            try { retryFields.form.requestSubmit(); } catch (e) {}
          }
        }
      } else {
        // Try native form submit if available, otherwise keep signupSubmitted=false so next tick retries cleanly!
        var formSubmitted = false;
        if (f && f.form && typeof f.form.requestSubmit === 'function') {
          try { f.form.requestSubmit(); formSubmitted = true; } catch (e) {}
        }
        runtimeState.signupSubmitted = formSubmitted;
        saveState();
        if (!formSubmitted) {
          setStatusLabel('Step 1: Waiting for Submit button...');
          log('Step 1: Submit button not ready yet — will retry on next tick.');
        }
      }
      if (!isActiveRun(token) || isHumanChallengePage()) return;
      if (isSignupCaptchaConfirmModal()) {
        setStatusLabel('Step 1.5: Complete reCAPTCHA — auto-clicks Next when unlocked...');
        return;
      }
      setStatusLabel('Step 2: Waiting for 6-digit code...');
    } finally {
      fillingSignupNow = false;
    }
  }

  // =========================================================================
  // SCREEN-DRIVEN AUTO-DETECTING ENGINE (STEPS 2–12)
  // NEVER gets stuck waiting on an earlier step! Detects whatever screen is
  // currently open on screen and executes its action immediately.
  // =========================================================================
  function isAccountsCenterHost() {
    return /accountscenter\.instagram\.com$/i.test(location.hostname);
  }

  function isMainInstagramHost() {
    return /^(www\.|m\.)?instagram\.com$/i.test(location.hostname);
  }

  // Reject elements inside hidden/off-screen Meta wizard slides (aria-hidden, inert, display:none, opacity:0, or overflow-clipped carousel slides)
  function isVisibleInDialog(el, dlg) {
    if (!visibleFast(el)) return false;
    var r = null;
    try { r = el.getBoundingClientRect(); } catch (e) { return false; }
    if (!r || r.width < 1 || r.height < 1) return false;
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    if (dlg && dlg !== document && dlg !== document.body && dlg.getBoundingClientRect) {
      if (vw > 0 && vh > 0) {
        if (r.right <= 2 || r.left >= vw - 2 || r.bottom <= 2 || r.top >= vh - 2) return false;
      }
      try {
        var dlgRect = dlg.getBoundingClientRect();
        if (dlgRect && dlgRect.width > 0 && dlgRect.height > 0) {
          if (
            r.right <= dlgRect.left + 2 ||
            r.left >= dlgRect.right - 2 ||
            r.bottom <= dlgRect.top + 2 ||
            r.top >= dlgRect.bottom - 2
          ) {
            return false;
          }
        }
      } catch (e) {}
    }
    var node = el;
    while (node && node !== document.documentElement) {
      try {
        if (node.getAttribute && node.getAttribute('aria-hidden') === 'true') return false;
        if (node.hasAttribute && (node.hasAttribute('inert') || node.hasAttribute('hidden'))) return false;
        var cs = window.getComputedStyle ? window.getComputedStyle(node) : null;
        if (cs) {
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) <= 0.05) return false;
          if (
            node !== el &&
            node !== document.body &&
            (cs.overflowX === 'hidden' || cs.overflowX === 'clip' || cs.overflowY === 'hidden' || cs.overflowY === 'clip')
          ) {
            var pr = node.getBoundingClientRect();
            if (pr) {
              if (
                (cs.overflowX === 'hidden' || cs.overflowX === 'clip') &&
                (pr.width <= 1 || r.right <= pr.left + 1 || r.left >= pr.right - 1)
              ) {
                return false;
              }
              if (
                (cs.overflowY === 'hidden' || cs.overflowY === 'clip') &&
                (pr.height <= 1 || r.bottom <= pr.top + 1 || r.top >= pr.bottom - 1)
              ) {
                return false;
              }
            }
          }
        }
      } catch (e) {}
      node = node.parentElement;
    }
    return true;
  }

  // Collect ONLY currently visible text inside a dialog (ignores hidden/off-screen previous Meta wizard slides!)
  function getVisibleDialogText(dlg) {
    if (!dlg) return '';
    try {
      var parts = [];
      var walker = document.createTreeWalker(dlg, NodeFilter.SHOW_TEXT, null, false);
      var tNode;
      while ((tNode = walker.nextNode())) {
        var val = String(tNode.nodeValue || '').trim();
        if (!val) continue;
        var parent = tNode.parentElement;
        if (!parent) continue;
        if (!isVisibleInDialog(parent, dlg)) continue;
        parts.push(val);
      }
      if (parts.length) return parts.join(' ').toLowerCase();
    } catch (e) {}
    return String(dlg.innerText || dlg.textContent || '').toLowerCase();
  }

  function extract2faKeyFromDialog(dlg) {
    if (!dlg) return '';
    try {
      var isolatedNodes = dlg.querySelectorAll('code, pre, strong, span, div, p, input, [data-clipboard-text]');
      for (var ii = 0; ii < isolatedNodes.length; ii++) {
        var el = isolatedNodes[ii];
        if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab, button, [role="button"], a, h1, h2, h3, label')) continue;
        if (!isVisibleInDialog(el, dlg)) continue;
        var valStr = el.value || el.getAttribute('data-clipboard-text') || '';
        if (valStr && valStr.length >= 16 && valStr.length <= 64) {
          var vk = wxExtractBase32Key(valStr);
          if (vk) return vk;
        }
        if (el.children && el.children.length === 0) {
          var leafTxt = String(el.innerText || el.textContent || '').replace(/[\u00A0\u200B-\u200D\uFEFF]/g, ' ').replace(/\s+/g, ' ').trim();
          if (leafTxt.length >= 16 && leafTxt.length <= 64 && /^[A-Za-z2-7\s\-]+$/.test(leafTxt)) {
            var lk = wxExtractBase32Key(leafTxt);
            if (lk) return lk;
          }
        } else if (el.children && el.children.length >= 4 && el.children.length <= 8) {
          var childParts = [];
          for (var ci = 0; ci < el.children.length; ci++) {
            var cp = String(el.children[ci].innerText || el.children[ci].textContent || '').trim();
            if (/^[A-Za-z2-7]{4}$/.test(cp)) childParts.push(cp);
          }
          if (childParts.length === el.children.length) {
            var ck = wxExtractBase32Key(childParts.join(' '));
            if (ck) return ck;
          }
        }
      }
      var rawParts = [];
      var walker = document.createTreeWalker(dlg, NodeFilter.SHOW_TEXT, null, false);
      var tNode;
      while ((tNode = walker.nextNode())) {
        var val = String(tNode.nodeValue || '').trim();
        if (!val) continue;
        var parent = tNode.parentElement;
        if (!parent || (parent.closest && parent.closest('#ig-autofill-panel, #igaf-fab'))) continue;
        if (!isVisibleInDialog(parent, dlg)) continue;
        rawParts.push(val);
      }
      var key = wxExtractBase32Key(rawParts.join(' '));
      if (key) return key;
    } catch (e) {}
    var fallbackKey = wxExtractBase32Key(String(dlg.innerText || dlg.textContent || ''));
    if (fallbackKey) return fallbackKey;
    return '';
  }

  function getActiveDialog() {
    var allDialogs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"], [aria-modal="true"]'));
    var visibleDialogs = allDialogs.filter(function (d) {
      if (!isVisibleInDialog(d, null)) return false;
      var r = d.getBoundingClientRect();
      return r.width >= 200 && r.height >= 120;
    });
    if (visibleDialogs.length) return visibleDialogs[visibleDialogs.length - 1];
    var fallbackDialogs = allDialogs.filter(visibleFast);
    if (fallbackDialogs.length) return fallbackDialogs[fallbackDialogs.length - 1];
    return document.body;
  }

  // Strict exact-text button finder (NEVER falls back to arbitrary blue buttons or hidden off-screen wizard slides!)
  function findButtonByExactWords(root, exactWords, excludeWords) {
    var scope = root || document;
    var dlgScope = (root && root !== document && root !== document.body) ? root : null;
    var btns = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], input[type="submit"]'))
      .filter(function (el) {
        if (!isVisibleInDialog(el, dlgScope)) return false;
        var r = el.getBoundingClientRect();
        if (r.width < 44 || r.height < 24) return false;
        var t = String(el.textContent || el.value || '').trim().toLowerCase();
        if (!t || t.length > 55) return false;
        if (excludeWords && excludeWords.some(function (w) { return t.indexOf(w) !== -1; })) return false;
        return exactWords.indexOf(t) !== -1;
      });
    if (!btns.length) return null;
    var blue = btns.filter(isPrimaryBlueButton);
    return blue.length ? blue[blue.length - 1] : btns[btns.length - 1];
  }

  function findPrimaryActionButton(root, preferWords, excludeWords) {
    var scope = root || document;
    var dlgScope = (root && root !== document && root !== document.body) ? root : null;
    var btns = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], input[type="submit"]'))
      .filter(function (el) {
        if (!isVisibleInDialog(el, dlgScope)) return false;
        var r = el.getBoundingClientRect();
        if (r.width < 48 || r.height < 24) return false;
        var t = String(el.textContent || el.value || '').trim().toLowerCase();
        if (!t || t.length > 65) return false;
        if (excludeWords && excludeWords.some(function (w) { return t.indexOf(w) !== -1; })) return false;
        return true;
      });
    if (!btns.length) return null;

    // 1) Exact preferred text match on primary blue button
    if (preferWords && preferWords.length) {
      for (var i = 0; i < btns.length; i++) {
        var t = String(btns[i].textContent || btns[i].value || '').trim().toLowerCase();
        if (isPrimaryBlueButton(btns[i]) && preferWords.some(function (w) { return t === w || t.indexOf(w) !== -1; })) {
          return btns[i];
        }
      }
      // 2) Exact text match regardless of nested CSS color
      for (var k = 0; k < btns.length; k++) {
        var tk = String(btns[k].textContent || btns[k].value || '').trim().toLowerCase();
        if (preferWords.indexOf(tk) !== -1) return btns[k];
      }
    }
    // 3) Any primary blue button in scope
    var blue = btns.filter(isPrimaryBlueButton);
    if (blue.length) return blue[blue.length - 1];

    // 4) Substring match fallback
    if (preferWords && preferWords.length) {
      for (var j = 0; j < btns.length; j++) {
        var t2 = String(btns[j].textContent || btns[j].value || '').trim().toLowerCase();
        if (preferWords.some(function (w) { return t2.indexOf(w) !== -1; })) return btns[j];
      }
    }
    return null;
  }

  function findVisibleCodeInput(root) {
    var scope = root || document;
    var dlgScope = (root && root !== document && root !== document.body) ? root : null;
    // Only reject if there is a VISIBLE password box (hidden SPA signup inputs must not block Step 2!)
    if (hasVisiblePasswordInput(scope)) return null;
    var ins = Array.prototype.slice.call(scope.querySelectorAll('input'))
      .filter(function (el) {
        if (!isVisibleInDialog(el, dlgScope)) return false;
        var t = (el.type || '').toLowerCase();
        return t === 'text' || t === 'tel' || t === 'number' || t === '';
      });
    if (!ins.length) return null;
    if (ins.length === 1) return ins[0];
    // 1) Language-independent structural signals (autocomplete="one-time-code", inputmode="numeric", maxlength 6 or 8)
    for (var s = 0; s < ins.length; s++) {
      var acAttr = (ins[s].getAttribute('autocomplete') || '').toLowerCase();
      var imAttr = (ins[s].getAttribute('inputmode') || '').toLowerCase();
      var ml = ins[s].maxLength;
      if (acAttr === 'one-time-code' || imAttr === 'numeric' || ml === 6 || ml === 8) return ins[s];
    }
    // 2) 60+ language code-word matcher
    for (var i = 0; i < ins.length; i++) {
      var hay = (
        (ins[i].name || '') + ' ' +
        (ins[i].placeholder || '') + ' ' +
        (ins[i].getAttribute('aria-label') || '') + ' ' +
        (ins[i].getAttribute('autocomplete') || '') + ' ' +
        fieldText(ins[i])
      ).toLowerCase();
      if (CODE_INPUT_WORDS.some(function (w) { return hay.indexOf(w) !== -1; })) return ins[i];
    }
    return null;
  }

  // ---- HUMAN-VERIFICATION / CHECKPOINT AUTO-LOGOUT HELPERS (STOP & LOG OUT CLEANLY) ----
  function getPageTextWithoutPanel() {
    if (!document.body) return '';
    try {
      var parts = [];
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
      var tNode;
      while ((tNode = walker.nextNode())) {
        var val = String(tNode.nodeValue || '').trim();
        if (!val) continue;
        var parent = tNode.parentElement;
        if (!parent || (parent.closest && parent.closest('#ig-autofill-panel, #igaf-fab'))) continue;
        parts.push(val);
      }
      return parts.join(' ').toLowerCase();
    } catch (e) {
      return String(document.body.textContent || '').toLowerCase();
    }
  }

  function isRedDestructiveText(el) {
    try {
      var nodes = [el];
      if (el && el.querySelectorAll) {
        var spans = el.querySelectorAll('span, div, p');
        for (var i = 0; i < Math.min(spans.length, 4); i++) nodes.push(spans[i]);
      }
      for (var j = 0; j < nodes.length; j++) {
        var cs = window.getComputedStyle(nodes[j]);
        var rgb = parseRgb(cs && cs.color);
        if (rgb && rgb.r >= 180 && rgb.r > rgb.g + 60 && rgb.r > rgb.b + 50) return true;
      }
    } catch (e) {}
    return false;
  }

  function hasVisibleCaptchaWidget() {
    try {
      var capNodes = document.querySelectorAll(
        'iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="arkoselabs"], iframe[title*="recaptcha" i], .g-recaptcha, #recaptcha, div[class*="recaptcha" i]'
      );
      for (var i = 0; i < capNodes.length; i++) {
        var el = capNodes[i];
        if (!visibleFast(el)) continue;
        var r = el.getBoundingClientRect();
        if (r && r.width >= 28 && r.height >= 22) return true;
      }
    } catch (e) {}
    return false;
  }

  function isSignupCaptchaConfirmModal() {
    if (!isMainInstagramHost() || isAccountsCenterHost()) return false;
    var p = String(location.pathname || '/').toLowerCase();
    if (/^\/(challenge|checkpoint|accounts\/suspended|accounts\/logout|consent|privacy\/checks|cookies|cookie_consent)(\/|$)/i.test(p) || p.indexOf('/consent/') !== -1) {
      return false;
    }
    if (hasVisibleCaptchaWidget()) return true;
    var dlg = getActiveDialog();
    if (dlg && dlg !== document.body) {
      var dTxt = getVisibleDialogText(dlg);
      if (CAPTCHA_CONFIRM_MODAL_PHRASES.some(function (phrase) { return dTxt.indexOf(phrase) !== -1; })) {
        return true;
      }
    }
    if (!hasVisiblePasswordInput(document) && !findVisibleCodeInput(document)) {
      var pTxt = getPageTextWithoutPanel();
      if (CAPTCHA_CONFIRM_MODAL_PHRASES.some(function (phrase) { return pTxt.indexOf(phrase) !== -1; })) {
        return true;
      }
    }
    return false;
  }

  function findCaptchaConfirmButton() {
    var dlg = getActiveDialog();
    var scope = (dlg && dlg !== document.body) ? dlg : document;
    var btn = findPrimaryActionButton(
      scope,
      CONTINUE_NEXT_WORDS.concat(SEND_SUBMIT_WORDS, DONE_BTN_WORDS),
      EXCLUDE_SECONDARY_WORDS
    );
    if (!btn && scope !== document) {
      btn = findPrimaryActionButton(
        document,
        CONTINUE_NEXT_WORDS.concat(SEND_SUBMIT_WORDS, DONE_BTN_WORDS),
        EXCLUDE_SECONDARY_WORDS
      );
    }
    if (!btn) {
      var dlgScope = (dlg && dlg !== document.body) ? dlg : null;
      var wideBtns = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], input[type="submit"]')).filter(function (el) {
        if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab')) return false;
        if (!isVisibleInDialog(el, dlgScope)) return false;
        var r = el.getBoundingClientRect();
        if (r.width < 140 || r.height < 32 || r.top < (window.innerHeight || 600) * 0.4) return false;
        var t = String(el.textContent || el.value || '').trim().toLowerCase();
        if (!t || t === '×' || t === 'x' || t.length > 48) return false;
        if (CANCEL_WORDS.indexOf(t) !== -1 || EXCLUDE_SECONDARY_WORDS.some(function (ex) { return t.indexOf(ex) !== -1; })) return false;
        return true;
      });
      if (wideBtns.length) btn = wideBtns[wideBtns.length - 1];
    }
    return (btn && isButtonEnabled(btn)) ? btn : null;
  }

  function isHumanChallengePage() {
    if (!isMainInstagramHost()) return false;
    if (hasVisiblePasswordInput(document) || findVisibleCodeInput(document) || isCookieConsentScreen(document) || isActualSignupFormPage() || isSignupCaptchaConfirmModal()) return false;
    var p = location.pathname || '/';
    if (/^\/(challenge|checkpoint|accounts\/suspended)(\/|$)/i.test(p)) return true;
    var txt = getPageTextWithoutPanel();
    return HUMAN_CHALLENGE_PHRASES.some(function (phrase) { return txt.indexOf(phrase) !== -1; });
  }

  // Step 3/3 on Human screen: Confirmation dialog ("Выйти?" -> "Выйти" / "Log out?" -> "Log out")
  function findHumanLogoutConfirmButton() {
    var dialogs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"], [aria-modal="true"]')).filter(visibleFast);

    function findConfirmInScope(scope, requireConfirmText) {
      var scopeTxt = getVisibleDialogText(scope);
      var hasConfirmPrompt =
        scopeTxt.indexOf('?') !== -1 &&
        LOGOUT_WORDS.some(function (w) { return scopeTxt.indexOf(w) !== -1; });

      var btns = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], a, div[tabindex]')).filter(function (el) {
        if (!visibleFast(el)) return false;
        var r = el.getBoundingClientRect();
        return r.width >= 44 && r.height >= 24 && r.height <= 90;
      });
      var hasCancelBtn = btns.some(function (b) {
        var t = String(b.textContent || '').trim().toLowerCase();
        return CANCEL_WORDS.indexOf(t) !== -1;
      });
      if (requireConfirmText && !hasConfirmPrompt && !hasCancelBtn) return null;
      if (!hasConfirmPrompt && !hasCancelBtn) return null;

      for (var i = 0; i < btns.length; i++) {
        var t = String(btns[i].textContent || '').trim().toLowerCase();
        if (LOGOUT_WORDS.indexOf(t) !== -1) return btns[i];
      }
      // Language-independent fallback: inside a dialog with a Cancel button, pick the red or primary destructive confirm button
      if (hasCancelBtn) {
        var nonCancel = btns.filter(function (b) {
          var t = String(b.textContent || '').trim().toLowerCase();
          return t && CANCEL_WORDS.indexOf(t) === -1 && t.length <= 36;
        });
        var redBtn = nonCancel.filter(isRedDestructiveText)[0];
        if (redBtn) return redBtn;
        var blueBtn = nonCancel.filter(isPrimaryBlueButton)[0];
        if (blueBtn) return blueBtn;
      }
      return null;
    }

    for (var d = dialogs.length - 1; d >= 0; d--) {
      var found = findConfirmInScope(dialogs[d], false);
      if (found) return found;
    }
    var pageTxt = getPageTextWithoutPanel();
    if (
      pageTxt.indexOf('?') !== -1 &&
      LOGOUT_WORDS.some(function (w) { return pageTxt.indexOf(w) !== -1; })
    ) {
      return findConfirmInScope(document.body, true);
    }
    return null;
  }

  // Step 2/3 on Human screen: "Ещё" modal -> red "Выйти из аккаунта <username>" / "Log out of <username>"
  function findHumanLogoutMenuOption() {
    var dialogs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"], [aria-modal="true"], [role="menu"]')).filter(visibleFast);

    function searchScope(scope) {
      var candidates = Array.prototype.slice.call(
        scope.querySelectorAll('button, [role="button"], [role="menuitem"], a, div, span')
      ).filter(function (el) {
        if (!visibleFast(el)) return false;
        var r = el.getBoundingClientRect();
        if (r.width < 70 || r.height < 20 || r.height > 88) return false;
        var t = String(el.textContent || '').trim().toLowerCase();
        if (!t || t.length > 95) return false;
        if (t.indexOf('?') !== -1) return false;
        if (CANCEL_WORDS.indexOf(t) !== -1) return false;
        if (EXCLUDE_SECONDARY_WORDS.some(function (ex) { return t.indexOf(ex) !== -1; })) return false;
        if (HUMAN_LOGOUT_PREFIXES.some(function (pref) { return t.indexOf(pref) !== -1; })) return true;
        if (LOGOUT_WORDS.some(function (w) { return t === w || (t.length <= 42 && t.indexOf(w) !== -1); })) return true;
        return false;
      });
      // Language-independent fallback: red destructive item inside open checkpoint menu modal
      if (!candidates.length) {
        candidates = Array.prototype.slice.call(
          scope.querySelectorAll('button, [role="button"], [role="menuitem"], a')
        ).filter(function (el) {
          if (!visibleFast(el)) return false;
          var r = el.getBoundingClientRect();
          if (r.width < 70 || r.height < 20 || r.height > 88) return false;
          var t = String(el.textContent || '').trim().toLowerCase();
          if (!t || t.length > 95 || t.indexOf('?') !== -1 || CANCEL_WORDS.indexOf(t) !== -1) return false;
          return isRedDestructiveText(el);
        });
      }
      if (!candidates.length) return null;
      candidates.sort(function (a, b) {
        var ra = a.getBoundingClientRect();
        var rb = b.getBoundingClientRect();
        return (ra.height * ra.width) - (rb.height * rb.width);
      });
      var chosen = candidates[0];
      var clickable = chosen.closest ? chosen.closest('button, [role="button"], [role="menuitem"], a') : null;
      if (clickable && scope.contains(clickable) && visibleFast(clickable)) {
        var cr = clickable.getBoundingClientRect();
        if (cr.height <= 88) return clickable;
      }
      return chosen;
    }

    for (var d = dialogs.length - 1; d >= 0; d--) {
      var found = searchScope(dialogs[d]);
      if (found) return found;
    }
    // Fallback if modal lacks role="dialog": match full localized "Log out of ..." button on page
    var pageBtns = Array.prototype.slice.call(document.querySelectorAll('button, [role="button"], [role="menuitem"], a')).filter(function (el) {
      if (!visibleFast(el)) return false;
      var r = el.getBoundingClientRect();
      if (r.width < 70 || r.height < 20 || r.height > 88) return false;
      var t = String(el.textContent || '').trim().toLowerCase();
      return t.length <= 95 && t.indexOf('?') === -1 && HUMAN_LOGOUT_PREFIXES.some(function (pref) { return t.indexOf(pref) !== -1; });
    });
    return pageBtns.length ? pageBtns[pageBtns.length - 1] : null;
  }

  // Step 1/3 on Human screen: Top-right (LTR) or Top-left (RTL) 3-line hamburger icon (☰)
  function findHumanTopRightMenuButton() {
    var vw = window.innerWidth || document.documentElement.clientWidth || 1000;
    var rtl = isPageRtl();
    var best = null;
    var bestScore = -1;

    var svgs = Array.prototype.slice.call(document.querySelectorAll('svg')).filter(visibleFast);
    for (var i = 0; i < svgs.length; i++) {
      var svg = svgs[i];
      var r = svg.getBoundingClientRect();
      var onHeaderCorner = rtl ? (r.left <= vw * 0.45) : (r.right >= vw * 0.55);
      if (r.top < 0 || r.top > 150 || !onHeaderCorner) continue;
      if (r.width < 12 || r.width > 56 || r.height < 12 || r.height > 56) continue;
      var clickable = (svg.closest && svg.closest('button, [role="button"], a')) || svg.parentElement || svg;
      if (!clickable || !visibleFast(clickable)) continue;
      var aria = (
        String(svg.getAttribute('aria-label') || '') + ' ' +
        String(clickable.getAttribute('aria-label') || '') + ' ' +
        String(clickable.textContent || '')
      ).trim().toLowerCase();
      var lines = svg.querySelectorAll('line').length;
      var score = 0;
      if (lines === 3) score += 100;
      if (MORE_WORDS.some(function (w) { return aria.indexOf(w) !== -1; })) score += 60;
      if ((rtl ? r.left < vw * 0.25 : r.right > vw * 0.75) && r.top < 110) score += 30;
      score += rtl
        ? Math.round(((vw - r.left) / Math.max(1, vw)) * 20)
        : Math.round((r.right / Math.max(1, vw)) * 20);
      if (score > bestScore) {
        bestScore = score;
        best = clickable;
      }
    }
    if (best) return best;

    var btns = Array.prototype.slice.call(document.querySelectorAll('button, [role="button"], a')).filter(function (el) {
      if (!visibleFast(el)) return false;
      var r = el.getBoundingClientRect();
      var inCorner = rtl ? (r.right < vw * 0.35) : (r.left > vw * 0.65);
      return r.top >= 0 && r.top < 120 && inCorner && r.width >= 18 && r.width <= 84 && r.height >= 18 && r.height <= 84;
    });
    if (btns.length) {
      btns.sort(function (a, b) {
        return rtl
          ? a.getBoundingClientRect().left - b.getBoundingClientRect().left
          : b.getBoundingClientRect().right - a.getBoundingClientRect().right;
      });
      return btns[0];
    }
    return null;
  }

  function isActualSignupFormPage() {
    if (!isMainInstagramHost()) return false;
    var p = location.pathname || '/';
    if (/^\/accounts\/(login|onetap|logout)/i.test(p)) return false;
    if (/^\/accounts\/(emailsignup|signup)/i.test(p)) return true;
    if (!hasVisiblePasswordInput(document)) return false;
    var c = classifySelects();
    if (c.day && c.month && c.year) return true;
    if (findAllDobBoxes().length === 3) return true;
    var inputs = visibleInputs();
    var textInputs = inputs.filter(function (el) {
      var t = (el.type || '').toLowerCase();
      return t === 'text' || t === 'email' || t === 'tel' || t === '';
    });
    if (textInputs.length >= 2) return true;
    var hasSignupAttr = inputs.some(function (el) {
      var hay = ((el.name || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('autocomplete') || '')).toLowerCase();
      return hay.indexOf('emailorphone') !== -1 || hay.indexOf('fullname') !== -1 || hay.indexOf('new-password') !== -1;
    });
    return hasSignupAttr;
  }

  function findCookieAcceptButton(root) {
    var scope = root || document;
    var dlgScope = (root && root !== document && root !== document.body) ? root : null;
    var btns = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], input[type="submit"], a[role="button"]'))
      .filter(function (el) {
        if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab')) return false;
        if (!isVisibleInDialog(el, dlgScope)) return false;
        var r = el.getBoundingClientRect();
        if (r.width < 44 || r.height < 24) return false;
        var t = String(el.textContent || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!t || t.length > 72) return false;
        return COOKIE_ACCEPT_BTN_WORDS.some(function (w) { return t === w || t.indexOf(w) !== -1; });
      });
    if (btns.length) {
      var primaryAllow = btns.filter(function (el) {
        var t = String(el.textContent || el.value || '').toLowerCase();
        return t.indexOf('decline') === -1 && t.indexOf('отклон') === -1 && t.indexOf('reject') === -1 && t.indexOf('only') === -1;
      });
      var pool = primaryAllow.length ? primaryAllow : btns;
      var blue = pool.filter(isPrimaryBlueButton);
      return blue.length ? blue[0] : pool[0];
    }
    var p = String(location.pathname || '/').toLowerCase();
    var isConsentRoute = /^\/(consent|privacy\/checks|cookies|cookie_consent)/i.test(p) || p.indexOf('/consent/') !== -1;
    if (isConsentRoute) {
      return findPrimaryActionButton(scope, CONTINUE_NEXT_WORDS.concat(SEND_SUBMIT_WORDS, ['agree', 'accept', 'confirm', 'согласен', 'принять']), EXCLUDE_SECONDARY_WORDS);
    }
    return null;
  }

  function isCookieConsentScreen(root) {
    var p = String(location.pathname || '/').toLowerCase();
    var isConsentRoute = /^\/(consent|privacy\/checks|cookies|cookie_consent)/i.test(p) || p.indexOf('/consent/') !== -1;
    var scope = root || document;
    var acceptBtn = findCookieAcceptButton(scope);
    if (isConsentRoute) {
      return Boolean(acceptBtn) || String(document.body && document.body.innerText || '').toLowerCase().indexOf('cookie') !== -1;
    }
    if (!acceptBtn) return false;
    var txt = scope === document ? String(document.body && document.body.innerText || '').toLowerCase() : getVisibleDialogText(scope);
    return COOKIE_CONSENT_PHRASES.some(function (phrase) { return txt.indexOf(phrase) !== -1; });
  }

  function findAccountsCenterAccountRow(dlg) {
    var scope = dlg || document.body;
    var direct = scope.querySelector('a[href*="two_factor"], [role="button"][aria-label*="Instagram"], [role="listitem"] [role="button"]');
    if (direct && isVisibleInDialog(direct, scope === document.body ? null : scope)) {
      var dHref = String(direct.getAttribute('href') || '').toLowerCase();
      if (dHref !== '/password_and_security/two_factor/' && dHref !== '/password_and_security/two_factor') {
        return direct;
      }
    }
    var knownUser = '';
    try {
      if (autoSession && autoSession.currentAcct && autoSession.currentAcct.username) {
        knownUser = String(autoSession.currentAcct.username).trim().toLowerCase();
      } else if (textarea && textarea.value) {
        var parsed = parseList(textarea.value);
        if (parsed && parsed.username) knownUser = String(parsed.username).trim().toLowerCase();
      }
    } catch (e) {}
    var navExcludes = ['password_and_security', 'personal_details', 'connected_experiences', 'ad_preferences', 'payments', 'accounts_center', 'logging_in_with_accounts', 'help'];
    var candidates = Array.prototype.slice.call(scope.querySelectorAll('a, button, [role="button"], [role="link"]')).filter(function (el) {
      if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab, nav, [role="navigation"]')) return false;
      if (!isVisibleInDialog(el, scope === document.body ? null : scope)) return false;
      var r = el.getBoundingClientRect();
      if (r.width < 120 || r.height < 34 || r.height > 150) return false;
      var href = String(el.getAttribute('href') || '').toLowerCase();
      if (href && navExcludes.some(function (ex) { return href.indexOf(ex) !== -1 && href.indexOf('two_factor') === -1; })) return false;
      var t = (String(el.textContent || '') + ' ' + String(el.getAttribute('aria-label') || '')).replace(/\s+/g, ' ').trim().toLowerCase();
      if (!t || t.length > 140) return false;
      if (knownUser && t.indexOf(knownUser) !== -1) return true;
      return t.indexOf('instagram') !== -1 && t.indexOf('accounts center') === -1 && t.indexOf('центр аккаунтов') === -1;
    });
    if (!candidates.length) return null;
    if (knownUser) {
      var exactUser = candidates.find(function (el) {
        return String(el.textContent || '').toLowerCase().indexOf(knownUser) !== -1;
      });
      if (exactUser) return exactUser;
    }
    return candidates[0];
  }

  function findRevealKeyButton(dlg) {
    var scope = dlg || document;
    var dlgScope = (dlg && dlg !== document && dlg !== document.body) ? dlg : null;
    var btns = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], a')).filter(function (el) {
      if (el.closest && el.closest('#ig-autofill-panel, #igaf-fab')) return false;
      if (!isVisibleInDialog(el, dlgScope)) return false;
      var t = String(el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!t || t.length > 60) return false;
      return REVEAL_KEY_WORDS.some(function (w) { return t === w || t.indexOf(w) !== -1; });
    });
    return btns.length ? btns[0] : null;
  }

  function hasSavedAccountCardOrCreateBtn() {
    var candidates = document.querySelectorAll('button, [role="button"], a, [role="link"]');
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (!visibleFast(el)) continue;
      var t = String(el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (!t || t.length > 64) continue;
      if (USE_OTHER_PROFILE_WORDS.some(function (w) { return t.indexOf(w) !== -1; })) return true;
      if (SIGNUP_LINK_WORDS.some(function (w) { return t === w || (t.length <= 42 && t.indexOf(w) !== -1); })) return true;
    }
    return false;
  }

  function isLoggedOutLandingOrLoginPage() {
    if (!isMainInstagramHost()) return false;
    if (isHumanChallengePage() || isCookieConsentScreen(document) || findVisibleCodeInput(document) || isActualSignupFormPage() || isSignupCaptchaConfirmModal()) return false;
    var p = location.pathname || '/';
    if (/^\/accounts\/login/i.test(p)) return true;
    if (hasVisiblePasswordInput(document)) return true;
    var hasLoggedInNav = !!document.querySelector('nav, [role="navigation"], a[href="/direct/inbox/"], a[href*="/explore/"], a[href*="/reels/"], a[href*="/accounts/edit/"]');
    var loginOrSignupLink = document.querySelector('a[href*="/accounts/emailsignup"], a[href*="/accounts/login"]');
    if (!hasLoggedInNav && ((loginOrSignupLink && visibleFast(loginOrSignupLink)) || hasSavedAccountCardOrCreateBtn())) {
      return true;
    }
    return false;
  }

  function looksLikeLoggedInHome() {
    if (!isMainInstagramHost()) return false;
    if (isHumanChallengePage()) return false;
    if (isCookieConsentScreen(document)) return false;
    if (isSignupCaptchaConfirmModal()) return false;
    var p = location.pathname || '/';
    if (/^\/accounts\/(emailsignup|login|signup|logout)/i.test(p)) return false;
    if (/^\/(consent|privacy\/checks|cookies|cookie_consent)/i.test(p) || p.indexOf('/consent/') !== -1) return false;
    if (hasVisiblePasswordInput(document)) return false;
    if (findVisibleCodeInput(document)) return false;
    if (isLoggedOutLandingOrLoginPage()) return false;
    var hasLoggedInNav = !!document.querySelector('nav, [role="navigation"], a[href="/direct/inbox/"], a[href*="/explore/"], a[href*="/reels/"], a[href*="/accounts/edit/"]');
    if (/^\/accounts\/(onetap|onboarding)|^\/nux/i.test(p)) {
      return !hasSavedAccountCardOrCreateBtn();
    }
    var hasAuthLinks = !!document.querySelector('a[href*="/accounts/emailsignup"], a[href*="/accounts/login"]');
    if ((hasAuthLinks || hasSavedAccountCardOrCreateBtn()) && !hasLoggedInNav) return false;
    var hasArticle = !!document.querySelector('article');
    return hasLoggedInNav || (hasArticle && p === '/');
  }

  function findHamburgerMenuButton() {
    var EXCLUDE_META = ['meta', 'продукты', 'threads', 'ai studio'];
    var vw = window.innerWidth || document.documentElement.clientWidth || 1000;
    var rtl = isPageRtl();
    var svgs = Array.prototype.slice.call(document.querySelectorAll('svg')).filter(visibleFast);

    var best = null;
    var bestY = -1;
    for (var i = 0; i < svgs.length; i++) {
      var svg = svgs[i];
      var r = svg.getBoundingClientRect();
      var onSidebarEdge = rtl ? (r.right >= vw - 220) : (r.left <= 220);
      if (!onSidebarEdge || r.top < window.innerHeight * 0.45) continue;
      var lines = svg.querySelectorAll('line').length;
      var titleEl = svg.querySelector('title');
      var aria = (String(svg.getAttribute('aria-label') || '') + ' ' + String(titleEl ? titleEl.textContent : '')).trim().toLowerCase();
      var clickable = svg.closest('a, button, [role="button"]');
      if (!clickable || !visibleFast(clickable)) continue;
      var labelTxt = (String(clickable.textContent || '') + ' ' + String(clickable.getAttribute('aria-label') || '')).trim().toLowerCase();
      if (EXCLUDE_META.some(function (ex) { return aria.indexOf(ex) !== -1 || labelTxt.indexOf(ex) !== -1; })) continue;
      var isThreeLines = lines === 3;
      var matchesWord = MORE_WORDS.some(function (w) { return aria.indexOf(w) !== -1 || labelTxt === w || (labelTxt.length <= 24 && labelTxt.indexOf(w) !== -1); });
      if (isThreeLines || matchesWord) {
        if (r.top > bestY) { bestY = r.top; best = clickable; }
      }
    }
    return best;
  }

  function findLogoutMenuItem() {
    var vw = window.innerWidth || document.documentElement.clientWidth || 1000;
    var rtl = isPageRtl();
    var items = Array.prototype.slice.call(
      document.querySelectorAll('[role="menuitem"], [role="menu"] [role="button"], [role="dialog"] [role="button"], [role="button"], button')
    ).filter(function (el) {
      if (!visibleFast(el)) return false;
      var r = el.getBoundingClientRect();
      return r.width >= 70 && r.width <= 440 && r.height >= 24 && r.height <= 75;
    });
    for (var i = 0; i < items.length; i++) {
      var t = String(items[i].textContent || '').trim().toLowerCase();
      if (!t || CANCEL_WORDS.indexOf(t) !== -1) continue;
      if (LOGOUT_WORDS.some(function (w) { return t === w || (t.length <= 34 && t.indexOf(w) !== -1); })) {
        return items[i];
      }
    }
    var menus = Array.prototype.slice.call(document.querySelectorAll('[role="menu"], [role="dialog"]')).filter(function (m) {
      if (!visibleFast(m)) return false;
      var r = m.getBoundingClientRect();
      var nearSidebar = rtl ? (r.right > vw - 380) : (r.left < 380);
      return nearSidebar && r.height > 180 && r.width >= 180 && r.width <= 380;
    });
    if (menus.length) {
      var menu = menus[menus.length - 1];
      var menuBtns = Array.prototype.slice.call(menu.querySelectorAll('[role="menuitem"], [role="button"], button')).filter(visibleFast);
      if (menuBtns.length >= 4) {
        menuBtns.sort(function (a, b) { return a.getBoundingClientRect().top - b.getBoundingClientRect().top; });
        return menuBtns[menuBtns.length - 1];
      }
    }
    return null;
  }

  function dismissNotificationPopupIfBlocking() {
    var dialogs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"]')).filter(visibleFast);
    if (!dialogs.length) return false;
    var dlg = dialogs[dialogs.length - 1];
    var btns = Array.prototype.slice.call(dlg.querySelectorAll('button, [role="button"]')).filter(visibleFast);
    for (var i = 0; i < btns.length; i++) {
      var t = String(btns[i].textContent || '').trim().toLowerCase();
      if (NOT_NOW_WORDS.some(function (w) { return t === w || t.indexOf(w) !== -1; })) {
        realClick(btns[i]);
        return true;
      }
    }
    return false;
  }

  // Language-independent structural detector for the 2FA QR / Base32 Setup Key screen
  function hasVisibleQrOrSetupKey(dlg) {
    if (!dlg) return false;
    try {
      // 1) Visible spaced Base32 TOTP setup key (e.g. "ABCD EFGH IJKL MNOP" or 4+ groups of 4 uppercase Base32 chars)
      var rawParts = [];
      var walker = document.createTreeWalker(dlg, NodeFilter.SHOW_TEXT, null, false);
      var tn;
      while ((tn = walker.nextNode())) {
        var v = String(tn.nodeValue || '').trim();
        if (!v) continue;
        if (tn.parentElement && isVisibleInDialog(tn.parentElement, dlg)) rawParts.push(v);
      }
      var rawVisible = rawParts.join(' ');
      if (wxExtractBase32Key(rawVisible)) return true;

      // 2) Visible square QR <canvas> or QR <img>
      var qrMedia = dlg.querySelectorAll('canvas, img');
      for (var i = 0; i < qrMedia.length; i++) {
        var m = qrMedia[i];
        if (!isVisibleInDialog(m, dlg)) continue;
        var r = m.getBoundingClientRect();
        if (r.width >= 90 && r.height >= 90 && r.width <= 360 && Math.abs(r.width - r.height) <= 18) {
          if (m.tagName === 'CANVAS') return true;
          var src = String(m.getAttribute('src') || '').toLowerCase();
          var alt = String(m.getAttribute('alt') || '').toLowerCase();
          if (src.indexOf('qr') !== -1 || src.indexOf('data:image') === 0 || alt.indexOf('qr') !== -1) return true;
        }
      }
    } catch (e) {}
    return false;
  }

  // ---- AUTO-DETECT CURRENT ACCOUNTS CENTER SCREEN (VISIBLE SLIDE ONLY, 60+ LANGUAGES + STRUCTURAL FALLBACKS) ----
  function detectAccountsCenterScreen(dlg) {
    // -1) Cookie Consent overlay on Meta Accounts Center MUST be accepted first before any 2FA detection!
    if (isCookieConsentScreen(dlg) || isCookieConsentScreen(document)) {
      var acCookieBtn = findCookieAcceptButton(dlg) || findCookieAcceptButton(document);
      if (acCookieBtn) return { screen: 'COOKIE_CONSENT_ACCEPT', btn: acCookieBtn };
    }

    var txt = getVisibleDialogText(dlg);
    var normTxt = normDigits(txt);
    var codeInput = findVisibleCodeInput(dlg);
    // Count only radio inputs belonging to the CURRENT visible slide (ignore hidden previous Meta wizard slides!)
    var visibleRadios = Array.prototype.slice.call(dlg.querySelectorAll('input[type="radio"], [role="radio"]'))
      .filter(function (rad) {
        var row = (rad.closest && rad.closest('label, [role="radio"], [role="listitem"]')) || rad.parentElement || rad;
        return isVisibleInDialog(row, dlg);
      });

    // 0) PRIORITY #0 — Screen 10.✓: "Двухфакторная аутентификация настроена" + "Готово" (60+ languages)
    // Checked FIRST (strictly ABOVE QR Wait!) so hidden/off-screen previous Meta wizard slides can NEVER block Step 10 redirect!
    var exactDoneBtn = findButtonByExactWords(dlg, DONE_BTN_WORDS);
    var has2faDoneHeading = TWO_FA_DONE_PHRASES.some(function (p) { return txt.indexOf(p) !== -1; });
    var has2faProgressContext = Boolean(
      runtimeState.authCodeSubmitted ||
      autoSession.twofaKey ||
      runtimeState.lastAuthAttempts > 0 ||
      runtimeState.lastMethodAttempts > 0 ||
      txt.indexOf('two-factor') !== -1 ||
      txt.indexOf('двухфактор') !== -1 ||
      txt.indexOf('аутентификац') !== -1 ||
      txt.indexOf('authenticator') !== -1 ||
      txt.indexOf('2fa') !== -1
    );

    var enterCodeOnlyBtn = !codeInput
      ? findButtonByExactWords(dlg, ENTER_CODE_BTN_WORDS)
      : null;
    var hasQrPhrase = QR_SETUP_PHRASES.some(function (p) { return txt.indexOf(p) !== -1; });
    var isQrOrSetupView = !codeInput && (
      hasQrPhrase ||
      enterCodeOnlyBtn !== null ||
      hasVisibleQrOrSetupKey(dlg) ||
      extract2faKeyFromDialog(dlg) !== ''
    );
    var hasMethodWordsEarly = METHOD_SCREEN_PHRASES.some(function (p) { return txt.indexOf(p) !== -1; });
    var startBtnEarly = findButtonByExactWords(dlg, START_BTN_WORDS);

    if (!codeInput && (has2faDoneHeading || (exactDoneBtn !== null && !isQrOrSetupView && !hasMethodWordsEarly && !startBtnEarly && visibleRadios.length < 2 && has2faProgressContext))) {
      return { screen: 'TWO_FACTOR_DONE_10_CHECK', btn: exactDoneBtn };
    }

    // 1) QR / SETUP INSTRUCTIONS SCREEN ("Инструкции по настройке" / "Копировать ключ" / "Ввести код")
    if (isQrOrSetupView) {
      return { screen: 'TWO_FACTOR_QR_WAIT' };
    }

    // 2) Screen 9–10 vs Screen 5–7 (Code input screens — 60+ languages + localized digit-count & maxLength signals)
    if (codeInput) {
      var has8DigitHint =
        codeInput.maxLength === 8 ||
        /(?:^|[^0-9])8\s*-?\s*(?:digit|знач|cifr|dígit|stell|cijfer|cyfr|hanel|رقم|رقمی|অঙ্ক|अंक|chữ số|หลัก|桁|자리|位|ספר)/.test(normTxt) ||
        normTxt.indexOf('8-') !== -1;
      var has6DigitHint =
        codeInput.maxLength === 6 ||
        /(?:^|[^0-9])6\s*-?\s*(?:digit|знач|cifr|dígit|stell|cijfer|cyfr|hanel|رقم|رقمی|অঙ্ক|अंक|chữ số|หลัก|桁|자리|位|ספר)/.test(normTxt) ||
        normTxt.indexOf('6-') !== -1;

      // Once 2FA setup key has been captured or Step 8 Method was chosen, any 6-digit (non-8-digit) code input is ALWAYS Authenticator App 6-digit!
      if ((autoSession.twofaKey || runtimeState.lastMethodAttempts > 0) && !has8DigitHint) {
        return { screen: 'TWO_FACTOR_AUTH_6DIGIT', input: codeInput };
      }

      var hasGetNewCodeHint =
        Array.isArray(GET_NEW_CODE_WORDS) &&
        GET_NEW_CODE_WORDS.some(function (p) { return txt.indexOf(norm(p)) !== -1; });

      var hasAuthAppWords = AUTH_APP_SCREEN_PHRASES.some(function (p) { return txt.indexOf(p) !== -1; });

      var isEmailScreen =
        !has6DigitHint && (
          txt.indexOf('@') !== -1 ||
          has8DigitHint ||
          hasGetNewCodeHint ||
          EMAIL_SCREEN_PHRASES.some(function (p) { return txt.indexOf(p) !== -1; }) ||
          (!autoSession.twofaKey && (runtimeState.lastMethodAttempts || 0) === 0 && !hasAuthAppWords)
        );

      var isAuthAppScreen =
        !isEmailScreen && (
          has6DigitHint ||
          hasAuthAppWords
        );

      if (isAuthAppScreen || !isEmailScreen) {
        return { screen: 'TWO_FACTOR_AUTH_6DIGIT', input: codeInput };
      }
      return { screen: 'TWO_FACTOR_EMAIL_8DIGIT', input: codeInput };
    }

    // 3) Screen 8: Method Selection ("Помогите защитить свой аккаунт" / Authentication app + SMS/WhatsApp)
    var hasMethodWords = METHOD_SCREEN_PHRASES.some(function (p) { return txt.indexOf(p) !== -1; });

    if (visibleRadios.length >= 2 || hasMethodWords) {
      return { screen: 'TWO_FACTOR_METHOD_8', radios: visibleRadios };
    }

    // 4) Screen 4: Intro Start modal ("Начать" / "Get started") — strict 60+ language exact match!
    var startBtn = findButtonByExactWords(dlg, START_BTN_WORDS);
    if (startBtn) {
      return { screen: 'TWO_FACTOR_START_4', btn: startBtn };
    }

    // 5) Account picker list before Step 4 (works on both modern Meta divs and legacy listitems)
    var acctCard = findAccountsCenterAccountRow(dlg);
    if (acctCard) {
      return { screen: 'TWO_FACTOR_PICK_ACCOUNT', btn: acctCard };
    }

    return { screen: 'UNKNOWN' };
  }

  // ---- MULTILINGUAL + LANGUAGE-INDEPENDENT AUTO-RESEND HELPERS (6-DIGIT & 8-DIGIT OTP) ----
  var DIDNT_GET_CODE_WORDS = [
    "i didn't get the code", "i didnt get the code", "didn't get the code", "didnt get the code", "didn’t get the code",
    "কোড পাইনি", "কোড পাননি", "কোড আসেনি", "কোডটি পাইনি",
    "कोड नहीं मिला", "मुझे कोड नहीं मिला", "ਕੋਡ ਨਹੀਂ ਮਿਲਿਆ", "કોડ મળ્યો નથી",
    "コードが届かない", "コードを受け取っていません", "コードが届きません",
    "не получили код", "не пришел код", "не пришёл код", "я не получил код", "код не пришел",
    "no recibí el código", "no he recibido el código", "não recebi o código",
    "je n'ai pas reçu le code", "pas reçu le code", "code nicht erhalten", "habe keinen code erhalten",
    "kodu almadım", "kod gelmedi", "لم أتلق الرمز", "لم أحصل على الرمز", "لم يصلني الرمز",
    "tidak menerima kode", "saya tidak menerima kode", "không nhận được mã",
    "没有收到验证码", "沒收到驗證碼", "코드를 받지 못", "non ho ricevuto il codice",
    "nie otrzymałem kodu", "не отримали код", "ไม่ได้รับรหัส"
  ];
  var RESEND_CONFIRM_WORDS = [
    "resend confirmation code", "resend code", "send confirmation code again", "send code again", "get a new code",
    "কনফার্মেশন কোড আবার পাঠান", "কোড আবার পাঠান", "পুনরায় পাঠান", "আবার কোড পাঠান", "নতুন কোড",
    "कोड फिर से भेजें", "पुष्टिकरण कोड फिर से भेजें", "ਕੋਡ ਦੁਬਾਰਾ ਭੇਜੋ", "કોડ ફરીથી મોકલો",
    "確認コードを再送信", "コードを再送信", "再送信",
    "отправить код подтверждения повторно", "отправить код повторно", "отправить повторно", "повторно отправить",
    "reenviar código de confirmación", "reenviar código", "reenviar o código",
    "renvoyer le code de confirmation", "renvoyer le code",
    "bestätigungscode erneut senden", "code erneut senden",
    "onay kodunu tekrar gönder", "kodu tekrar gönder", "yeniden gönder",
    "إعادة إرسال رمز التأكيد", "إعادة إرسال الرمز",
    "kirim ulang kode konfirmasi", "kirim ulang kode", "hantar semula kod",
    "gửi lại mã xác nhận", "gửi lại mã",
    "重新发送验证码", "重新傳送驗證碼", "인증 코드 다시 보내기", "코드 다시 보내기",
    "invia nuovamente il codice", "wyślij kod ponownie", "надіслати код повторно", "ส่งรหัสอีกครั้ง"
  ];
  var CHANGE_CONTACT_WORDS = [
    "change mobile", "change email", "change phone", "change number", "update email",
    "মোবাইল নম্বর বা ইমেইল পরিবর্তন", "ইমেইল পরিবর্তন", "নম্বর পরিবর্তন",
    "मोबाइल नंबर या ईमेल बदलें", "ईमेल बदलें", "ਈਮੇਲ ਬਦਲੋ", "ઇમેઇલ બદલો",
    "電話番号またはメールアドレスを変更", "メールアドレスを変更",
    "изменить номер", "изменить электронный", "изменить эл", "сменить почту",
    "cambiar número", "cambiar correo", "alterar número", "alterar email",
    "modifier le numéro", "changer d'adresse", "mobilnummer oder e-mail ändern", "e-mail ändern",
    "cep telefonu numarasını veya e-postayı değiştir", "تغيير رقم", "تغيير البريد",
    "ubah nomor", "ubah email", "thay đổi số", "thay đổi email",
    "更改手机号", "更改電子郵件", "휴대폰 번호 또는 이메일 변경", "cambia numero", "zmień numer"
  ];
  var GET_NEW_CODE_WORDS = ['get a new code', 'get new code', 'request a new code', 'request new code', 'send a new code', 'send new code', 'new code', 'resend code', 'send code again', 'получить новый код', 'запросить новый код', 'новый код', 'отправить код повторно', 'отримати новий код', 'новий код', 'атрымаць новы код', 'новы код', 'получаване на нов код', 'нов код', 'преузми нови код', 'нови код', 'preuzmi novi kod', 'novi kod', 'жаңа код алу', 'жаңа код', 'yangi kod olish', 'yangi kod', 'obtener un código nuevo', 'solicitar un nuevo código', 'código nuevo', 'obtener nuevo código', 'obter um novo código', 'solicitar um novo código', 'novo código', 'obter novo código', 'obtenir un nouveau code', 'recevoir un nouveau code', 'nouveau code', 'demander un nouveau code', 'neuen code anfordern', 'neuen code erhalten', 'neuer code', 'neuen code senden', 'ottieni un nuovo codice', 'ricevi un nuovo codice', 'nuovo codice', 'richiedi un nuovo codice', 'nieuwe code opvragen', 'nieuwe code aanvragen', 'een nieuwe code ontvangen', 'nieuwe code', 'obtenir un codi nou', 'codi nou', 'obține un cod nou', 'cod nou', 'uzyskaj nowy kod', 'nowy kod', 'získat nový kód', 'nový kód', 'získať nový kód', 'új kód kérése', 'új kód', 'nabavi novi kod', 'pridobi novo kodo', 'nova koda', 'gauti naują kodą', 'naujas kodas', 'saņemt jaunu kodu', 'jauns kods', 'hangi uus kood', 'uus kood', 'merr një kod të ri', 'kod i ri', 'få en ny kod', 'ny kod', 'få en ny kode', 'få ny kode', 'ny kode', 'pyydä uusi koodi', 'hanki uusi koodi', 'uusi koodi', 'fáðu nýjan kóða', 'nýr kóði', 'λήψη νέου κωδικού', 'νέος κωδικός', 'yeni bir kod al', 'yeni kod al', 'yeni kod', 'yeni kod əldə et', 'მიიღეთ ახალი კოდი', 'ახალი კოდი', 'ստանալ նոր կոդ', 'նոր կոդ', 'الحصول على رمز جديد', 'إرسال رمز جديد', 'رمز جديد', 'دریافت کد جدید', 'کد جدید', 'نیا کوڈ حاصل کریں', 'نیا کوڈ', 'קבל קוד חדש', 'קבלת קוד חדש', 'קוד חדש', 'نوی کوډ ترلاسه کړئ', 'নতুন কোড পান', 'নতুন কোড নিন', 'নতুন কোড', 'আবার কোড পাঠান', 'অন্য কোড পান', 'नया कोड प्राप्त करें', 'नया कोड पाएं', 'नया कोड', 'नयाँ कोड प्राप्त गर्नुहोस्', 'नयाँ कोड', 'नवीन कोड मिळवा', 'नवीन कोड', 'નવો કોડ મેળવો', 'નવો કોડ', 'ਨਵਾਂ ਕੋਡ ਪ੍ਰਾਪਤ ਕਰੋ', 'ਨਵਾਂ ਕੋਡ', 'புதிய குறியீட்டைப் பெறுக', 'புதிய குறியீடு', 'కొత్త కోడ్ పొందండి', 'కొత్త కోడ్', 'ಹೊಸ ಕೋಡ್ ಪಡೆಯಿರಿ', 'ಹೊಸ ಕೋಡ್', 'പുതിയ കോಡ್ നേടുക', 'പുതിയ കോಡ್', 'නව කේතයක් ලබා ගන්න', 'නව කේතය', 'ନୂଆ କୋଡ୍ ପାଆନ୍ତୁ', 'ନୂଆ କୋଡ୍', 'dapatkan kode baru', 'kode baru', 'kirim ulang kode', 'dapatkan kod baharu', 'kod baharu', 'kumuha ng bagong code', 'bagong code', 'nhận mã mới', 'mã mới', 'gửi lại mã', 'รับรหัสใหม่', 'รหัสใหม่', 'ကုဒ်အသစ်ရယူရန်', 'ទទួលបានកូដថ្មី', 'ຮັບລະຫັດໃໝ່', '新しいコードを取得', '新しいコード', 'コードを再送信', '새 코드 받기', '새 코드', '获取新验证码', '获取新代码', '獲取新驗證碼', '獲取新代碼', 'pata msimbo mpya', 'kry ’n nuwe kode', 'አዲስ ኮድ ያግኙ', 'шинэ код авах'];

  function isInteractiveVisibleEl(el) {
    if (!el || !isVisible(el)) return false;
    if (!isButtonEnabled(el)) return false;
    try {
      var cs = window.getComputedStyle(el);
      if (cs.pointerEvents === 'none') return false;
      if (parseFloat(cs.opacity || '1') < 0.55) return false;
    } catch (e) {}
    return true;
  }

  function resolveClickableTarget(el) {
    if (!el) return null;
    var host = (el.closest && el.closest('button, [role="button"], a, [role="menuitem"], [role="listitem"], [tabindex="0"]')) || el;
    if (isInteractiveVisibleEl(host)) return host;
    return isInteractiveVisibleEl(el) ? el : null;
  }

  function findLeafTextClickable(scope, words, excludeEl, excludeWords) {
    var all = Array.prototype.slice.call(scope.querySelectorAll('span, div, p, a, button'));
    var matches = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!isVisible(el)) continue;
      if (excludeEl && (el === excludeEl || el.contains(excludeEl) || excludeEl.contains(el))) continue;
      if (el.querySelector && el.querySelector('input, textarea, select')) continue;
      var txt = norm(el.textContent || el.getAttribute('aria-label') || '');
      if (!txt || txt.length > 95) continue;
      if (excludeWords && excludeWords.some(function (w) { return txt.indexOf(norm(w)) !== -1; })) continue;
      if (!words.some(function (w) { return txt.indexOf(norm(w)) !== -1; })) continue;
      matches.push(el);
    }
    if (!matches.length) return null;
    // Prefer innermost (leaf) matching element so we never click a giant parent wrapper
    var leaf = matches.filter(function (a) {
      return !matches.some(function (b) { return b !== a && a.contains(b); });
    });
    for (var j = 0; j < leaf.length; j++) {
      var target = resolveClickableTarget(leaf[j]);
      if (target && !(excludeEl && (target === excludeEl || target.contains(excludeEl) || excludeEl.contains(target)))) {
        return target;
      }
    }
    return null;
  }

  function findStep2DidntGetCodeBtn(codeInput, contBtn) {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('button, [role="button"], a, [tabindex="0"]'));
    // 1) Multilingual text match on interactive controls first
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!isInteractiveVisibleEl(el)) continue;
      if (contBtn && (el === contBtn || el.contains(contBtn) || contBtn.contains(el))) continue;
      var txt = norm(el.textContent || el.getAttribute('aria-label') || '');
      if (!txt || txt.length > 90) continue;
      if (DIDNT_GET_CODE_WORDS.some(function (w) { return txt.indexOf(norm(w)) !== -1; })) {
        return el;
      }
    }
    // 1b) Mobile WebView fallback: leaf span/div text matching "I didn't get the code"
    var leafDidnt = findLeafTextClickable(document, DIDNT_GET_CODE_WORDS, contBtn, null);
    if (leafDidnt) return leafDidnt;

    // 2) Language-independent structural/positional fallback:
    // Full-width secondary button directly below the primary Continue button (and above "I already have an account" link)
    var anchorRect = (contBtn && contBtn.getBoundingClientRect) ? contBtn.getBoundingClientRect()
      : ((codeInput && codeInput.getBoundingClientRect) ? codeInput.getBoundingClientRect() : null);
    if (!anchorRect) return null;
    var candidates = [];
    for (var j = 0; j < nodes.length; j++) {
      var b = nodes[j];
      if (!isInteractiveVisibleEl(b)) continue;
      if (contBtn && (b === contBtn || b.contains(contBtn) || contBtn.contains(b))) continue;
      var tag = (b.tagName || '').toUpperCase();
      if (tag === 'A') continue;
      var r = b.getBoundingClientRect();
      if (r.width < 110 || r.height < 26 || r.height > 78) continue;
      if (r.top < anchorRect.bottom - 4 || r.top > anchorRect.bottom + 145) continue;
      var bt = norm(b.textContent || b.getAttribute('aria-label') || '');
      if (!bt || bt.length > 90) continue;
      if (bt.indexOf('already have') !== -1 || bt.indexOf('log in') !== -1 || bt.indexOf('already') !== -1) continue;
      candidates.push({ el: b, top: r.top });
    }
    if (candidates.length > 0) {
      candidates.sort(function (a, b) { return a.top - b.top; });
      return candidates[0].el;
    }
    return null;
  }

  function findStep2ResendModalOption() {
    // Locate active modal/sheet ("Didn't get the code?" with 2 rows: Resend confirmation code + Change mobile number or email)
    var dialogs = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"], [aria-modal="true"]'));
    var scopes = [];
    for (var di = dialogs.length - 1; di >= 0; di--) {
      if (isVisible(dialogs[di])) scopes.push(dialogs[di]);
    }
    if (runtimeState.step2ResendPendingModal) {
      scopes.push(document);
    }
    for (var si = 0; si < scopes.length; si++) {
      var scope = scopes[si];
      var nodes = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], [role="listitem"], [role="menuitem"], [tabindex="0"], a'));
      // 1) Explicit multilingual keyword match for "Resend confirmation code"
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!isInteractiveVisibleEl(el)) continue;
        var txt = norm(el.textContent || el.getAttribute('aria-label') || '');
        if (!txt || txt.length > 100) continue;
        if (CHANGE_CONTACT_WORDS.some(function (w) { return txt.indexOf(norm(w)) !== -1; })) continue;
        if (RESEND_CONFIRM_WORDS.some(function (w) { return txt.indexOf(norm(w)) !== -1; })) {
          return el;
        }
      }
      // 1b) Mobile sheet fallback: leaf span/div text matching "Resend confirmation code"
      var leafResend = findLeafTextClickable(scope, RESEND_CONFIRM_WORDS, null, CHANGE_CONTACT_WORDS);
      if (leafResend) return leafResend;

      // 2) Language-independent structural fallback: 2 stacked option rows inside modal/sheet -> ALWAYS pick the 1st (topmost) option!
      var isModalScope = scope !== document;
      if (isModalScope || runtimeState.step2ResendPendingModal) {
        var rows = [];
        for (var j = 0; j < nodes.length; j++) {
          var rowEl = nodes[j];
          if (!isInteractiveVisibleEl(rowEl)) continue;
          var r = rowEl.getBoundingClientRect();
          if (r.width < 120 || r.height < 30 || r.height > 96) continue;
          var rt = norm(rowEl.textContent || rowEl.getAttribute('aria-label') || '');
          if (!rt || rt.length < 3 || rt.length > 100) continue;
          if (rt === 'close' || rt === 'cancel' || rt === 'back' || rt === 'x') continue;
          if (CHANGE_CONTACT_WORDS.some(function (w) { return rt.indexOf(norm(w)) !== -1; })) continue;
          rows.push({ el: rowEl, top: r.top, bottom: r.bottom });
        }
        var leafRows = rows.filter(function (a) {
          return !rows.some(function (b) { return b.el !== a.el && a.el.contains(b.el); });
        });
        leafRows.sort(function (a, b) { return a.top - b.top; });
        if (leafRows.length >= 2) {
          var gap = leafRows[1].top - leafRows[0].bottom;
          if (gap >= -6 && gap <= 40) {
            return leafRows[0].el;
          }
        }
      }
    }
    return null;
  }

  function findTwoFactorGetNewCodeBtn(dlg, codeInput, contBtn) {
    var scope = dlg || document;
    var nodes = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], a, [tabindex="0"]'));
    // 1) Multilingual keyword match on interactive controls first
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!isInteractiveVisibleEl(el)) continue;
      if (contBtn && (el === contBtn || el.contains(contBtn) || contBtn.contains(el))) continue;
      var txt = norm(el.textContent || el.getAttribute('aria-label') || '');
      if (!txt || txt.length > 85) continue;
      if (GET_NEW_CODE_WORDS.some(function (w) { return txt.indexOf(norm(w)) !== -1; })) {
        return el;
      }
    }
    // 1b) Mobile WebView fallback: Meta often renders "↻ Get a new code" as a span/div without button role!
    var leafNewCode = findLeafTextClickable(scope, GET_NEW_CODE_WORDS, contBtn, null);
    if (leafNewCode) return leafNewCode;

    // 2) Language-independent structural/positional fallback:
    // Clickable inline button/row strictly between the Code input (below its bottom) and the Continue button (above its top)
    if (codeInput && codeInput.getBoundingClientRect) {
      var inpRect = codeInput.getBoundingClientRect();
      // Locate bottom-most Continue CTA via geometry only (Continue is disabled while code box is empty!)
      var ctaNodes = nodes.filter(function (b) {
        if (!isVisible(b) || (b.tagName || '').toUpperCase() === 'A') return false;
        var bt = norm(b.textContent || b.getAttribute('aria-label') || '');
        if (bt && GET_NEW_CODE_WORDS.some(function (w) { return bt.indexOf(norm(w)) !== -1; })) return false;
        var r = b.getBoundingClientRect();
        return r.width >= Math.max(150, inpRect.width * 0.55) && r.height >= 34 && r.top > inpRect.bottom + 32;
      }).sort(function (a, b) {
        return b.getBoundingClientRect().top - a.getBoundingClientRect().top;
      });
      var effectiveCont = ctaNodes.length > 0 ? ctaNodes[0] : contBtn;
      var contTop = (effectiveCont && effectiveCont.getBoundingClientRect) ? effectiveCont.getBoundingClientRect().top : (inpRect.bottom + 145);
      var midNodes = Array.prototype.slice.call(scope.querySelectorAll('button, [role="button"], a, [tabindex="0"], div, span'));
      var midCandidates = [];
      for (var j = 0; j < midNodes.length; j++) {
        var b = midNodes[j];
        if (!isInteractiveVisibleEl(b)) continue;
        if (effectiveCont && (b === effectiveCont || b.contains(effectiveCont) || effectiveCont.contains(b))) continue;
        if (b.querySelector && b.querySelector('input, textarea')) continue;
        var r = b.getBoundingClientRect();
        if (r.width < 36 || r.height < 16 || r.height > 72) continue;
        if (r.top < inpRect.bottom - 2 || r.bottom > contTop - 2) continue;
        var bt = norm(b.textContent || b.getAttribute('aria-label') || '');
        if (!bt || bt.length < 3 || bt.length > 85) continue;
        if (bt === 'close' || bt === 'back' || bt === 'x') continue;
        var tag = (b.tagName || '').toUpperCase();
        var isExplicit = tag === 'BUTTON' || tag === 'A' || b.getAttribute('role') === 'button' || b.getAttribute('tabindex') === '0';
        var hasSvg = !!(b.querySelector && b.querySelector('svg'));
        var isPointer = false;
        try { isPointer = window.getComputedStyle(b).cursor === 'pointer'; } catch (e) {}
        if (!isExplicit && !hasSvg && !isPointer) continue;
        midCandidates.push({ el: b, top: r.top, hasSvg: hasSvg, isExplicit: isExplicit });
      }
      var expMid = midCandidates.filter(function (a) { return a.isExplicit; });
      var poolMid = expMid.length > 0 ? expMid : midCandidates;
      var leafMid = poolMid.filter(function (a) {
        return !poolMid.some(function (b) { return b.el !== a.el && a.el.contains(b.el); });
      });
      if (leafMid.length > 0) {
        leafMid.sort(function (a, b) {
          if (a.isExplicit !== b.isExplicit) return a.isExplicit ? -1 : 1;
          if (a.hasSvg !== b.hasSvg) return a.hasSvg ? -1 : 1;
          return a.top - b.top;
        });
        return resolveClickableTarget(leafMid[0].el) || leafMid[0].el;
      }
    }
    return null;
  }

  // ---- AUTO-DETECT CURRENT www.instagram.com SCREEN ----
  function detectMainInstagramScreen() {
    var p = location.pathname || '/';

    // 0a) Human-Verification / Checkpoint screen ("подтвердите, что вы — человек" / "confirm you're human")
    // Immediately log out via direct https://www.instagram.com/accounts/logout/ link!
    if (isHumanChallengePage()) {
      return { screen: 'HUMAN_CHALLENGE_DIRECT_LOGOUT' };
    }

    // 0b) Direct /accounts/logout/ route — if Instagram displays a Log out confirm button, detect it immediately
    if (/^\/accounts\/logout/i.test(p)) {
      var confirmBtn = findHumanLogoutConfirmButton() || findLogoutMenuItem();
      if (confirmBtn) return { screen: 'DIRECT_LOGOUT_CONFIRM', btn: confirmBtn };
      return { screen: 'DIRECT_LOGOUT_PENDING' };
    }

    // 0c) Cookie Consent page/modal (/consent/, /privacy/checks/, or "Allow all cookies" dialog)
    // MUST run BEFORE Login/Home/Step3 so cookies consent never traps the user or burns step3RedirectDone!
    if (isCookieConsentScreen(document)) {
      var cookieBtn = findCookieAcceptButton(document);
      if (cookieBtn) return { screen: 'COOKIE_CONSENT_ACCEPT', btn: cookieBtn };
      return { screen: 'UNKNOWN' };
    }

    // 0d) reCAPTCHA Enterprise confirmation modal ("Help us confirm it's you")
    // MUST run BEFORE Signup Code / Signup Form / Login so tool waits calmly until reCAPTCHA is solved, then auto-clicks Next!
    if (isSignupCaptchaConfirmModal()) {
      disarmLogout('Signup reCAPTCHA confirm modal active');
      return { screen: 'SIGNUP_CAPTCHA_CONFIRM', btn: findCaptchaConfirmButton() };
    }

    // 0e) Step 2 "Didn't get the code?" modal/sheet -> ONLY when NOT on Step 1 password form AND modal/dialog is actually open!
    if (!hasVisiblePasswordInput(document) && !runtimeState.step2Submitted && (runtimeState.step2ResendPendingModal || !!document.querySelector('[role="dialog"], [aria-modal="true"]'))) {
      var resendOptBtn = findStep2ResendModalOption();
      if (resendOptBtn) {
        disarmLogout('Step 2 resend confirmation modal active');
        return { screen: 'SIGNUP_RESEND_MODAL_2', btn: resendOptBtn };
      }
    }

    // 1) Visible verification code input -> Step 2 (MUST check BEFORE /accounts/emailsignup URL check,
    // because Instagram SPA keeps URL at /accounts/emailsignup/ on Step 2!)
    var codeInp = findVisibleCodeInput(document);
    if (codeInp) {
      disarmLogout('Step 2 verification code input visible');
      return { screen: 'SIGNUP_CODE_2', input: codeInp };
    }

    // 2) Actual Signup Form page (/accounts/emailsignup/ or signup inputs present) -> Step 1
    if (isActualSignupFormPage()) {
      disarmLogout('Signup/login route active');
      return { screen: 'SIGNUP_FORM_1' };
    }

    // 3) Login page (/accounts/login) or logged-out root landing page with Login form -> redirect to /accounts/emailsignup/
    if (isLoggedOutLandingOrLoginPage()) {
      disarmLogout('Login page active');
      return { screen: 'LOGIN_REDIRECT_TO_SIGNUP' };
    }

    // 4) Final Logout runs ONLY when strictly armed by Screen 10.✓ (never during signup or from stale authCode flags!)
    if (isLogoutStrictlyArmed() && !/^\/accounts\/(emailsignup|signup|login|logout)/i.test(p)) {
      return { screen: 'LOGOUT_DIRECT_LINK' };
    }

    // Otherwise ensure LOGOUT_PHASE is never stuck
    if (runtimeState.phase === PHASES.LOGOUT_PHASE) {
      disarmLogout('Logout arm expired');
    }

    // HARD ANTI-LOOP GUARD: NEVER jump back to Step 3 (2FA) once Step 3 already ran OR 2FA code was submitted OR Step 10.✓ completed!
    if (runtimeState.step3RedirectDone || runtimeState.authCodeSubmitted || runtimeState.step10RedirectDone || readLogoutArmTs() > 0) {
      return { screen: 'UNKNOWN' };
    }

    // 5) Step 3: Logged-in Home Feed -> Redirect ONCE to Step 3 2FA link (NEVER repeats!)
    if (looksLikeLoggedInHome()) {
      return { screen: 'HOME_REDIRECT_3' };
    }

    return { screen: 'UNKNOWN' };
  }

  var stepTickBusy = false;

  async function automationTick() {
    if (!storageHydrated || !licenseState.valid) {
      if (!isRuntimePlatformMatched() || platformLockBlocked) syncLicenseUI();
      return;
    }
    if (!isRuntimePlatformMatched() || platformLockBlocked) {
      clearLicenseCache();
      licenseState.valid = false;
      if (runtimeState.running) stopAutomation(platformBlockedReason || getPlatformBlockMessage());
      syncLicenseUI();
      return;
    }
    if (!runtimeState.running || stepTickBusy) return;
    if (fillingSignupNow) {
      if (!(isMainInstagramHost() && (isHumanChallengePage() || isSignupCaptchaConfirmModal()))) return;
      fillingSignupNow = false;
    }
    stepTickBusy = true;
    var myToken = runToken;
    var myStopSig = stopSignal;

    try {
      var now = Date.now();

      // =====================================================================
      // MAIN INSTAGRAM HOST (Human-Challenge Auto-Logout + Steps 1, 2, 3, 11, 12)
      // =====================================================================
      if (isMainInstagramHost()) {
        var main = detectMainInstagramScreen();

        // HUMAN-VERIFICATION SCREEN -> Respect Auto Next + Human Auto-Skip switches!
        if (main.screen === 'HUMAN_CHALLENGE_DIRECT_LOGOUT') {
          if (now - lastHumanChallengeHandledAt < 3000) return;
          lastHumanChallengeHandledAt = now;
          var wasAuto = !!autoSession.active;
          if (wasAuto) {
            var failedEmail = (autoSession.currentMail && autoSession.currentMail.email)
              ? String(autoSession.currentMail.email)
              : ((autoSession.currentAcct && autoSession.currentAcct.email) ? String(autoSession.currentAcct.email) : '');
            recordCurrentMailToFailed('Human verification');
            var consumed = consumeCurrentAutoMailFromQueue();
            var remCount = consumed.remaining.length;
            var allowAutoSkipNext = !!extSettings.autoNextAccount && !!extSettings.autoSkipHuman;
            if (allowAutoSkipNext) {
              if (remCount > 0) {
                await completeWorkflowAndReset('Human check — Auto-Skipping to next mail (' + remCount + ' left)...', false, true);
              } else {
                await completeWorkflowAndReset('Human check — queue finished, logging out...', true, true);
              }
              log('Human challenge detected (Auto-Skip ON) -> navigating to ' + DIRECT_LOGOUT_URL);
              window.location.href = DIRECT_LOGOUT_URL;
              return;
            }
            if (!extSettings.autoNextAccount && extSettings.autoSkipHuman) {
              await completeWorkflowAndReset('Human check — logged out (Auto Next OFF).', true, true);
              log('Human challenge detected (Auto Next OFF, Human Auto-Skip ON) -> logging out and stopping.');
              window.location.href = DIRECT_LOGOUT_URL;
              return;
            }
            // Human Auto-Skip is OFF (or Auto Next is OFF) -> STOP & ask permission!
            runToken++;
            stopSignal++;
            manualStopAt = Date.now();
            fillingSignupNow = false;
            if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
            autoSession.active = false;
            autoSession.pendingNextAfterLogout = false;
            autoSession.currentMail = null;
            autoSession.currentAcct = null;
            autoSession.activeAccountSig = '';
            autoSession.pendingHumanPrompt = {
              email: failedEmail,
              remainingCount: remCount,
              autoNextAccount: !!extSettings.autoNextAccount,
              autoSkipHuman: !!extSettings.autoSkipHuman
            };
            runtimeState.running = false;
            runtimeState.phase = PHASES.STOPPED;
            runtimeState.logoutArmed = false;
            runtimeState.logoutArmedAt = 0;
            runtimeState.activeAccountSig = '';
            runtimeState.statusLabel = 'Human Verification detected — stopped (' + remCount + ' mail(s) left).';
            await flushClearedStateToStorageAsync(JSON.stringify(runtimeState), consumed.remainingText, 'auto');
            syncSettingsUI();
            renderHumanPromptUI();
            updatePanelUI(runtimeState.statusLabel);
            log('Human challenge detected -> paused for user permission (' + remCount + ' mail(s) left).');
            try {
              if (isWxAndroidAppHost() && typeof window.WXAndroid.onHumanVerification === 'function') {
                window.WXAndroid.onHumanVerification(JSON.stringify(autoSession.pendingHumanPrompt));
              }
            } catch (e) {}
            return;
          } else {
            await clearAndResetAll('Human check — logging out via link...');
            log('Human challenge detected -> navigating directly to ' + DIRECT_LOGOUT_URL);
            window.location.href = DIRECT_LOGOUT_URL;
            return;
          }
        }

        if (main.screen === 'DIRECT_LOGOUT_CONFIRM') {
          if (now - runtimeState.lastLogoutClickAt > 1500) {
            runtimeState.lastLogoutClickAt = now;
            setStatusLabel('Confirming direct logout...');
            await safeClickButton(main.btn, myToken, myStopSig);
          }
          return;
        }

        if (main.screen === 'DIRECT_LOGOUT_PENDING') {
          setStatusLabel('Logging out via Instagram link...');
          return;
        }

        // COOKIE CONSENT PAGE / MODAL -> Auto-accept cookies & unlock Step 3 2FA redirect!
        if (main.screen === 'COOKIE_CONSENT_ACCEPT') {
          if (now - (runtimeState.lastCookieAcceptAt || 0) >= 1800) {
            runtimeState.lastCookieAcceptAt = now;
            if (!runtimeState.authCodeSubmitted && !runtimeState.step10RedirectDone && !isLogoutStrictlyArmed()) {
              runtimeState.step3RedirectDone = false;
              runtimeState.lastStep3RedirectAt = 0;
              await setBgWorkflowFlags({ step3Done: false });
            }
            saveState();
            setStatusLabel('Accepting Instagram cookies — preparing 2FA redirect...');
            log('Cookie Consent detected on Instagram -> clicking "' + String(main.btn.textContent || '').trim() + '" and unlocking Step 3 2FA.');
            await safeClickButton(main.btn, myToken, myStopSig);
          }
          return;
        }

        // RECAPTCHA CONFIRMATION MODAL -> Wait patiently while locked, auto-click Next when unlocked!
        if (main.screen === 'SIGNUP_CAPTCHA_CONFIRM') {
          if (main.btn && isButtonEnabled(main.btn)) {
            if (now - (runtimeState.lastCaptchaConfirmClickAt || 0) >= 2500) {
              runtimeState.lastCaptchaConfirmClickAt = now;
              runtimeState.signupSubmitted = true;
              saveState();
              setStatusLabel('reCAPTCHA solved — clicking Next...');
              log('Step 1.5: reCAPTCHA solved -> clicking "' + String(main.btn.textContent || main.btn.value || 'Next').trim() + '"');
              await safeClickButton(main.btn, myToken, myStopSig);
            }
          } else {
            setStatusLabel('Step 1.5: Complete reCAPTCHA — auto-clicks Next when unlocked...');
          }
          return;
        }

        // AUTO-REDIRECT FROM LOGIN / LOGGED-OUT LANDING PAGE TO /accounts/emailsignup/
        if (main.screen === 'LOGIN_REDIRECT_TO_SIGNUP') {
          if (now - (runtimeState.lastSignupRedirectAt || 0) > 2500) {
            runtimeState.lastSignupRedirectAt = now;
            runtimeState.signupSubmitted = false;
            setStatusLabel('Step 1: Opening Instagram Signup page...');
            await saveStateAsync();
            var signupTarget = wxBuildInstagramUrlPreservingLang('https://www.instagram.com/accounts/emailsignup/');
            log('Step 1: On login/landing page -> redirecting to ' + signupTarget);
            window.location.href = signupTarget;
          }
          return;
        }

        // STEP 1: Signup Form on /accounts/emailsignup/ -> Auto-fill & submit once loaded
        if (main.screen === 'SIGNUP_FORM_1') {
          if (!fillingSignupNow && !runtimeState.signupSubmitted && (now - (runtimeState.lastSignupFillAt || 0) > 2500)) {
            var formInputs = visibleInputs();
            if (formInputs.length >= 2 || hasVisiblePasswordInput(document)) {
              runtimeState.lastSignupFillAt = now;
              saveState();
              var wantSub = CONFIG.AUTO_SUBMIT_DEFAULT && extSettings.logoutMode !== 'auto_fill';
              if (autoSession.active) {
                if (!autoSession.currentAcct && autoSession.index < (autoSession.queue || []).length) {
                  await startAutoMailItemAt(autoSession.index, wantSub);
                } else if (autoSession.currentAcct) {
                  var autoDob = wxPickAdultDob(extSettings.dob || CONFIG.DEFAULT_DOB);
                  await fillSignupFormAndSubmit(autoSession.currentAcct, autoDob, wantSub, myToken);
                }
              } else {
                var manualData = parseList(textarea ? textarea.value : '');
                if (manualData.password || manualData.email || manualData.username) {
                  await fillSignupFormAndSubmit(manualData, dobInput ? dobInput.value : CONFIG.DEFAULT_DOB, wantSub, myToken);
                }
              }
            }
          }
          return;
        }

        // STEP 2 RESEND MODAL ("Didn't get the code?" -> 1st option "Resend confirmation code")
        if (main.screen === 'SIGNUP_RESEND_MODAL_2') {
          if (now - (runtimeState.step2LastResendDoneAt || 0) < 2500) {
            return;
          }
          runtimeState.step2ResendCount = (runtimeState.step2ResendCount || 0) + 1;
          runtimeState.step2LastResendDoneAt = Date.now();
          runtimeState.step2ResendPendingModal = false;
          runtimeState.step2DidntGetClickAt = 0;
          runtimeState.step2DidntGetClickAttempts = 0;
          saveState();
          setStatusLabel('Step 2: Waiting for 6-digit code (resend ' + runtimeState.step2ResendCount + '/2)...');
          log('Step 2: Clicking 1st resend modal option "' + String(main.btn.textContent || '').trim() + '" (' + runtimeState.step2ResendCount + '/2)');
          await safeClickButton(main.btn, myToken, myStopSig);
          return;
        }

        // STEP 2: 6-Digit Signup Verification Code -> STRICT ONE-SHOT Continue click + Auto-Resend (30s first, then +10s, max 2)!
        // Once Continue is clicked, NEVER check the 6-digit box again and NEVER click again — ONLY wait for the next page (Step 3)!
        if (main.screen === 'SIGNUP_CODE_2') {
          if (runtimeState.step2Submitted) {
            setStatusLabel('Step 2: Continue clicked — waiting for next page...');
            return;
          }
          var d6s = onlyDigits(main.input.value || '');
          if (d6s.length < CONFIG.SIGNUP_CODE_LEN) {
            if (autoSession.active && autoSession.currentMail) {
              await tryAutoFillOtpFromInbox(main.input, CONFIG.SIGNUP_CODE_LEN, 'Step 2');
              d6s = onlyDigits(main.input.value || '');
            }
            if (d6s.length < CONFIG.SIGNUP_CODE_LEN) {
              // Auto-resend 6-digit code (Manual / Auto OTP / Auto TG): 1st at 30s, 2nd at +10s (max 2, zero double-click)
              if (d6s.length === 0 && !window.__wxNativeAutoResend) {
                if (!runtimeState.step2FirstSeenAt) {
                  runtimeState.step2FirstSeenAt = now;
                  saveState();
                }
                var s2Resends = runtimeState.step2ResendCount || 0;
                if (s2Resends < 2) {
                  var s2WaitMs = s2Resends === 0 ? 30000 : 10000;
                  var s2Anchor = s2Resends === 0 ? runtimeState.step2FirstSeenAt : (runtimeState.step2LastResendDoneAt || runtimeState.step2FirstSeenAt);
                  if (s2Anchor > 0 && (now - s2Anchor) >= s2WaitMs) {
                    var sinceDidntClick = now - (runtimeState.step2DidntGetClickAt || 0);
                    if (!runtimeState.step2ResendPendingModal || sinceDidntClick >= 3200) {
                      if ((runtimeState.step2DidntGetClickAttempts || 0) < 2) {
                        var contBtnRef = findPrimaryActionButton(document, CONTINUE_NEXT_WORDS, EXCLUDE_SECONDARY_WORDS);
                        var didntBtn = findStep2DidntGetCodeBtn(main.input, contBtnRef);
                        if (didntBtn) {
                          runtimeState.step2ResendPendingModal = true;
                          runtimeState.step2DidntGetClickAt = Date.now();
                          runtimeState.step2DidntGetClickAttempts = (runtimeState.step2DidntGetClickAttempts || 0) + 1;
                          saveState();
                          setStatusLabel('Step 2: Waiting for 6-digit code (opening resend ' + (s2Resends + 1) + '/2)...');
                          log('Step 2: No 6-digit code after ' + Math.round(s2WaitMs / 1000) + 's — clicking "' + String(didntBtn.textContent || '').trim() + '" (resend ' + (s2Resends + 1) + '/2, attempt ' + runtimeState.step2DidntGetClickAttempts + ')');
                          await safeClickButton(didntBtn, myToken, myStopSig);
                          return;
                        }
                      } else {
                        // Direct-resend fallback (if no secondary modal opened after 2 clean attempts)
                        runtimeState.step2ResendCount = s2Resends + 1;
                        runtimeState.step2LastResendDoneAt = Date.now();
                        runtimeState.step2ResendPendingModal = false;
                        runtimeState.step2DidntGetClickAt = 0;
                        runtimeState.step2DidntGetClickAttempts = 0;
                        saveState();
                      }
                    }
                  }
                }
              }
              setStatusLabel('Step 2: Waiting for 6-digit code...');
              return;
            }
          }
          if (d6s.length === CONFIG.SIGNUP_CODE_LEN) {
            await sleep(250);
            if (!isActiveRun(myToken) || runtimeState.step2Submitted) return;
            if (onlyDigits(main.input.value || '') !== d6s) return;
            var contBtn = findPrimaryActionButton(
              document,
              CONTINUE_NEXT_WORDS,
              EXCLUDE_SECONDARY_WORDS
            );
            if (contBtn && isButtonEnabled(contBtn)) {
              runtimeState.step2Submitted = true;
              runtimeState.step3RedirectDone = false;
              runtimeState.authCodeSubmitted = false;
              runtimeState.step10RedirectDone = false;
              runtimeState.logoutArmed = false;
              runtimeState.logoutArmedAt = 0;
              clearCookie(LOGOUT_ARM_COOKIE);
              runtimeState.lastSignupCode = d6s;
              runtimeState.lastSignupClickAt = Date.now();
              await resetBgWorkflowFlags();
              await saveStateAsync();
              setStatusLabel('Step 2: Continue clicked — waiting for next page...');
              log('Step 2: One-shot clicking "' + String(contBtn.textContent || '').trim() + '" for code ' + d6s + ' — now waiting only for next page.');
              await safeClickButton(contBtn, myToken, myStopSig);
            }
          }
          return;
        }

        // STEP 3: Home feed reached -> Auto-redirect STRICTLY ONCE to Meta Accounts Center 2FA link (NEVER loops back!)
        if (main.screen === 'HOME_REDIRECT_3') {
          if (runtimeState.step3RedirectDone || runtimeState.authCodeSubmitted || runtimeState.step10RedirectDone || now - runtimeState.lastStep3RedirectAt < 3500) return;
          runtimeState.lastStep3RedirectAt = now;
          runtimeState.step3RedirectDone = true;
          runtimeState.logoutArmed = false;
          runtimeState.logoutArmedAt = 0;
          runtimeState.step10RedirectDone = false;
          runtimeState.lastStartAttempts = 0;
          runtimeState.lastMethodAttempts = 0;
          runtimeState.phase = PHASES.SIGNUP_AND_2FA;
          runtimeState.running = true;
          runtimeState.statusLabel = 'Step 3: Home detected — redirecting to 2FA (one-shot)...';
          await setBgWorkflowFlags({ step3Done: true });
          await saveStateAsync();
          log('Step 3: Logged-in home detected -> one-shot redirecting to 2FA link: ' + CONFIG.STEP3_REDIRECT_URL);
          await sleep(400);
          if (!isActiveRun(myToken) || stopSignal !== myStopSig) return;
          window.location.href = CONFIG.STEP3_REDIRECT_URL;
          return;
        }

        // FINAL DIRECT LINK LOGOUT (ONLY after 2FA!) -> Auto-copy FULL Home cookies FIRST, settle 450ms, reset state, then open https://www.instagram.com/accounts/logout/!
        if (main.screen === 'LOGOUT_DIRECT_LINK') {
          if (!isLogoutStrictlyArmed()) return;
          if (now - runtimeState.lastLogoutClickAt > 2000) {
            runtimeState.lastLogoutClickAt = now;
            setStatusLabel('Work complete — copying full cookies before logout...');
            await autoCopyHomeCookiesBeforeLogout('Final pre-logout');
            if (!isActiveRun(myToken) || !isLogoutStrictlyArmed() || stopSignal !== myStopSig) return;
            if (extSettings.logoutMode === 'manual_logout') {
              await completeWorkflowAndReset('2FA & Cookies saved — Account Details cleared & stopped.', true);
              return;
            }
            // Wait briefly so OS clipboard & Vault write finish cleanly BEFORE navigating to logout link
            await sleep(450);
            if (!isActiveRun(myToken) || !isLogoutStrictlyArmed() || stopSignal !== myStopSig) return;
            setStatusLabel('Cookies copied — logging out via link...');
            log('Final Logout: Full cookies copied -> resetting state & navigating to ' + DIRECT_LOGOUT_URL);
            await completeWorkflowAndReset();
            window.location.href = DIRECT_LOGOUT_URL;
          }
          return;
        }
        return;
      }

      // =====================================================================
      // ACCOUNTS CENTER HOST (Steps 4, 5–7, 8, QR Hands-Off, 9–10, 10.✓)
      // =====================================================================
      if (isAccountsCenterHost()) {
        var dlg = getActiveDialog();
        var ac = detectAccountsCenterScreen(dlg);

        // COOKIE CONSENT ON ACCOUNTS CENTER -> Auto-accept so 2FA wizard loads immediately!
        if (ac.screen === 'COOKIE_CONSENT_ACCEPT') {
          if (now - (runtimeState.lastCookieAcceptAt || 0) >= 1800) {
            runtimeState.lastCookieAcceptAt = now;
            saveState();
            setStatusLabel('Accepting Meta cookies for 2FA setup...');
            log('Cookie Consent detected on Accounts Center -> clicking "' + String(ac.btn.textContent || '').trim() + '"');
            await safeClickButton(ac.btn, myToken, myStopSig);
          }
          return;
        }

        // SCREEN 10.✓: "Двухфакторная аутентификация настроена" + "Готово" -> SAVE ACCOUNT/COOKIES & DIRECT LOGOUT IMMEDIATELY WITHOUT VISITING HOME PAGE FIRST!
        if (ac.screen === 'TWO_FACTOR_DONE_10_CHECK') {
          if (runtimeState.step10RedirectDone || now - runtimeState.lastStep10RedirectAt < 8000) {
            return;
          }
          runtimeState.step3RedirectDone = true;
          runtimeState.authCodeSubmitted = true;
          runtimeState.step10RedirectDone = true;
          runtimeState.lastStep10RedirectAt = now;
          runtimeState.logoutArmed = true;
          runtimeState.logoutArmedAt = Date.now();
          autoSession.twofaDone = true;
          persistAutoSession();
          runtimeState.logoutWaitStartedAt = 0;
          runtimeState.lastMenuAttempts = 0;
          runtimeState.cookiesCopiedBeforeLogout = false;
          runtimeState.phase = PHASES.LOGOUT_PHASE;
          runtimeState.running = true;
          runtimeState.statusLabel = 'Step 10.✓: 2FA enabled — saving account & logging out directly...';
          writeCookie(LOGOUT_ARM_COOKIE, String(runtimeState.logoutArmedAt), 180);
          await setBgWorkflowFlags({
            step3Done: true,
            authCodeSubmitted: true,
            step10Done: true,
            logoutArmed: true,
            logoutArmedAt: runtimeState.logoutArmedAt
          });
          await saveStateAsync();
          if (ac.btn && isButtonEnabled(ac.btn)) {
            realClick(ac.btn);
          }
          await autoCopyHomeCookiesBeforeLogout('Step 10 2FA Done pre-logout');
          if (!isActiveRun(myToken) || stopSignal !== myStopSig) return;
          if (extSettings.logoutMode === 'manual_logout' || extSettings.logoutMode === 'auto_fill') {
            await completeWorkflowAndReset('2FA & Account saved — Account Details cleared & stopped.', true);
            return;
          }
          await sleep(350);
          if (!isActiveRun(myToken) || stopSignal !== myStopSig) return;
          setStatusLabel('2FA Done — logging out directly...');
          log('Screen 10.✓ ("Двухфакторная аутентификация настроена" / "Готово") detected -> direct logout via ' + DIRECT_LOGOUT_URL + ' (replaces legacy ' + CONFIG.STEP10_REDIRECT_URL + '#igaf_logout=1)');
          await completeWorkflowAndReset();
          window.location.href = DIRECT_LOGOUT_URL;
          return;
        }

        // QR / SETUP KEY SCREEN -> Copy Base32 2FA key to clipboard, then click Enter/Next to advance to 6-digit screen when Auto 2FA is ON
        if (ac.screen === 'TWO_FACTOR_QR_WAIT') {
          if (runtimeState.step10RedirectDone || runtimeState.authCodeSubmitted) {
            runtimeState.step10RedirectDone = false;
            runtimeState.authCodeSubmitted = false;
            saveState();
          }
          var extractedKey = extract2faKeyFromDialog(dlg);
          if (!extractedKey && (now - (autoSession.lastRevealKeyClickAt || 0) >= 2200)) {
            var revealBtn = findRevealKeyButton(dlg);
            if (revealBtn && isButtonEnabled(revealBtn)) {
              autoSession.lastRevealKeyClickAt = now;
              setStatusLabel('2FA Setup: Revealing Base32 setup key...');
              await safeClickButton(revealBtn, myToken, myStopSig);
              return;
            }
          }
          if (extractedKey && extractedKey !== autoSession.twofaKey) {
            autoSession.twofaKey = extractedKey;
            persistAutoSession();
            syncSettingsUI();
            await copyTextToClipboard(extractedKey);
            log('2FA Key captured & copied to clipboard: ' + extractedKey);
          }
          if (extSettings.autoTotp && autoSession.twofaKey && (now - (autoSession.lastQrActionAt || 0) >= 1400)) {
            autoSession.lastQrActionAt = now;
            await copyTextToClipboard(autoSession.twofaKey);
            var enterCodeBtn =
              findButtonByExactWords(dlg, ENTER_CODE_BTN_WORDS.concat(CONTINUE_NEXT_WORDS), EXCLUDE_SECONDARY_WORDS) ||
              findPrimaryActionButton(dlg, ENTER_CODE_BTN_WORDS.concat(CONTINUE_NEXT_WORDS, ['ввести код', 'enter code', 'next', 'continue']), EXCLUDE_SECONDARY_WORDS);
            if (enterCodeBtn && isButtonEnabled(enterCodeBtn)) {
              setStatusLabel('Auto 2FA: Key copied — clicking Next to open 6-digit code...');
              await safeClickButton(enterCodeBtn, myToken, myStopSig);
              return;
            }
          }
          setStatusLabel(autoSession.twofaKey ? ('2FA Key Copied: ' + autoSession.twofaKey.slice(0, 8) + '...') : 'QR / Setup Key — copy key & continue');
          return;
        }

        // SCREEN 9–10: 6-Digit Authenticator Code -> Sync UTC clock, wait if <=5s left in 30s window, auto-compute & paste RFC 6238 TOTP, auto-refresh on rollover
        if (ac.screen === 'TWO_FACTOR_AUTH_6DIGIT') {
          if (runtimeState.step10RedirectDone) {
            runtimeState.step10RedirectDone = false;
            saveState();
          }
          if (!autoSession.twofaKey) {
            var lateKey = extract2faKeyFromDialog(dlg);
            if (lateKey) {
              autoSession.twofaKey = lateKey;
              persistAutoSession();
              syncSettingsUI();
              await copyTextToClipboard(lateKey);
            }
          }
          if (extSettings.autoTotp && autoSession.twofaKey) {
            await wxSyncUtcClockAsync(false);
          }
          // Recover cleanly if Meta returned an inline red error / alert on a previously submitted 6-digit code
          if (runtimeState.lastAuthAttempts > 0 && (now - runtimeState.lastAuthClickAt >= 2400) && (runtimeState.totpRefreshCount || 0) < 3) {
            var hasAuthErr = false;
            try {
              var alertNodes = dlg.querySelectorAll('[role="alert"], [aria-live="assertive"], span, div, p');
              for (var ae = 0; ae < alertNodes.length; ae++) {
                var aEl = alertNodes[ae];
                if (!isVisibleInDialog(aEl, dlg === document.body ? null : dlg)) continue;
                var aTxt = String(aEl.innerText || aEl.textContent || '').trim();
                if (aTxt.length < 6 || aTxt.length > 160) continue;
                if (aEl.getAttribute('role') === 'alert' || aEl.getAttribute('aria-live') === 'assertive' || isRedDestructiveText(aEl)) {
                  hasAuthErr = true;
                  break;
                }
              }
            } catch (e) {}
            if (hasAuthErr && extSettings.autoTotp && autoSession.twofaKey) {
              await wxSyncUtcClockAsync(true);
              var freshRecovery = await wxComputeTotpAsync(autoSession.twofaKey);
              if (freshRecovery && freshRecovery.length === 6 && freshRecovery !== runtimeState.lastAuthCode) {
                runtimeState.totpRefreshCount = (runtimeState.totpRefreshCount || 0) + 1;
                runtimeState.authCodeSubmitted = false;
                runtimeState.lastAuthCode = '';
                runtimeState.lastAuthAttempts = 0;
                await fillField(ac.input, freshRecovery, '2FA 6-digit TOTP (error recovery)');
                if (onlyDigits(ac.input.value || '') !== freshRecovery) setNativeValue(ac.input, freshRecovery);
                await saveStateAsync();
              }
            }
          }
          setStatusLabel('Step 9–10: Waiting for 6-digit 2FA code...');
          var d6 = onlyDigits(ac.input.value || '');
          // If a submitted 6-digit TOTP didn't advance after 4s and the 30s window rolled over, automatically refresh with the new TOTP!
          if (
            d6.length === CONFIG.AUTH_APP_CODE_LEN &&
            extSettings.autoTotp &&
            autoSession.twofaKey &&
            d6 === runtimeState.lastAuthCode &&
            (now - runtimeState.lastAuthClickAt >= 4000) &&
            (runtimeState.totpRefreshCount || 0) < 3
          ) {
            await wxSyncUtcClockAsync(true);
            var secsLeftRefresh = wxGetTotpSecondsRemaining();
            if (secsLeftRefresh > 5) {
              var refreshedTotp = await wxComputeTotpAsync(autoSession.twofaKey);
              if (refreshedTotp && refreshedTotp.length === 6 && refreshedTotp !== d6) {
                runtimeState.totpRefreshCount = (runtimeState.totpRefreshCount || 0) + 1;
                await fillField(ac.input, refreshedTotp, '2FA 6-digit TOTP (refreshed)');
                if (onlyDigits(ac.input.value || '') !== refreshedTotp) {
                  setNativeValue(ac.input, refreshedTotp);
                }
                d6 = onlyDigits(ac.input.value || '');
                log('Auto 2FA TOTP refreshed for new 30s window: ' + refreshedTotp);
                setStatusLabel('Auto 2FA: Fresh 6-digit code ' + refreshedTotp + ' pasted — submitting...');
              }
            }
          }
          if (d6.length < CONFIG.AUTH_APP_CODE_LEN && extSettings.autoTotp && autoSession.twofaKey && (now - (autoSession.lastTotpFillAt || 0) >= 1600)) {
            var secsLeft = wxGetTotpSecondsRemaining();
            if (secsLeft <= 5) {
              setStatusLabel('Auto 2FA: Waiting ' + secsLeft + 's for fresh 30s code window...');
              return;
            }
            autoSession.lastTotpFillAt = now;
            var totpCode = await wxComputeTotpAsync(autoSession.twofaKey);
            if (totpCode && totpCode.length === 6) {
              await fillField(ac.input, totpCode, '2FA 6-digit TOTP');
              if (onlyDigits(ac.input.value || '') !== totpCode) {
                setNativeValue(ac.input, totpCode);
              }
              d6 = onlyDigits(ac.input.value || '');
              log('Auto 2FA TOTP pasted: ' + totpCode + ' (' + secsLeft + 's left)');
              setStatusLabel('Auto 2FA: 6-digit code ' + totpCode + ' pasted — submitting...');
            }
          }
          if (d6.length === CONFIG.AUTH_APP_CODE_LEN) {
            var isNewAuth = d6 !== runtimeState.lastAuthCode;
            var retryAuthOnce =
              !isNewAuth &&
              runtimeState.lastAuthAttempts === 1 &&
              (now - runtimeState.lastAuthClickAt >= 2000);
            if (isNewAuth || retryAuthOnce) {
              if (isNewAuth) {
                await sleep(220);
                if (!isActiveRun(myToken)) return;
                if (onlyDigits(ac.input.value || '') !== d6) return;
              }
              var nextBtn = findPrimaryActionButton(
                dlg,
                CONTINUE_NEXT_WORDS.concat(DONE_BTN_WORDS, SEND_SUBMIT_WORDS),
                EXCLUDE_SECONDARY_WORDS
              );
              if (nextBtn && isButtonEnabled(nextBtn)) {
                runtimeState.lastAuthCode = d6;
                runtimeState.lastAuthAttempts = isNewAuth ? 1 : 2;
                runtimeState.lastAuthClickAt = Date.now();
                runtimeState.step3RedirectDone = true;
                runtimeState.authCodeSubmitted = true;
                await setBgWorkflowFlags({ step3Done: true, authCodeSubmitted: true });
                await saveStateAsync();
                setStatusLabel('Step 10: Final 6-digit 2FA code submitted — locked out of Step 3...');
                log('Step 10: Attempt #' + runtimeState.lastAuthAttempts + ' clicking "' + String(nextBtn.textContent || '').trim() + '" (Step 3 permanently locked for this run)');
                await safeClickButton(nextBtn, myToken, myStopSig);
              }
            }
          }
          return;
        }

        // SCREEN 5–7: 8-Digit Email Code ("Проверьте свою почту") -> Auto-fetch from inbox if Auto Mail active, then click Continue (NO auto-Resend!)
        if (ac.screen === 'TWO_FACTOR_EMAIL_8DIGIT') {
          var d8 = onlyDigits(ac.input.value || '');
          // If an 8-digit code was already submitted twice and Meta didn't advance after 5s, poll inbox for a newer unused 8-digit code!
          if (
            d8.length === CONFIG.EMAIL_2FA_CODE_LEN &&
            d8 === runtimeState.lastEmail2faCode &&
            runtimeState.lastEmailAttempts >= 2 &&
            (now - runtimeState.lastEmailClickAt >= 5000) &&
            autoSession.active &&
            autoSession.currentMail
          ) {
            await tryAutoFillOtpFromInbox(ac.input, CONFIG.EMAIL_2FA_CODE_LEN, 'Step 5–7 (refresh)');
            d8 = onlyDigits(ac.input.value || '');
          }
          if (d8.length < CONFIG.EMAIL_2FA_CODE_LEN && autoSession.active && autoSession.currentMail) {
            await tryAutoFillOtpFromInbox(ac.input, CONFIG.EMAIL_2FA_CODE_LEN, 'Step 5–7');
            d8 = onlyDigits(ac.input.value || '');
          }
          if (d8.length === CONFIG.EMAIL_2FA_CODE_LEN) {
            var isNewEmailCode = d8 !== runtimeState.lastEmail2faCode;
            var retryEmailOnce =
              !isNewEmailCode &&
              runtimeState.lastEmailAttempts === 1 &&
              (now - runtimeState.lastEmailClickAt >= 2000);
            if (isNewEmailCode || retryEmailOnce) {
              if (isNewEmailCode) {
                await sleep(220);
                if (!isActiveRun(myToken)) return;
                if (onlyDigits(ac.input.value || '') !== d8) return;
              }
              var contEmailBtn = findPrimaryActionButton(dlg, CONTINUE_NEXT_WORDS, EXCLUDE_SECONDARY_WORDS.concat(GET_NEW_CODE_WORDS));
              if (contEmailBtn && isButtonEnabled(contEmailBtn)) {
                runtimeState.lastEmail2faCode = d8;
                runtimeState.lastEmailAttempts = isNewEmailCode ? 1 : 2;
                runtimeState.lastEmailClickAt = Date.now();
                saveState();
                setStatusLabel('Step 7: 8-digit code — Continue clicked...');
                log('Step 7: Attempt #' + runtimeState.lastEmailAttempts + ' clicking "' + String(contEmailBtn.textContent || '').trim() + '"');
                await safeClickButton(contEmailBtn, myToken, myStopSig);
              }
            }
            return;
          }
          // Auto-resend 8-digit 2FA email code ("Get a new code"): 1st at 15s, 2nd after 12–15s once button re-enables (max 2, zero double-click)
          if (d8.length === 0 && !runtimeState.lastEmail2faCode && !window.__wxNativeAutoResend) {
            if (!runtimeState.email8FirstSeenAt) {
              runtimeState.email8FirstSeenAt = now;
              saveState();
            }
            var e8Resends = runtimeState.email8ResendCount || 0;
            if (e8Resends < 2) {
              var contRef8 = findPrimaryActionButton(dlg, CONTINUE_NEXT_WORDS, EXCLUDE_SECONDARY_WORDS.concat(GET_NEW_CODE_WORDS));
              var newCodeBtn = findTwoFactorGetNewCodeBtn(dlg, ac.input, contRef8);
              if (e8Resends === 1 && !newCodeBtn) {
                runtimeState.email8ResendBtnSawHidden = true;
              }
              var readyForResend8 = false;
              if (e8Resends === 0) {
                readyForResend8 = (now - runtimeState.email8FirstSeenAt) >= 15000;
              } else if (e8Resends === 1) {
                var minGap8 = runtimeState.email8ResendBtnSawHidden ? 12000 : 15000;
                readyForResend8 = (now - (runtimeState.email8LastResendClickAt || 0)) >= minGap8;
              }
              if (readyForResend8 && newCodeBtn) {
                runtimeState.email8ResendCount = e8Resends + 1;
                runtimeState.email8LastResendClickAt = Date.now();
                runtimeState.email8ResendBtnSawHidden = false;
                saveState();
                setStatusLabel('Step 5–7: Waiting for 8-digit email code (resend ' + runtimeState.email8ResendCount + '/2)...');
                log('Step 5–7: No 8-digit code yet — clicking "' + String(newCodeBtn.textContent || '').trim() + '" (' + runtimeState.email8ResendCount + '/2)');
                await safeClickButton(newCodeBtn, myToken, myStopSig);
                return;
              }
            }
          }
          setStatusLabel('Step 5–7: Waiting for 8-digit email code...');
          return;
        }

        // SCREEN 8: Choose 2FA Method ("Помогите защитить свой аккаунт") -> Ensure Authentication App radio is selected, then click Continue
        if (ac.screen === 'TWO_FACTOR_METHOD_8') {
          if (Array.isArray(ac.radios) && ac.radios.length > 0 && (now - (runtimeState.lastMethodRadioAt || 0) >= 1500)) {
            var authRadioEl = null;
            for (var ri = 0; ri < ac.radios.length; ri++) {
              var rad = ac.radios[ri];
              var radRow = (rad.closest && rad.closest('label, [role="radio"], [role="listitem"]')) || rad.parentElement || rad;
              var radTxt = String((radRow && radRow.textContent) || rad.getAttribute('aria-label') || '').toLowerCase();
              if (AUTH_APP_SCREEN_PHRASES.some(function (p) { return radTxt.indexOf(p) !== -1; })) {
                authRadioEl = rad;
                break;
              }
            }
            if (!authRadioEl) authRadioEl = ac.radios[0];
            var isRadioChecked = authRadioEl && (authRadioEl.checked === true || authRadioEl.getAttribute('aria-checked') === 'true');
            if (authRadioEl && !isRadioChecked) {
              runtimeState.lastMethodRadioAt = now;
              setStatusLabel('Step 8: Selecting Authentication App...');
              await safeClickButton(authRadioEl, myToken, myStopSig);
              return;
            }
          }
          setStatusLabel('Step 8: Clicking 2FA Method Continue...');
          if (runtimeState.lastMethodAttempts < 2 && (now - runtimeState.lastMethodClickAt >= 2000)) {
            var methodBtn = findPrimaryActionButton(dlg, CONTINUE_NEXT_WORDS, EXCLUDE_SECONDARY_WORDS);
            if (methodBtn && isButtonEnabled(methodBtn)) {
              runtimeState.lastMethodAttempts = (runtimeState.lastMethodAttempts || 0) + 1;
              runtimeState.lastMethodClickAt = Date.now();
              saveState();
              log('Step 8: Attempt #' + runtimeState.lastMethodAttempts + ' clicking "' + String(methodBtn.textContent || '').trim() + '"');
              await safeClickButton(methodBtn, myToken, myStopSig);
            }
          }
          return;
        }

        // SCREEN 4: 2FA Start ("Начать" / "Get started") -> Click ONCE (+ 1 retry after 2s)
        if (ac.screen === 'TWO_FACTOR_START_4') {
          setStatusLabel('Step 4: Clicking 2FA Start...');
          if (runtimeState.lastStartAttempts < 2 && (now - runtimeState.lastStartClickAt >= 2000) && isButtonEnabled(ac.btn)) {
            runtimeState.lastStartAttempts = (runtimeState.lastStartAttempts || 0) + 1;
            runtimeState.lastStartClickAt = Date.now();
            saveState();
            log('Step 4: Attempt #' + runtimeState.lastStartAttempts + ' clicking Start ("' + String(ac.btn.textContent || '').trim() + '")');
            await safeClickButton(ac.btn, myToken, myStopSig);
          }
          return;
        }

        // Account selector card before Step 4
        if (ac.screen === 'TWO_FACTOR_PICK_ACCOUNT') {
          setStatusLabel('Step 4: Selecting Instagram account...');
          if (now - runtimeState.lastStartClickAt >= 2000) {
            runtimeState.lastStartClickAt = Date.now();
            saveState();
            await safeClickButton(ac.btn, myToken, myStopSig);
          }
          return;
        }
      }
    } catch (err) {
      log('Tick error: ' + (err && err.message ? err.message : String(err)));
    } finally {
      stepTickBusy = false;
    }
  }

  // =========================================================================
  // FLOATING PANEL UI (WITH RUN, STOP, AND CLEAR / RESET CONTROLS)
  // =========================================================================
  function showSummary(r) {
    try {
      var el = document.getElementById('igaf-summary');
      if (!el) return;
      el.textContent = Object.keys(r).map(function (k) { return k + (r[k] ? ' ✓' : ' ✗'); }).join('  ');
    } catch (e) {}
  }

  function notifyAndroidHostState() {
    try {
      if (!isWxAndroidAppHost() || typeof window.WXAndroid.onEngineState !== 'function') return;
      var listVal = textarea ? String(textarea.value || '') : String(hydratedListText || '');
      var qCount = extSettings.workflowMode === 'auto' ? wxParseMailQueue(listVal).length : 0;
      var snap = {
        licenseValid: !!licenseState.valid,
        licenseChecking: !!licenseState.checking,
        licenseKey: String(licenseState.key || ''),
        licensePlanDays: Number(licenseState.planDays) || 0,
        licensePlanHours: Number(licenseState.planHours) || 0,
        licenseRemaining: String(licenseState.remainingLabel || ''),
        licenseError: String(licenseState.error || ''),
        running: !!runtimeState.running,
        phase: String(runtimeState.phase || 'IDLE'),
        statusLabel: String(runtimeState.statusLabel || ''),
        workflowMode: String(extSettings.workflowMode || 'manual'),
        logoutMode: String(extSettings.logoutMode || 'auto_logout'),
        autoTotp: !!extSettings.autoTotp,
        autoNextAccount: !!extSettings.autoNextAccount,
        autoSkipHuman: !!extSettings.autoSkipHuman,
        pendingHumanPrompt: autoSession.pendingHumanPrompt || null,
        saveAccounts: !!extSettings.saveAccounts,
        saveEmail: !!extSettings.saveEmail,
        save2fa: !!extSettings.save2fa,
        saveCookies: !!extSettings.saveCookies,
        randomPassword: !!extSettings.randomPassword,
        commonPassword: String(extSettings.commonPassword || ''),
        dob: String(extSettings.dob || CONFIG.DEFAULT_DOB),
        listText: listVal,
        manualListText: String(manualListText || ''),
        autoListText: String(autoListText || ''),
        queueCount: qCount,
        queueIndex: Number(autoSession.index) || 0,
        twofaKey: String(autoSession.twofaKey || ''),
        lastCookies: String(autoSession.lastCookies || ''),
        savedCount: savedVault.length,
        failedCount: failedVault.length,
        savedText: savedVault.join('\n'),
        failedText: failedVault.join('\n'),
        savedBackupCount: savedVaultBackup.length,
        failedBackupCount: failedVaultBackup.length,
        passPoolCount: passPool.length,
        url: String(location.href || '')
      };
      window.WXAndroid.onEngineState(JSON.stringify(snap));
    } catch (e) {}
  }

  function updatePanelUI(customMsg) {
    try {
      if (statusEl) {
        statusEl.textContent = customMsg || runtimeState.statusLabel || runtimeState.phase;
        statusEl.style.color = runtimeState.running ? '#0064e0' : (runtimeState.phase === PHASES.STOPPED ? '#b45309' : '#475569');
      }
      var stopBtn = document.getElementById('igaf-stop');
      if (stopBtn) {
        var canStop = !!(runtimeState.running || runtimeState.logoutArmed || fillingSignupNow || stepTickBusy);
        stopBtn.disabled = !canStop;
        stopBtn.style.opacity = canStop ? '1' : '0.5';
      }
      notifyAndroidHostState();
    } catch (e) {}
  }

  function setMinimized(minimized) {
    try {
      if (isWxAndroidAppHost()) {
        if (panel) panel.style.display = 'none';
        if (fab) fab.style.display = 'none';
        return;
      }
      if (panel) panel.style.display = minimized ? 'none' : 'block';
      if (fab) fab.style.display = minimized ? 'block' : 'none';
      localStorage.setItem(MIN_KEY, minimized ? '1' : '0');
    } catch (e) {}
  }

  function createPanel() {
    if (document.getElementById('ig-autofill-panel')) return;
    var oldFab = document.getElementById('igaf-fab');
    if (oldFab) oldFab.remove();

    var iconBtnStyle = 'display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid #334155;border-radius:7px;cursor:pointer;font-size:11.5px;font-weight:700;padding:7px 8px;background:#1e293b;color:#e2e8f0;';
    var rowStyle = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;background:#0f172a;border:1px solid #1e293b;border-radius:8px;margin-bottom:6px;';
    var stateBtnStyle = 'min-width:54px;padding:5px 10px;border-radius:6px;border:1px solid #22c55e;font-size:11px;font-weight:800;cursor:pointer;background:#16a34a;color:#ffffff;text-align:center;';

    panel = document.createElement('div');
    panel.id = 'ig-autofill-panel';
    panel.dir = 'ltr';
    panel.innerHTML =
      '<div id="igaf-drag" style="margin-bottom:8px;padding-bottom:7px;border-bottom:1px solid #1e293b;display:flex;align-items:center;justify-content:space-between;gap:6px;cursor:move;user-select:none;">' +
        '<div style="display:flex;align-items:center;gap:6px;min-width:0;">' +
          '<img src="' + LOGO_URI + '" alt="WHITE X" style="width:26px;height:26px;border-radius:50%;object-fit:cover;border:1.5px solid #38bdf8;flex-shrink:0;" />' +
          '<span style="font-size:12px;font-weight:800;letter-spacing:0.3px;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">WHITE X AUTOMATION</span>' +
          '<span style="font-size:9px;font-weight:800;padding:1px 5px;border-radius:4px;background:#1e293b;color:#38bdf8;border:1px solid #334155;flex-shrink:0;">' + (EXT_DEVICE_PLATFORM === 'mobile' ? 'PHONE' : 'PC') + '</span>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">' +
          '<button id="igaf-size-down" type="button" title="Make Box Smaller (-)" style="height:24px;padding:0 7px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #334155;background:#1e293b;color:#f8fafc;border-radius:6px;cursor:pointer;font-size:12px;font-weight:800;">−</button>' +
          '<button id="igaf-size-up" type="button" title="Make Box Larger (+)" style="height:24px;padding:0 7px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #0284c7;background:#0ea5e9;color:#ffffff;border-radius:6px;cursor:pointer;font-size:12px;font-weight:800;">+</button>' +
          '<button id="igaf-min" type="button" title="Minimize to Floating Icon" style="width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #334155;background:#1e293b;color:#cbd5e1;border-radius:6px;cursor:pointer;font-size:12px;font-weight:700;line-height:1;padding:0;">_</button>' +
          '<button id="igaf-close" type="button" title="Close" style="width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;border:1px solid #334155;background:#1e293b;color:#94a3b8;border-radius:6px;cursor:pointer;font-size:11px;font-weight:700;line-height:1;padding:0;">✕</button>' +
        '</div>' +
      '</div>' +
      '<div id="igaf-license-gate" style="display:block;padding:4px 0 2px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;margin-bottom:7px;background:#0f172a;border:1px solid #1e293b;border-radius:7px;font-size:10.5px;color:#94a3b8;">' +
          '<span id="igaf-dev-label" style="font-family:monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Browser ID: Loading...</span>' +
          '<button id="igaf-dev-copy" type="button" style="padding:2px 6px;font-size:10px;font-weight:700;background:#1e293b;color:#38bdf8;border:1px solid #334155;border-radius:5px;cursor:pointer;flex-shrink:0;">Copy ID</button>' +
        '</div>' +
        '<div style="font-size:12px;font-weight:700;color:#f8fafc;margin-bottom:5px;">License Key (' + (EXT_DEVICE_PLATFORM === 'mobile' ? 'Phone / Mobile Only' : 'PC / Desktop Only') + ')</div>' +
        '<input id="igaf-lic-input" type="text" autocomplete="off" spellcheck="false" placeholder="' + (EXT_DEVICE_PLATFORM === 'mobile' ? 'WXM-7D-... or WXM-2H-...' : 'WXP-7D-... or WXP-2H-...') + '" style="width:100%;box-sizing:border-box;font-family:monospace;font-size:12px;padding:8px 9px;border:1px solid #334155;border-radius:7px;background:#0f172a;color:#f8fafc;text-transform:uppercase;margin-bottom:7px;" />' +
        '<button id="igaf-lic-activate" type="button" style="width:100%;padding:9px;background:#0ea5e9;color:#fff;border:0;border-radius:7px;cursor:pointer;font-size:12.5px;font-weight:700;">Activate License</button>' +
        '<div id="igaf-lic-msg" style="font-size:11px;margin-top:6px;min-height:15px;color:#f87171;line-height:1.35;"></div>' +
      '</div>' +
      '<div id="igaf-main-body" style="display:none;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:5px;padding:4px 8px;background:#052e16;border:1px solid #14532d;border-radius:6px;">' +
          '<span id="igaf-lic-badge" style="font-size:10.5px;font-weight:700;color:#86efac;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Licensed</span>' +
          '<button id="igaf-lic-switch" type="button" title="Change License Key" style="display:inline-flex;align-items:center;gap:4px;font-size:10.5px;font-weight:700;color:#38bdf8;background:transparent;border:0;padding:0;cursor:pointer;flex-shrink:0;">' + WX_ICONS.key + '<span>Change Key</span></button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:5px;margin-bottom:7px;padding:3px 8px;background:#0f172a;border:1px solid #1e293b;border-radius:6px;">' +
          '<span id="wx-settings-dev-label" style="font-family:monospace;font-size:10px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Browser: Detecting...</span>' +
          '<button id="wx-settings-dev-copy" type="button" style="padding:1px 6px;font-size:9.5px;font-weight:700;background:#1e293b;color:#38bdf8;border:1px solid #334155;border-radius:4px;cursor:pointer;flex-shrink:0;">Copy ID</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-bottom:7px;">' +
          '<button id="wx-tab-run" type="button" title="Run Automation Page" style="' + iconBtnStyle + 'padding:6px 4px;background:#0ea5e9;color:#fff;"><span>▶ Run</span></button>' +
          '<button id="wx-tab-2fa" type="button" title="2FA Settings Page" style="' + iconBtnStyle + 'padding:6px 4px;"><span>🔐 2FA</span></button>' +
          '<button id="wx-tab-settings" type="button" title="Cookies & Logout Settings Page" style="' + iconBtnStyle + 'padding:6px 4px;"><span>🍪 Cookies</span></button>' +
          '<button id="wx-tab-vault" type="button" title="Saved Account Files Page" style="' + iconBtnStyle + 'padding:6px 4px;"><span>💾 Saved (<span id="wx-nav-vault-cnt">0</span>)</span></button>' +
        '</div>' +
        '<div id="igaf-status" style="font-size:11px;margin-bottom:7px;padding:6px 8px;background:#0f172a;border:1px solid #1e293b;border-radius:7px;color:#94a3b8;line-height:1.35;min-height:16px;"></div>' +
        '<div id="wx-pane-run">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:6px;">' +
            '<div style="display:flex;gap:4px;flex:1;">' +
              '<button id="wx-mode-manual" type="button" title="Manual Account Input Mode" style="' + iconBtnStyle + 'flex:1;padding:6px 6px;">' + WX_ICONS.user + '<span>Manual Mode</span></button>' +
              '<button id="wx-mode-auto" type="button" title="Auto Mail Queue & OTP Mode" style="' + iconBtnStyle + 'flex:1;padding:6px 6px;">' + WX_ICONS.bolt + '<span>Auto Mail OTP</span></button>' +
            '</div>' +
            '<span id="wx-queue-badge" style="display:none;font-size:10.5px;font-weight:700;padding:3px 6px;border-radius:5px;background:#1e293b;color:#38bdf8;"></span>' +
            '<button id="wx-upload-mail" type="button" title="Upload Mail List (.txt)" style="' + iconBtnStyle + 'display:none;padding:6px 8px;">' + WX_ICONS.upload + '<span>.txt</span></button>' +
            '<input id="wx-mail-file" type="file" accept=".txt,text/plain" style="display:none;" />' +
          '</div>' +
          '<div id="wx-auto-controls" style="display:none;margin-bottom:5px;padding:5px 7px;background:#0f172a;border:1px solid #1e293b;border-radius:6px;">' +
            '<div style="font-size:9.5px;font-weight:700;color:#38bdf8;margin-bottom:4px;">Hotmail: email|password|refresh_token|client_id</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:4px;padding:3px 6px;background:#020617;border:1px solid #1e293b;border-radius:5px;">' +
                '<span style="font-size:10px;font-weight:700;color:#e2e8f0;white-space:nowrap;">Auto Next</span>' +
                '<button id="wx-tog-autonext" type="button" style="min-width:34px;padding:2px 6px;border-radius:4px;border:1px solid #ef4444;font-size:9.5px;font-weight:800;cursor:pointer;background:#dc2626;color:#ffffff;text-align:center;">OFF</button>' +
              '</div>' +
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:4px;padding:3px 6px;background:#020617;border:1px solid #1e293b;border-radius:5px;">' +
                '<span style="font-size:10px;font-weight:700;color:#e2e8f0;white-space:nowrap;">Human Skip</span>' +
                '<button id="wx-tog-humanskip" type="button" style="min-width:34px;padding:2px 6px;border-radius:4px;border:1px solid #ef4444;font-size:9.5px;font-weight:800;cursor:pointer;background:#dc2626;color:#ffffff;text-align:center;">OFF</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div id="wx-human-prompt" style="display:none;margin-bottom:6px;padding:7px 8px;background:#451a03;border:1px solid #f59e0b;border-radius:7px;">' +
            '<div id="wx-human-prompt-msg" style="font-size:11px;color:#fef3c7;line-height:1.35;margin-bottom:6px;"></div>' +
            '<div style="display:flex;gap:5px;">' +
              '<button id="wx-human-continue" type="button" style="' + iconBtnStyle + 'flex:1;background:#16a34a;border-color:#22c55e;color:#fff;padding:6px 6px;font-size:11px;">▶ Continue Next</button>' +
              '<button id="wx-human-stop" type="button" style="' + iconBtnStyle + 'flex:1;background:#7f1d1d;border-color:#dc2626;color:#fecaca;padding:6px 6px;font-size:11px;">■ Stop</button>' +
            '</div>' +
          '</div>' +
          '<textarea id="igaf-list" rows="4" style="width:100%;box-sizing:border-box;font-size:11.5px;font-family:monospace;padding:7px;border:1px solid #334155;border-radius:7px;background:#0f172a;color:#f8fafc;resize:vertical;" placeholder="First name: ...\nLogin: ...\nPassword: ...\nEmail: ..."></textarea>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:6px;">' +
            '<button id="igaf-run" type="button" title="Start Automation" style="' + iconBtnStyle + 'background:#16a34a;border-color:#22c55e;color:#fff;padding:8px 6px;font-size:12px;">' + WX_ICONS.play + '<span>Start / Run</span></button>' +
            '<button id="igaf-stop" type="button" title="Stop Automation" style="' + iconBtnStyle + 'background:#d97706;border-color:#b45309;color:#fff;padding:8px 6px;font-size:12px;">' + WX_ICONS.stop + '<span>Stop</span></button>' +
          '</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;margin-top:5px;">' +
            '<button id="igaf-check-cookies" type="button" title="Toggle Pre-Logout Cookies ON / OFF" style="' + iconBtnStyle + 'background:#16a34a;border-color:#22c55e;color:#fff;padding:7px 4px;">' + WX_ICONS.cookie + '<span>Cookies: ON</span></button>' +
            '<button id="igaf-logout" type="button" title="Direct Logout via Link" style="' + iconBtnStyle + 'background:#7f1d1d;border-color:#dc2626;color:#fecaca;padding:7px 4px;">' + WX_ICONS.logout + '<span>Logout</span></button>' +
            '<button id="igaf-clear" type="button" title="Clear Form & Reset" style="' + iconBtnStyle + 'border-color:#991b1b;color:#f87171;padding:7px 4px;">' + WX_ICONS.trash + '<span>Clear</span></button>' +
          '</div>' +
          '<div id="igaf-summary" style="font-size:10.5px;margin-top:5px;min-height:12px;color:#cbd5e1;"></div>' +
          '<div style="margin-top:7px;padding-top:7px;border-top:1px solid #1e293b;display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">' +
            '<button id="wx-goto-2fa" type="button" style="' + iconBtnStyle + 'padding:6px 4px;font-size:10.5px;"><span>🔐 2FA Page</span></button>' +
            '<button id="wx-goto-settings" type="button" style="' + iconBtnStyle + 'padding:6px 4px;font-size:10.5px;"><span>🍪 Cookies Page</span></button>' +
            '<button id="wx-goto-vault" type="button" style="' + iconBtnStyle + 'padding:6px 4px;font-size:10.5px;"><span>💾 Saved (<span id="wx-quick-vault-cnt">0</span>)</span></button>' +
          '</div>' +
        '</div>' +
        '<div id="wx-pane-2fa" style="display:none;">' +
          '<div style="font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:7px;">🔐 Two-Factor (2FA) Settings</div>' +
          '<div style="' + rowStyle + '">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:12px;font-weight:700;color:#f8fafc;">Auto 2FA Key Copy &amp; 6-Digit Code</div>' +
              '<div style="font-size:10.5px;color:#94a3b8;line-height:1.3;">ON = Auto copies 2FA key, clicks Enter/Next &amp; fills 6-digit code. OFF = Manual 2FA</div>' +
            '</div>' +
            '<button id="wx-tog-totp" type="button" style="' + stateBtnStyle + '">ON</button>' +
          '</div>' +
          '<div style="' + rowStyle + '">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:12px;font-weight:700;color:#f8fafc;">Save 2FA Key in Account File</div>' +
              '<div style="font-size:10.5px;color:#94a3b8;line-height:1.3;">ON = Adds 2FA Secret Key to saved account file</div>' +
            '</div>' +
            '<button id="wx-tog-2fa" type="button" style="' + stateBtnStyle + '">ON</button>' +
          '</div>' +
          '<div style="padding:8px 9px;background:#0f172a;border:1px solid #1e293b;border-radius:8px;margin-bottom:7px;">' +
            '<div style="font-size:11px;font-weight:700;color:#cbd5e1;margin-bottom:4px;">Last Captured 2FA Secret Key</div>' +
            '<div style="display:flex;gap:5px;">' +
              '<input id="wx-2fa-key-preview" type="text" readonly placeholder="Waiting for 2FA key..." style="flex:1;min-width:0;font-family:monospace;font-size:11.5px;padding:6px 7px;border:1px solid #334155;border-radius:6px;background:#020617;color:#38bdf8;" />' +
              '<button id="wx-copy-2fa-key" type="button" style="' + iconBtnStyle + 'background:#0ea5e9;border-color:#0284c7;color:#fff;padding:6px 10px;">Copy Key</button>' +
            '</div>' +
          '</div>' +
          '<button id="wx-back-run-2fa" type="button" style="' + iconBtnStyle + 'width:100%;padding:8px;">← Back to Run Page</button>' +
        '</div>' +
        '<div id="wx-pane-settings" style="display:none;">' +
          '<div style="font-size:12px;font-weight:800;color:#38bdf8;margin-bottom:6px;">🍪 Cookies, Logout &amp; Password Settings</div>' +
          '<div style="font-size:11px;font-weight:700;color:#cbd5e1;margin-bottom:4px;">After 2FA Completes (Logout Mode):</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;margin-bottom:7px;">' +
            '<button data-wx-logout="auto_logout" type="button" title="Finish 2FA & Auto Logout" style="' + iconBtnStyle + 'padding:6px 4px;font-size:11px;">Auto Logout</button>' +
            '<button data-wx-logout="manual_logout" type="button" title="Finish 2FA & Stay Logged In" style="' + iconBtnStyle + 'padding:6px 4px;font-size:11px;">Stay Logged In</button>' +
            '<button data-wx-logout="auto_fill" type="button" title="Fill Form Without Submitting" style="' + iconBtnStyle + 'padding:6px 4px;font-size:11px;">Fill Form Only</button>' +
          '</div>' +
          '<div style="' + rowStyle + '">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:12px;font-weight:700;color:#f8fafc;">Pre-Logout Cookies (ON / OFF)</div>' +
              '<div style="font-size:10.5px;color:#94a3b8;line-height:1.3;">ON = Copy &amp; save cookies only before logout. OFF = Cookies 100% disabled</div>' +
            '</div>' +
            '<button id="wx-tog-ck" type="button" style="' + stateBtnStyle + '">ON</button>' +
          '</div>' +
          '<div style="' + rowStyle + '">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:12px;font-weight:700;color:#f8fafc;">Auto Save Account File</div>' +
              '<div style="font-size:10.5px;color:#94a3b8;line-height:1.3;">Saves completed account into Saved Page</div>' +
            '</div>' +
            '<button id="wx-tog-save" type="button" style="' + stateBtnStyle + '">ON</button>' +
          '</div>' +
          '<div style="' + rowStyle + '">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:12px;font-weight:700;color:#f8fafc;">Save Email in Account File</div>' +
              '<div style="font-size:10.5px;color:#94a3b8;line-height:1.3;">Includes email address in saved account line</div>' +
            '</div>' +
            '<button id="wx-tog-em" type="button" style="' + stateBtnStyle + '">ON</button>' +
          '</div>' +
          '<div style="' + rowStyle + '">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:12px;font-weight:700;color:#f8fafc;">Auto Generate Random Password</div>' +
              '<div style="font-size:10.5px;color:#94a3b8;line-height:1.3;">ON = Random strong password. OFF = Uses custom password below</div>' +
            '</div>' +
            '<button id="wx-tog-randpw" type="button" style="' + stateBtnStyle + '">ON</button>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:4px;margin-bottom:6px;">' +
            '<input id="wx-common-pw" type="text" placeholder="Custom Password (when Random is OFF)" title="Custom Password" style="flex:1;min-width:0;font-size:11.5px;padding:6px 7px;border:1px solid #334155;border-radius:6px;background:#0f172a;color:#f8fafc;" />' +
            '<button id="wx-upload-pw" type="button" title="Upload Passwords .txt" style="' + iconBtnStyle + 'padding:6px 8px;">' + WX_ICONS.upload + '<span>Pass .txt</span><span id="wx-pw-pool-count" style="font-size:9.5px;"></span></button>' +
            '<input id="wx-pw-file" type="file" accept=".txt,text/plain" style="display:none;" />' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:#cbd5e1;margin-bottom:7px;">' +
            '<span style="font-weight:700;">Date of Birth (DOB):</span>' +
            '<input id="igaf-dob" value="' + (extSettings.dob || CONFIG.DEFAULT_DOB) + '" style="flex:1;padding:6px 7px;border:1px solid #334155;border-radius:6px;background:#0f172a;color:#f8fafc;font-size:11.5px;" />' +
          '</div>' +
          '<div id="igaf-cookie-wrap" style="display:none;margin-bottom:7px;padding:7px 8px;background:#0f172a;border:1px solid #1e293b;border-radius:8px;">' +
            '<div id="igaf-cookie-meta" style="font-size:10.5px;color:#94a3b8;margin-bottom:4px;font-weight:700;">Last Pre-Logout Cookies</div>' +
            '<textarea id="igaf-cookie-out" rows="2" readonly style="width:100%;box-sizing:border-box;font-size:10.5px;font-family:monospace;padding:5px;border:1px solid #334155;border-radius:6px;background:#020617;color:#e2e8f0;resize:vertical;" placeholder="No cookies captured"></textarea>' +
            '<button id="igaf-copy-cookies" type="button" title="Copy Cookies" style="width:100%;padding:7px;margin-top:4px;background:#0ea5e9;color:#fff;border:0;border-radius:6px;cursor:pointer;font-size:11.5px;font-weight:700;">Copy Cookies</button>' +
          '</div>' +
          '<button id="wx-back-run-settings" type="button" style="' + iconBtnStyle + 'width:100%;padding:8px;">← Back to Run Page</button>' +
        '</div>' +
        '<div id="wx-pane-vault" style="display:none;">' +
          '<div style="font-size:11.5px;font-weight:800;color:#38bdf8;margin-bottom:5px;">💾 Saved Account Files</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:6px;">' +
            '<button id="wx-vtab-saved" type="button" title="Saved 2FA Accounts" style="' + iconBtnStyle + 'background:#16a34a;color:#fff;padding:7px 6px;">' + WX_ICONS.check + '<span>Saved (<span id="wx-saved-cnt">0</span>)</span></button>' +
            '<button id="wx-vtab-failed" type="button" title="Failed Mails" style="' + iconBtnStyle + 'padding:7px 6px;">' + WX_ICONS.x + '<span>Failed (<span id="wx-failed-cnt">0</span>)</span></button>' +
          '</div>' +
          '<textarea id="wx-vault-out" rows="6" readonly style="width:100%;box-sizing:border-box;font-size:11px;font-family:monospace;padding:7px;border:1px solid #334155;border-radius:7px;background:#0f172a;color:#e2e8f0;resize:vertical;"></textarea>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-top:6px;">' +
            '<button id="wx-vault-copy" type="button" title="Copy All Lines" style="' + iconBtnStyle + 'padding:7px 4px;">' + WX_ICONS.copy + '<span>Copy All</span></button>' +
            '<button id="wx-vault-dl" type="button" title="Download .txt File" style="' + iconBtnStyle + 'background:#0ea5e9;border-color:#0284c7;color:#fff;padding:7px 4px;">' + WX_ICONS.download + '<span>TXT</span></button>' +
            '<button id="wx-vault-dl-csv" type="button" title="Download CSV Excel Sheet (Col A=User, B=Pass, C=2FA)" style="' + iconBtnStyle + 'grid-column:span 2;background:#059669;border-color:#047857;color:#fff;padding:7px 4px;">' + WX_ICONS.download + '<span>CSV Excel</span></button>' +
            '<button id="wx-vault-restore" type="button" title="Restore Only Last Cleared Items" style="' + iconBtnStyle + 'padding:7px 4px;">' + WX_ICONS.restore + '<span>Restore</span></button>' +
            '<button id="wx-vault-clear" type="button" title="Clear List (Can Restore Last Cleared)" style="' + iconBtnStyle + 'border-color:#991b1b;color:#f87171;padding:7px 4px;">' + WX_ICONS.trash + '<span>Clear</span></button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="igaf-dev-credit" style="margin-top:7px;padding-top:5px;border-top:1px solid #1e293b;text-align:center;font-size:9.5px;font-weight:700;letter-spacing:0.3px;color:#64748b;padding-right:14px;">Developer by SAFAYET KHONDOKAR</div>' +
      '<div id="igaf-resize-handle" title="Drag Corner to Resize Box" style="position:absolute;right:0;bottom:0;width:18px;height:18px;cursor:nwse-resize;touch-action:none;background:linear-gradient(135deg,transparent 50%,#38bdf8 50%,#38bdf8 62%,transparent 62%,transparent 74%,#38bdf8 74%);border-bottom-right-radius:11px;opacity:0.85;"></div>';

    if (isWxAndroidAppHost()) {
      panel.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;display:none !important;visibility:hidden !important;overflow:hidden;';
    } else {
      panel.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;width:320px;max-width:95vw;max-height:92vh;overflow-y:auto;background:#0b1120;color:#f8fafc;border:1px solid #334155;border-radius:12px;padding:10px;box-shadow:0 10px 30px rgba(2,6,23,.55);font-family:system-ui,-apple-system,sans-serif;direction:ltr;text-align:left;';
    }
    (document.documentElement || document.body).appendChild(panel);

    if (!isWxAndroidAppHost()) {
      fab = document.createElement('button');
      fab.id = 'igaf-fab';
      fab.type = 'button';
      fab.title = 'Open WHITE X AUTOMATION';
      fab.setAttribute('aria-label', 'Open WHITE X AUTOMATION');
      fab.innerHTML = '<img src="' + LOGO_URI + '" alt="WHITE X AUTOMATION" style="width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;pointer-events:none;" />';
      fab.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2147483647;width:48px;height:48px;border-radius:50%;padding:0;border:2px solid #38bdf8;background:#0f172a;box-shadow:0 8px 24px rgba(15,23,42,.45);cursor:pointer;display:none;overflow:hidden;user-select:none;';
      (document.documentElement || document.body).appendChild(fab);
    } else {
      fab = null;
    }

    textarea = panel.querySelector('#igaf-list');
    dobInput = panel.querySelector('#igaf-dob');
    statusEl = panel.querySelector('#igaf-status');

    var licInput = panel.querySelector('#igaf-lic-input');
    var licActivateBtn = panel.querySelector('#igaf-lic-activate');
    var licSwitchBtn = panel.querySelector('#igaf-lic-switch');

    readLocalPairAsync(LICENSE_STORAGE_KEY).then(function (savedKey) {
      if (savedKey && licInput && !licInput.value) licInput.value = savedKey;
    });

    licActivateBtn.onclick = async function () {
      var entered = licInput ? licInput.value : '';
      await ensureLicenseValid(true, entered, true);
    };
    licInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        ensureLicenseValid(true, licInput.value, true);
      }
    });
    licSwitchBtn.onclick = function () {
      stopAutomation('Switching license key');
      removeLocalKey(LICENSE_STORAGE_KEY);
      clearLicenseCache();
      licenseState.valid = false;
      licenseState.key = '';
      licenseState.error = 'Enter your new license key to activate.';
      if (licInput) licInput.value = '';
      syncLicenseUI();
    };
    var copyDevFn = async function () {
      var did = await getOrCreateDeviceId();
      await copyTextToClipboard(did);
      updatePanelUI('Copied Browser ID: ' + did);
    };
    var devCopyBtn = panel.querySelector('#igaf-dev-copy');
    var devSetCopyBtn = panel.querySelector('#wx-settings-dev-copy');
    if (devCopyBtn) devCopyBtn.onclick = copyDevFn;
    if (devSetCopyBtn) devSetCopyBtn.onclick = copyDevFn;

    panel.querySelector('#wx-tab-run').onclick = function () { switchPanelTab('run'); };
    panel.querySelector('#wx-tab-2fa').onclick = function () { switchPanelTab('2fa'); };
    panel.querySelector('#wx-tab-vault').onclick = function () { switchPanelTab('vault'); };
    panel.querySelector('#wx-tab-settings').onclick = function () { switchPanelTab('settings'); };
    panel.querySelector('#wx-goto-2fa').onclick = function () { switchPanelTab('2fa'); };
    panel.querySelector('#wx-goto-settings').onclick = function () { switchPanelTab('settings'); };
    panel.querySelector('#wx-goto-vault').onclick = function () { switchPanelTab('vault'); };
    panel.querySelector('#wx-back-run-2fa').onclick = function () { switchPanelTab('run'); };
    panel.querySelector('#wx-back-run-settings').onclick = function () { switchPanelTab('run'); };
    panel.querySelector('#wx-copy-2fa-key').onclick = async function () {
      if (!autoSession.twofaKey) return;
      await copyTextToClipboard(autoSession.twofaKey);
      updatePanelUI('Copied 2FA Key: ' + autoSession.twofaKey.slice(0, 8) + '...');
    };

    panel.querySelector('#wx-mode-manual').onclick = function () {
      switchWorkflowMode('manual');
    };
    panel.querySelector('#wx-mode-auto').onclick = function () {
      switchWorkflowMode('auto');
    };

    var mailFileInput = panel.querySelector('#wx-mail-file');
    panel.querySelector('#wx-upload-mail').onclick = function () {
      if (mailFileInput) mailFileInput.click();
    };
    if (mailFileInput) {
      mailFileInput.onchange = function () {
        var f = mailFileInput.files && mailFileInput.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          var txt = String(reader.result || '');
          saveListTextForMode('auto', txt);
          if (textarea && extSettings.workflowMode === 'auto') { textarea.value = txt; }
          syncSettingsUI();
        };
        reader.readAsText(f);
        mailFileInput.value = '';
      };
    }

    var loBtns = panel.querySelectorAll('[data-wx-logout]');
    for (var li = 0; li < loBtns.length; li++) {
      loBtns[li].onclick = function () {
        extSettings.logoutMode = this.getAttribute('data-wx-logout') || 'auto_logout';
        persistExtSettings();
        syncSettingsUI();
      };
    }
    var togAutoNext = panel.querySelector('#wx-tog-autonext');
    if (togAutoNext) togAutoNext.onclick = function () { extSettings.autoNextAccount = !extSettings.autoNextAccount; persistExtSettings(); syncSettingsUI(); };
    var togHumanSkip = panel.querySelector('#wx-tog-humanskip');
    if (togHumanSkip) togHumanSkip.onclick = function () { extSettings.autoSkipHuman = !extSettings.autoSkipHuman; persistExtSettings(); syncSettingsUI(); };
    var btnHumanCont = panel.querySelector('#wx-human-continue');
    if (btnHumanCont) btnHumanCont.onclick = function () { resolveHumanVerificationPrompt(true); };
    var btnHumanStop = panel.querySelector('#wx-human-stop');
    if (btnHumanStop) btnHumanStop.onclick = function () { resolveHumanVerificationPrompt(false); };
    panel.querySelector('#wx-tog-totp').onclick = function () { extSettings.autoTotp = !extSettings.autoTotp; persistExtSettings(); syncSettingsUI(); };
    panel.querySelector('#wx-tog-save').onclick = function () { extSettings.saveAccounts = !extSettings.saveAccounts; persistExtSettings(); syncSettingsUI(); };
    panel.querySelector('#wx-tog-em').onclick = function () { extSettings.saveEmail = !extSettings.saveEmail; persistExtSettings(); syncSettingsUI(); };
    panel.querySelector('#wx-tog-2fa').onclick = function () { extSettings.save2fa = !extSettings.save2fa; persistExtSettings(); syncSettingsUI(); };
    panel.querySelector('#wx-tog-ck').onclick = function () {
      extSettings.saveCookies = !extSettings.saveCookies;
      if (!extSettings.saveCookies) {
        clearLastCapturedCookies();
        autoSession.lastCookies = '';
        var cw = panel.querySelector('#igaf-cookie-wrap');
        if (cw) cw.style.display = 'none';
      }
      persistExtSettings();
      syncSettingsUI();
      updatePanelUI('Pre-Logout Cookies: ' + (extSettings.saveCookies ? 'ON (copies before logout)' : 'OFF (disabled)'));
    };
    panel.querySelector('#wx-tog-randpw').onclick = function () { extSettings.randomPassword = !extSettings.randomPassword; persistExtSettings(); syncSettingsUI(); };

    var cpInp = panel.querySelector('#wx-common-pw');
    if (cpInp) {
      cpInp.addEventListener('input', function () {
        extSettings.commonPassword = cpInp.value;
        persistExtSettings();
      });
    }
    if (dobInput) {
      dobInput.addEventListener('input', function () {
        extSettings.dob = dobInput.value;
        persistExtSettings();
      });
    }
    var pwFileInput = panel.querySelector('#wx-pw-file');
    panel.querySelector('#wx-upload-pw').onclick = function () { if (pwFileInput) pwFileInput.click(); };
    if (pwFileInput) {
      pwFileInput.onchange = function () {
        var f = pwFileInput.files && pwFileInput.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          passPool = String(reader.result || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 6; });
          persistPassPool();
        };
        reader.readAsText(f);
        pwFileInput.value = '';
      };
    }

    panel.querySelector('#wx-vtab-saved').onclick = function () { vaultTab = 'saved'; syncVaultUI(); };
    panel.querySelector('#wx-vtab-failed').onclick = function () { vaultTab = 'failed'; syncVaultUI(); };
    panel.querySelector('#wx-vault-copy').onclick = async function () {
      var list = vaultTab === 'saved' ? savedVault : failedVault;
      if (!list.length) return;
      await copyTextToClipboard(list.join('\n'));
      updatePanelUI('Copied ' + list.length + ' lines');
    };
    panel.querySelector('#wx-vault-dl').onclick = function () {
      var list = vaultTab === 'saved' ? savedVault : failedVault;
      if (!list.length) return;
      wxDownloadTxtFile(vaultTab === 'saved' ? 'save_account.txt' : 'failed_account.txt', list);
    };
    panel.querySelector('#wx-vault-dl-csv').onclick = function () {
      var list = vaultTab === 'saved' ? savedVault : failedVault;
      if (!list.length) { updatePanelUI('No accounts to export.'); return; }
      wxDownloadFile(
        vaultTab === 'saved' ? 'save_account.csv' : 'failed_account.csv',
        wxBuildSavedAccountsCsv(list),
        'text/csv;charset=utf-8'
      );
      updatePanelUI('Downloaded CSV Excel sheet (' + list.length + ')');
    };
    panel.querySelector('#wx-vault-restore').onclick = function () {
      if (vaultTab === 'saved') {
        if (!savedVaultBackup.length) {
          updatePanelUI('No cleared Saved accounts to restore.');
          return;
        }
        var restoredCount = savedVaultBackup.length;
        var merged = savedVaultBackup.slice();
        for (var i = 0; i < savedVault.length; i++) {
          if (merged.indexOf(savedVault[i]) === -1) merged.push(savedVault[i]);
        }
        savedVault = merged;
        savedVaultBackup = [];
        persistSavedVaultBackup();
        persistSavedVault();
        updatePanelUI('Restored ' + restoredCount + ' last cleared Saved accounts!');
      } else {
        if (!failedVaultBackup.length) {
          updatePanelUI('No cleared Failed mails to restore.');
          return;
        }
        var restoredFailCount = failedVaultBackup.length;
        var mergedFail = failedVaultBackup.slice();
        for (var j = 0; j < failedVault.length; j++) {
          if (mergedFail.indexOf(failedVault[j]) === -1) mergedFail.push(failedVault[j]);
        }
        failedVault = mergedFail;
        failedVaultBackup = [];
        persistFailedVaultBackup();
        persistFailedVault();
        updatePanelUI('Restored ' + restoredFailCount + ' last cleared Failed mails!');
      }
    };
    panel.querySelector('#wx-vault-clear').onclick = function () {
      if (vaultTab === 'saved') {
        if (savedVault.length > 0) {
          savedVaultBackup = savedVault.slice();
          persistSavedVaultBackup();
        }
        savedVault = [];
        persistSavedVault();
        updatePanelUI('Cleared Saved list (click Restore to recover last cleared)');
      } else {
        if (failedVault.length > 0) {
          failedVaultBackup = failedVault.slice();
          persistFailedVaultBackup();
        }
        failedVault = [];
        persistFailedVault();
        updatePanelUI('Cleared Failed list (click Restore to recover last cleared)');
      }
    };

    panel.querySelector('#igaf-size-down').onclick = function (e) {
      e.stopPropagation();
      panelSize.width = Math.max(220, (panelSize.width || 320) - 24);
      panelSize.scale = Math.max(0.7, Math.round(((panelSize.scale || 1) - 0.08) * 100) / 100);
      applyPanelSize();
      persistPanelSize();
    };
    panel.querySelector('#igaf-size-up').onclick = function (e) {
      e.stopPropagation();
      panelSize.width = Math.min(520, (panelSize.width || 320) + 24);
      panelSize.scale = Math.min(1.5, Math.round(((panelSize.scale || 1) + 0.08) * 100) / 100);
      applyPanelSize();
      persistPanelSize();
    };
    panel.querySelector('#igaf-min').onclick = function (e) {
      e.stopPropagation();
      setMinimized(true);
    };
    panel.querySelector('#igaf-close').onclick = function (e) {
      e.stopPropagation();
      panel.remove();
      if (fab) fab.remove();
    };

    var fabDragged = false;
    if (fab) {
      function startFabDrag(startX, startY) {
        fabDragged = false;
        var sx = startX - fab.offsetLeft, sy = startY - fab.offsetTop;
        function moveTo(cx, cy) {
          if (Math.abs(cx - startX) > 5 || Math.abs(cy - startY) > 5) {
            fabDragged = true;
            fab.style.left = Math.max(4, Math.min(window.innerWidth - 52, cx - sx)) + 'px';
            fab.style.top = Math.max(4, Math.min(window.innerHeight - 52, cy - sy)) + 'px';
            fab.style.right = 'auto';
          }
        }
        function mv(ev) { moveTo(ev.clientX, ev.clientY); }
        function tmv(ev) {
          if (ev.touches && ev.touches[0]) {
            ev.preventDefault();
            moveTo(ev.touches[0].clientX, ev.touches[0].clientY);
          }
        }
        function up() {
          document.removeEventListener('mousemove', mv);
          document.removeEventListener('mouseup', up);
          document.removeEventListener('touchmove', tmv);
          document.removeEventListener('touchend', up);
        }
        document.addEventListener('mousemove', mv);
        document.addEventListener('mouseup', up);
        document.addEventListener('touchmove', tmv, { passive: false });
        document.addEventListener('touchend', up);
      }
      fab.onmousedown = function (e) {
        if (e.button !== 0) return;
        startFabDrag(e.clientX, e.clientY);
      };
      fab.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches[0]) startFabDrag(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: true });
      fab.onclick = function () {
        if (fabDragged) {
          fabDragged = false;
          return;
        }
        setMinimized(false);
      };
    }

    panel.querySelector('#igaf-run').onclick = function () { startFullRun(true); };
    panel.querySelector('#igaf-stop').onclick = function () { stopAutomation('User clicked Stop'); };
    panel.querySelector('#igaf-logout').onclick = function () { triggerDirectLogout('Logging out via Instagram link...', true); };
    panel.querySelector('#igaf-clear').onclick = function () { clearAndResetAll(); };

    panel.querySelector('#igaf-check-cookies').onclick = function () {
      extSettings.saveCookies = !extSettings.saveCookies;
      if (!extSettings.saveCookies) {
        clearLastCapturedCookies();
        autoSession.lastCookies = '';
        var cw = panel.querySelector('#igaf-cookie-wrap');
        if (cw) cw.style.display = 'none';
      }
      persistExtSettings();
      syncSettingsUI();
      updatePanelUI('Pre-Logout Cookies: ' + (extSettings.saveCookies ? 'ON (copies before logout)' : 'OFF (disabled)'));
    };

    panel.querySelector('#igaf-copy-cookies').onclick = async function () {
      var out = panel.querySelector('#igaf-cookie-out');
      var copyBtn = panel.querySelector('#igaf-copy-cookies');
      var val = out ? String(out.value || '') : '';
      if (!val) return;
      var copiedOk = await copyTextToClipboard(val);
      copyBtn.textContent = copiedOk ? '✓ Copied!' : 'Press Ctrl+C from box';
      setTimeout(function () { copyBtn.textContent = 'Copy Cookies'; }, 2000);
    };

    try {
      hydratedListText = getBufferedListText(extSettings.workflowMode);
      if (hydratedListText !== null) {
        textarea.value = hydratedListText;
      }
    } catch (e) {}
    textarea.addEventListener('input', function () {
      saveListText(textarea.value);
      syncSettingsUI();
    });

    var drag = panel.querySelector('#igaf-drag');
    function startPanelDrag(startX, startY) {
      var sx = startX - panel.offsetLeft, sy = startY - panel.offsetTop;
      function moveTo(cx, cy) {
        panel.style.left = Math.max(4, Math.min(window.innerWidth - 60, cx - sx)) + 'px';
        panel.style.top = Math.max(4, Math.min(window.innerHeight - 48, cy - sy)) + 'px';
        panel.style.right = 'auto';
        panel.style.transformOrigin = 'top left';
      }
      function mv(ev) { moveTo(ev.clientX, ev.clientY); }
      function tmv(ev) {
        if (ev.touches && ev.touches[0]) {
          ev.preventDefault();
          moveTo(ev.touches[0].clientX, ev.touches[0].clientY);
        }
      }
      function up() {
        document.removeEventListener('mousemove', mv);
        document.removeEventListener('mouseup', up);
        document.removeEventListener('touchmove', tmv);
        document.removeEventListener('touchend', up);
      }
      document.addEventListener('mousemove', mv);
      document.addEventListener('mouseup', up);
      document.addEventListener('touchmove', tmv, { passive: false });
      document.addEventListener('touchend', up);
    }
    drag.onmousedown = function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      startPanelDrag(e.clientX, e.clientY);
    };
    drag.addEventListener('touchstart', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      if (e.touches && e.touches[0]) startPanelDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });

    // Corner drag-resize handle (Mouse + Touch)
    var resizeHandle = panel.querySelector('#igaf-resize-handle');
    if (resizeHandle) {
      function startCornerResize(startX, startY) {
        var initW = panelSize.width || panel.offsetWidth || 258;
        var initH = panelSize.taHeight || (textarea ? textarea.offsetHeight : 74) || 74;
        var curScale = panelSize.scale || 1;
        function moveTo(cx, cy) {
          var dx = (cx - startX) / curScale;
          var dy = (cy - startY) / curScale;
          panelSize.width = Math.round(initW + dx);
          panelSize.taHeight = Math.round(initH + dy);
          applyPanelSize();
        }
        function mv(ev) { moveTo(ev.clientX, ev.clientY); }
        function tmv(ev) {
          if (ev.touches && ev.touches[0]) {
            ev.preventDefault();
            moveTo(ev.touches[0].clientX, ev.touches[0].clientY);
          }
        }
        function up() {
          persistPanelSize();
          document.removeEventListener('mousemove', mv);
          document.removeEventListener('mouseup', up);
          document.removeEventListener('touchmove', tmv);
          document.removeEventListener('touchend', up);
        }
        document.addEventListener('mousemove', mv);
        document.addEventListener('mouseup', up);
        document.addEventListener('touchmove', tmv, { passive: false });
        document.addEventListener('touchend', up);
      }
      resizeHandle.onmousedown = function (e) {
        e.preventDefault();
        e.stopPropagation();
        startCornerResize(e.clientX, e.clientY);
      };
      resizeHandle.addEventListener('touchstart', function (e) {
        if (e.touches && e.touches[0]) {
          e.stopPropagation();
          startCornerResize(e.touches[0].clientX, e.touches[0].clientY);
        }
      }, { passive: true });
    }

    try {
      setMinimized(localStorage.getItem(MIN_KEY) === '1');
    } catch (e) {
      setMinimized(false);
    }

    applyPanelSize();
    restoreSavedPreLogoutCookies();
    syncLicenseUI();
    syncSettingsUI();
    syncVaultUI();
    switchPanelTab(activeTab);
    updatePanelUI();
  }

  function saveListText(val) {
    saveListTextForMode(extSettings.workflowMode, val);
  }

  function computeAccountInputSig(rawText, mode) {
    var txt = String(rawText || '').trim();
    if (!txt) return '';
    if (mode === 'auto') {
      var q = wxParseMailQueue(txt);
      if (!q.length) return '';
      var idx = (autoSession.queue && autoSession.index > 0 && autoSession.index < q.length && autoSession.currentMail && q[autoSession.index] && q[autoSession.index].email === autoSession.currentMail.email)
        ? autoSession.index
        : 0;
      var head = q[idx] || q[0];
      return 'auto:' + String(head.email || '').trim().toLowerCase() + '|' + String(head.raw_line || '').trim();
    }
    var d = parseList(txt);
    if (!d.email && !d.username && !d.password && !d.fullName) return '';
    return 'manual:' + [d.email, d.username, d.password, d.fullName].map(function (v) {
      return String(v || '').trim().toLowerCase();
    }).join('|');
  }

  async function startFullRun(doSubmit) {
    var licensed = await ensureLicenseValid(false);
    if (!licensed || !isRuntimePlatformMatched() || platformLockBlocked) {
      updatePanelUI(
        (!isRuntimePlatformMatched() || platformLockBlocked)
          ? (platformBlockedReason || getPlatformBlockMessage())
          : 'License required — activate key first.'
      );
      return;
    }
    if (!checkPageLanguageSupportedOrWarn(true)) {
      return;
    }
    var rawText = textarea ? textarea.value : '';
    var wantSubmit = doSubmit && CONFIG.AUTO_SUBMIT_DEFAULT && extSettings.logoutMode !== 'auto_fill';
    var currentSig = computeAccountInputSig(rawText, extSettings.workflowMode);
    var prevSig = runtimeState.activeAccountSig || autoSession.activeAccountSig || '';
    var isSameAccountResume = Boolean(currentSig && prevSig && currentSig === prevSig);

    // =========================================================================
    // CASE A: SAME ACCOUNT RESUME (User clicked Stop / did manual step, then clicked Start WITHOUT changing account)
    // Resume from the exact step/page currently open! Do NOT restart from Step 1!
    // =========================================================================
    if (isSameAccountResume) {
      runToken++;
      manualStopAt = 0;
      runtimeState.signupStartedAt = Date.now();
      var resumeToken = runToken;
      clearCookie(LOGOUT_ARM_COOKIE);
      initialUrlLogoutFlag = false;
      runtimeState.logoutArmed = false;
      runtimeState.logoutArmedAt = 0;
      runtimeState.lastSignupCode = '';
      runtimeState.lastSignupClickAt = 0;
      runtimeState.lastStep3RedirectAt = 0;
      runtimeState.lastStep10RedirectAt = 0;
      runtimeState.lastEmail2faCode = '';
      runtimeState.lastEmailAttempts = 0;
      runtimeState.lastEmailClickAt = 0;
      runtimeState.lastAuthCode = '';
      runtimeState.lastAuthAttempts = 0;
      runtimeState.lastAuthClickAt = 0;
      runtimeState.lastMethodAttempts = 0;
      runtimeState.lastMethodClickAt = 0;
      runtimeState.lastStartAttempts = 0;
      runtimeState.lastStartClickAt = 0;
      runtimeState.lastLogoutClickAt = 0;

      if (extSettings.workflowMode === 'auto') {
        var qResume = wxParseMailQueue(rawText);
        autoSession.active = true;
        if (qResume.length) autoSession.queue = qResume;
        if (!autoSession.currentMail && qResume.length) {
          autoSession.currentMail = qResume[autoSession.index || 0] || qResume[0];
        }
        persistAutoSession();
        syncSettingsUI();
      }

      if (isAccountsCenterHost()) {
        runtimeState.step10RedirectDone = false;
        setPhase(PHASES.SIGNUP_AND_2FA, true, 'Resuming 2FA from current step...');
        automationTick();
        return;
      }

      if (isHumanChallengePage() || findVisibleCodeInput(document)) {
        runtimeState.step2Submitted = false;
        setPhase(PHASES.SIGNUP_AND_2FA, true, 'Resuming current step...');
        automationTick();
        return;
      }

      if (looksLikeLoggedInHome() || (!isActualSignupFormPage() && !isLoggedOutLandingOrLoginPage())) {
        runtimeState.signupSubmitted = true;
        runtimeState.step2Submitted = true;
        runtimeState.step3RedirectDone = false;
        runtimeState.authCodeSubmitted = false;
        runtimeState.step10RedirectDone = false;
        await setBgWorkflowFlags({ step3Done: false, authCodeSubmitted: false, step10Done: false, logoutArmed: false });
        setPhase(PHASES.SIGNUP_AND_2FA, true, 'Resuming from Home — opening 2FA setup...');
        automationTick();
        return;
      }

      runtimeState.signupSubmitted = false;
      if (!isActualSignupFormPage()) {
        runtimeState.lastSignupRedirectAt = Date.now();
        setPhase(PHASES.SIGNUP_AND_2FA, true, 'Step 1: Opening Instagram Signup page...');
        await saveStateAsync();
        window.location.href = wxBuildInstagramUrlPreservingLang('https://www.instagram.com/accounts/emailsignup/');
        return;
      }
      var resumeAcct = (extSettings.workflowMode === 'auto' && autoSession.currentAcct)
        ? autoSession.currentAcct
        : parseList(rawText);
      var resumeDob = (extSettings.workflowMode === 'auto')
        ? wxPickAdultDob(extSettings.dob || CONFIG.DEFAULT_DOB)
        : (dobInput ? dobInput.value : CONFIG.DEFAULT_DOB);
      runtimeState.lastSignupFillAt = Date.now();
      setPhase(PHASES.SIGNUP_AND_2FA, true, 'Step 1: Filling signup form...');
      await fillSignupFormAndSubmit(resumeAcct, resumeDob, wantSubmit, resumeToken);
      return;
    }

    // =========================================================================
    // CASE B: NEW ACCOUNT (First run, or after Clear, or account details changed)
    // Reset all progress and start from Step 1!
    // =========================================================================
    if (extSettings.workflowMode === 'auto') {
      var q = wxParseMailQueue(rawText);
      if (!q.length) {
        updatePanelUI('Paste or upload mail lines first (Auto Mode).');
        return;
      }
      autoSession.active = true;
      autoSession.queue = q;
      autoSession.index = 0;
      autoSession.activeAccountSig = currentSig;
      runtimeState.activeAccountSig = currentSig;
      persistAutoSession();
      syncSettingsUI();
      await startAutoMailItemAt(0, wantSubmit);
      return;
    }

    var data = parseList(rawText);
    autoSession.active = false;
    autoSession.currentMail = null;
    autoSession.currentAcct = data;
    autoSession.twofaKey = '';
    autoSession.lastCookies = '';
    autoSession.twofaDone = false;
    autoSession.savedCurrent = false;
    autoSession.activeAccountSig = currentSig;
    persistAutoSession();

    runToken++;
    manualStopAt = 0;
    var myToken = runToken;
    clearLastCapturedCookies();
    clearCookie(LOGOUT_ARM_COOKIE);
    initialUrlLogoutFlag = false;
    await resetBgWorkflowFlags();
    runtimeState.activeAccountSig = currentSig;
    runtimeState.signupStartedAt = Date.now();
    runtimeState.logoutArmed = false;
    runtimeState.logoutArmedAt = 0;
    runtimeState.step2Submitted = false;
    runtimeState.step3RedirectDone = false;
    runtimeState.authCodeSubmitted = false;
    runtimeState.step10RedirectDone = false;
    runtimeState.logoutWaitStartedAt = 0;
    runtimeState.cookiesCopiedBeforeLogout = false;
    runtimeState.lastSignupCode = '';
    runtimeState.lastSignupClickAt = 0;
    runtimeState.lastStep3RedirectAt = 0;
    runtimeState.lastStep10RedirectAt = 0;
    runtimeState.lastEmail2faCode = '';
    runtimeState.lastEmailAttempts = 0;
    runtimeState.lastEmailClickAt = 0;
    runtimeState.lastAuthCode = '';
    runtimeState.lastAuthAttempts = 0;
    runtimeState.lastAuthClickAt = 0;
    runtimeState.lastMethodAttempts = 0;
    runtimeState.lastMethodClickAt = 0;
    runtimeState.lastStartAttempts = 0;
    runtimeState.lastStartClickAt = 0;
    runtimeState.lastMenuAttempts = 0;
    runtimeState.lastMenuClickAt = 0;
    runtimeState.lastLogoutClickAt = 0;
    runtimeState.lastHumanMenuAttempts = 0;
    runtimeState.lastHumanMenuClickAt = 0;
    runtimeState.lastHumanOptionAttempts = 0;
    runtimeState.lastHumanOptionClickAt = 0;
    runtimeState.signupSubmitted = false;
    runtimeState.lastSignupFillAt = 0;
    runtimeState.lastSignupRedirectAt = 0;
    runtimeState.step2FirstSeenAt = 0;
    runtimeState.step2ResendCount = 0;
    runtimeState.step2DidntGetClickAt = 0;
    runtimeState.step2DidntGetClickAttempts = 0;
    runtimeState.step2ResendPendingModal = false;
    runtimeState.step2LastResendDoneAt = 0;
    runtimeState.email8FirstSeenAt = 0;
    runtimeState.email8ResendCount = 0;
    runtimeState.email8LastResendClickAt = 0;
    runtimeState.email8ResendBtnSawHidden = false;

    if (!data.password && !data.email && !data.username) {
      if (isAccountsCenterHost() || isHumanChallengePage() || findVisibleCodeInput(document) || looksLikeLoggedInHome()) {
        setPhase(PHASES.SIGNUP_AND_2FA, true, 'Auto-detect started...');
        automationTick();
        return;
      }
      updatePanelUI('Enter account info first, then click Run.');
      return;
    }

    // If already on Accounts Center (e.g. cross-origin 2FA navigation on Android/Browser),
    // start 2FA automation immediately on this page — NEVER redirect back to /accounts/emailsignup/!
    if (isAccountsCenterHost()) {
      setPhase(PHASES.SIGNUP_AND_2FA, true, 'Step 4: Starting 2FA on Accounts Center...');
      await saveStateAsync();
      automationTick();
      return;
    }

    // Starting with a new account: navigate to /accounts/emailsignup/ if not already on the signup form!
    if (!isActualSignupFormPage()) {
      runtimeState.lastSignupRedirectAt = Date.now();
      setPhase(PHASES.SIGNUP_AND_2FA, true, 'Step 1: Opening Instagram Signup page...');
      await saveStateAsync();
      window.location.href = wxBuildInstagramUrlPreservingLang('https://www.instagram.com/accounts/emailsignup/');
      return;
    }

    runtimeState.lastSignupFillAt = Date.now();
    setPhase(PHASES.SIGNUP_AND_2FA, true, 'Step 1: Filling signup form...');
    await fillSignupFormAndSubmit(data, dobInput ? dobInput.value : CONFIG.DEFAULT_DOB, wantSubmit, myToken);
  }

  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
        if (!msg || !msg.type) return;
        if (msg.type === 'IG_CLEAR') { clearAndResetAll(); sendResponse({ ok: true }); return true; }
        if (msg.type === 'IG_STOP') { stopAutomation('Stopped from popup'); sendResponse({ ok: true }); return true; }
        if (msg.type === 'IG_STATUS') { sendResponse({ ok: true, state: runtimeState, license: licenseState }); return true; }
        if (msg.type === 'IG_GET_COOKIES') {
          if (!isRuntimePlatformMatched() || platformLockBlocked) {
            sendResponse({ ok: false, error: platformBlockedReason || getPlatformBlockMessage() });
            return true;
          }
          if (!licenseState.valid) {
            sendResponse({ ok: false, error: 'License required. Activate key in panel first.' });
            return true;
          }
          readFullInstagramCookiesAsync().then(function (ck) {
            sendResponse({ ok: true, cookies: ck.text, count: ck.count, full: !!ck.full, host: location.hostname });
          });
          return true;
        }
        if (msg.type === 'IG_FILL') {
          if (!isRuntimePlatformMatched() || platformLockBlocked) {
            sendResponse({ ok: false, error: platformBlockedReason || getPlatformBlockMessage() });
            return true;
          }
          if (!licenseState.valid) {
            sendResponse({ ok: false, error: 'License required. Activate key in panel first.' });
            return true;
          }
          if (textarea && typeof msg.list === 'string') { textarea.value = msg.list; saveListText(msg.list); }
          if (dobInput && msg.dob) dobInput.value = msg.dob;
          startFullRun(msg.submit !== false).then(function () { sendResponse({ ok: true }); });
          return true;
        }
      });
    }
  } catch (e) {}

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local' || !changes) return;
        if (changes[LIST_KEY_MANUAL]) {
          var nextMan = typeof changes[LIST_KEY_MANUAL].newValue === 'string' ? changes[LIST_KEY_MANUAL].newValue : '';
          manualListText = nextMan;
          try {
            if (nextMan) localStorage.setItem(LIST_KEY_MANUAL, nextMan);
            else localStorage.removeItem(LIST_KEY_MANUAL);
          } catch (e) {}
          if (extSettings.workflowMode !== 'auto') {
            hydratedListText = nextMan;
            if (textarea && textarea.value !== nextMan) textarea.value = nextMan;
          }
        }
        if (changes[LIST_KEY_AUTO]) {
          var nextAuto = typeof changes[LIST_KEY_AUTO].newValue === 'string' ? changes[LIST_KEY_AUTO].newValue : '';
          autoListText = nextAuto;
          try {
            if (nextAuto) localStorage.setItem(LIST_KEY_AUTO, nextAuto);
            else localStorage.removeItem(LIST_KEY_AUTO);
          } catch (e) {}
          if (extSettings.workflowMode === 'auto') {
            hydratedListText = nextAuto;
            if (textarea && textarea.value !== nextAuto) textarea.value = nextAuto;
          }
        }
        if (!changes[STATE_KEY]) return;
        var nextRaw = changes[STATE_KEY].newValue;
        if (!nextRaw) {
          runToken++;
          stopSignal++;
          manualStopAt = Date.now();
          fillingSignupNow = false;
          runtimeState.running = false;
          runtimeState.logoutArmed = false;
          runtimeState.logoutArmedAt = 0;
          runtimeState.phase = PHASES.IDLE;
          updatePanelUI();
          return;
        }
        try {
          var nextState = JSON.parse(nextRaw);
          if (nextState && nextState.running === false && (runtimeState.running || runtimeState.logoutArmed)) {
            if (nextState.updatedAt && runtimeState.updatedAt && Number(nextState.updatedAt) < Number(runtimeState.updatedAt)) {
              return;
            }
            runToken++;
            stopSignal++;
            manualStopAt = Date.now();
            fillingSignupNow = false;
            runtimeState.running = false;
            runtimeState.logoutArmed = false;
            runtimeState.logoutArmedAt = 0;
            runtimeState.phase = nextState.phase || PHASES.STOPPED;
            runtimeState.statusLabel = nextState.statusLabel || 'Stopped by user';
            try { localStorage.setItem(STATE_KEY, nextRaw); } catch (e) {}
            updatePanelUI();
          }
        } catch (e) {}
      });
    }
  } catch (e) {}

  // =========================================================================
  // BOOTSTRAP (Hydrate chrome.storage IMMEDIATELY before any tick + 220ms screen loop)
  // =========================================================================
  loadStateSync();
  loadLicenseCacheSync();
  hydrateAdvancedStateLocalSync();
  hydrateChromeStorage(function () {
    ensureLicenseValid(false);
  });

  function boot() {
    setTimeout(function () {
      createPanel();
      if (!storageHydrated) {
        hydrateChromeStorage(function () {
          ensureLicenseValid(false);
        });
      }
    }, 250);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') boot();
  else {
    document.addEventListener('DOMContentLoaded', boot);
    window.addEventListener('load', boot);
  }

  var lastDirectLogoutConfirmAt = 0;
  setInterval(function () {
    if (/instagram\.com$/i.test(location.hostname) && !document.getElementById('ig-autofill-panel')) {
      createPanel();
    }
    // Auto-confirm /accounts/logout/ dialog if Instagram shows a Log out button on phone/desktop
    if (isMainInstagramHost() && /^\/accounts\/logout/i.test(location.pathname || '')) {
      var confirmBtn = findHumanLogoutConfirmButton() || findLogoutMenuItem();
      if (!confirmBtn) {
        var loBtns = Array.prototype.slice.call(document.querySelectorAll('button, [role="button"]')).filter(function (el) {
          if (!visibleFast(el)) return false;
          var t = String(el.textContent || '').trim().toLowerCase();
          if (!t || CANCEL_WORDS.indexOf(t) !== -1 || t.length > 36) return false;
          return LOGOUT_WORDS.some(function (w) { return t === w || t.indexOf(w) !== -1; });
        });
        confirmBtn = loBtns.length ? loBtns[0] : null;
      }
      if (confirmBtn && (Date.now() - lastDirectLogoutConfirmAt > 1800)) {
        lastDirectLogoutConfirmAt = Date.now();
        safeClickButton(confirmBtn, undefined, stopSignal);
      }
      return;
    }
    // Seamless Auto-Queue continuation after direct link logout finishes
    if (tryContinueAutoNextAfterLogout()) {
      return;
    }
    if (runtimeState.running && !checkPageLanguageSupportedOrWarn(true)) {
      return;
    }
    automationTick();
  }, 220);

  setInterval(function () {
    if (licenseState.valid) {
      ensureLicenseValid(true);
    }
  }, LICENSE_CFG.VERIFY_INTERVAL_MS);

  try {
    if (typeof window !== 'undefined') {
      window.__wxAndroidBridge = {
        pushState: function () { notifyAndroidHostState(); },
        activateLicense: function (key) {
          return ensureLicenseValid(true, String(key || ''), true);
        },
        switchLicense: function () {
          stopAutomation('Switching license key');
          removeLocalKey(LICENSE_STORAGE_KEY);
          clearLicenseCache();
          licenseState.valid = false;
          licenseState.key = '';
          licenseState.error = 'Enter your phone license key (WXM-...) to activate.';
          syncLicenseUI();
          notifyAndroidHostState();
        },
        refreshLicense: function () {
          return ensureLicenseValid(true);
        },
        syncNativeLicense: function (jsonStr) {
          var data = null;
          try {
            data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
            if (data && data.valid && applyCachedLicenseObj(data)) {
              if (data.key) persistLocalPair(LICENSE_STORAGE_KEY, data.key);
              saveLicenseCache(data);
              syncLicenseUI();
              notifyAndroidHostState();
              return true;
            }
          } catch (e) {}
          clearLicenseCache();
          licenseState.valid = false;
          if (data && data.error) licenseState.error = String(data.error);
          if (runtimeState.running) stopAutomation('License expired or revoked');
          syncLicenseUI();
          notifyAndroidHostState();
          return false;
        },
        isRunning: function () {
          return !!runtimeState.running;
        },
        resetTaskState: function () {
          autoSession.twofaKey = '';
          autoSession.lastCookies = '';
          autoSession.twofaDone = false;
          autoSession.savedCurrent = false;
          autoSession.activeAccountSig = '';
          autoSession.lastQrActionAt = 0;
          autoSession.lastTotpFillAt = 0;
          runtimeState.activeAccountSig = '';
          runtimeState.running = false;
          runtimeState.phase = PHASES.IDLE;
          runtimeState.statusLabel = 'Idle — Preparing next account...';
          runtimeState.logoutArmed = false;
          runtimeState.logoutArmedAt = 0;
          runtimeState.step2Submitted = false;
          runtimeState.step3RedirectDone = false;
          runtimeState.authCodeSubmitted = false;
          runtimeState.step10RedirectDone = false;
          runtimeState.logoutWaitStartedAt = 0;
          runtimeState.cookiesCopiedBeforeLogout = false;
          runtimeState.lastSignupCode = '';
          runtimeState.lastEmail2faCode = '';
          runtimeState.lastEmailAttempts = 0;
          runtimeState.lastEmailClickAt = 0;
          runtimeState.lastAuthCode = '';
          runtimeState.lastAuthAttempts = 0;
          runtimeState.lastAuthClickAt = 0;
          runtimeState.lastMethodAttempts = 0;
          runtimeState.lastMethodClickAt = 0;
          runtimeState.lastStartAttempts = 0;
          runtimeState.lastStartClickAt = 0;
          runtimeState.step2FirstSeenAt = 0;
          runtimeState.step2ResendCount = 0;
          runtimeState.step2DidntGetClickAt = 0;
          runtimeState.step2DidntGetClickAttempts = 0;
          runtimeState.step2ResendPendingModal = false;
          runtimeState.step2LastResendDoneAt = 0;
          runtimeState.email8FirstSeenAt = 0;
          runtimeState.email8ResendCount = 0;
          runtimeState.email8LastResendClickAt = 0;
          runtimeState.email8ResendBtnSawHidden = false;
          try { clearLastCapturedCookies(); } catch (e) {}
          try { clearCookie(LOGOUT_ARM_COOKIE); } catch (e) {}
          try { persistAutoSession(); } catch (e) {}
          try { saveState(); } catch (e) {}
          try { resetBgWorkflowFlags(); } catch (e) {}
          notifyAndroidHostState();
          return true;
        },
        resetStep2ForRetry: function () {
          runtimeState.step2Submitted = false;
          runtimeState.lastSignupCode = '';
          runtimeState.lastSignupClickAt = 0;
          try { saveState(); } catch (e) {}
          notifyAndroidHostState();
          return true;
        },
        ensureRunning: function (nextListText) {
          var incomingText = typeof nextListText === 'string' ? nextListText : '';
          var incomingSig = incomingText.trim() ? computeAccountInputSig(incomingText, extSettings.workflowMode) : '';
          var curSig = runtimeState.activeAccountSig || autoSession.activeAccountSig || '';
          var accountChanged = Boolean(incomingSig && curSig && incomingSig !== curSig);
          if (runtimeState.running && !accountChanged) return true;
          if (incomingText.trim()) {
            if (textarea) textarea.value = incomingText;
            saveListText(incomingText);
          }
          startFullRun(true);
          return true;
        },
        startRun: function (nextListText) {
          if (typeof nextListText === 'string') {
            if (textarea) textarea.value = nextListText;
            saveListText(nextListText);
          }
          startFullRun(true);
        },
        stopRun: function () {
          stopAutomation('Stopped from menu');
        },
        clearAll: function () {
          clearAndResetAll();
        },
        triggerLogout: function () {
          triggerDirectLogout('Logging out via Instagram link...', true);
        },
        setListText: function (txt) {
          var v = String(txt || '');
          if (textarea) textarea.value = v;
          saveListText(v);
          syncSettingsUI();
          notifyAndroidHostState();
        },
        setWorkflowMode: function (mode) {
          switchWorkflowMode(mode);
        },
        updateSettings: function (patchJson) {
          try {
            var patch = typeof patchJson === 'string' ? JSON.parse(patchJson) : (patchJson || {});
            var modeChanged = (patch.workflowMode === 'auto' || patch.workflowMode === 'manual') && patch.workflowMode !== extSettings.workflowMode;
            if (modeChanged) switchWorkflowMode(patch.workflowMode);
            if (patch.logoutMode) extSettings.logoutMode = String(patch.logoutMode);
            if (typeof patch.autoTotp === 'boolean') extSettings.autoTotp = patch.autoTotp;
            if (typeof patch.autoNextAccount === 'boolean') extSettings.autoNextAccount = patch.autoNextAccount;
            if (typeof patch.autoSkipHuman === 'boolean') extSettings.autoSkipHuman = patch.autoSkipHuman;
            if (typeof patch.nativeAutoResend === 'boolean') window.__wxNativeAutoResend = patch.nativeAutoResend;
            if (typeof patch.saveAccounts === 'boolean') extSettings.saveAccounts = patch.saveAccounts;
            if (typeof patch.saveEmail === 'boolean') extSettings.saveEmail = patch.saveEmail;
            if (typeof patch.save2fa === 'boolean') extSettings.save2fa = patch.save2fa;
            if (typeof patch.saveCookies === 'boolean') {
              extSettings.saveCookies = patch.saveCookies;
              if (!extSettings.saveCookies) {
                clearLastCapturedCookies();
                autoSession.lastCookies = '';
              }
            }
            if (typeof patch.randomPassword === 'boolean') extSettings.randomPassword = patch.randomPassword;
            if (typeof patch.commonPassword === 'string') extSettings.commonPassword = patch.commonPassword;
            if (typeof patch.dob === 'string') extSettings.dob = patch.dob;
            persistExtSettings();
            syncSettingsUI();
            notifyAndroidHostState();
          } catch (e) {}
        },
        resolveHumanPrompt: function (shouldContinue) {
          return resolveHumanVerificationPrompt(!!shouldContinue);
        },
        setPassPoolText: function (txt) {
          passPool = String(txt || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(function (s) { return s.length >= 6; });
          persistPassPool();
          notifyAndroidHostState();
        },
        copy2faKey: function () {
          if (autoSession.twofaKey) {
            copyTextToClipboard(autoSession.twofaKey);
            updatePanelUI('Copied 2FA Key: ' + autoSession.twofaKey.slice(0, 8) + '...');
          }
        },
        fetchCookiesNow: function () {
          readFullInstagramCookiesAsync().then(function (ck) {
            if (ck && ck.text) {
              autoSession.lastCookies = ck.text;
              copyTextToClipboard(ck.text);
              updatePanelUI('Copied ' + ck.count + ' full Instagram cookies');
            } else {
              updatePanelUI('No cookies found yet');
            }
            notifyAndroidHostState();
          });
        },
        exportVault: function (kind, format) {
          var list = kind === 'failed' ? failedVault : savedVault;
          if (!list.length) {
            updatePanelUI('No accounts to export yet.');
            return;
          }
          if (format === 'csv') {
            wxDownloadFile(
              kind === 'failed' ? 'failed_account.csv' : 'save_account.csv',
              wxBuildSavedAccountsCsv(list),
              'text/csv;charset=utf-8'
            );
          } else {
            wxDownloadTxtFile(kind === 'failed' ? 'failed_account.txt' : 'save_account.txt', list);
          }
        },
        copyVault: function (kind) {
          var list = kind === 'failed' ? failedVault : savedVault;
          if (!list.length) return;
          copyTextToClipboard(list.join('\n'));
          updatePanelUI('Copied ' + list.length + ' lines');
        },
        restoreVault: function (kind) {
          if (kind === 'failed') {
            if (!failedVaultBackup.length) return;
            var mergedFail = failedVaultBackup.slice();
            for (var j = 0; j < failedVault.length; j++) {
              if (mergedFail.indexOf(failedVault[j]) === -1) mergedFail.push(failedVault[j]);
            }
            failedVault = mergedFail;
            failedVaultBackup = [];
            persistFailedVaultBackup();
            persistFailedVault();
          } else {
            if (!savedVaultBackup.length) return;
            var merged = savedVaultBackup.slice();
            for (var i = 0; i < savedVault.length; i++) {
              if (merged.indexOf(savedVault[i]) === -1) merged.push(savedVault[i]);
            }
            savedVault = merged;
            savedVaultBackup = [];
            persistSavedVaultBackup();
            persistSavedVault();
          }
          notifyAndroidHostState();
        },
        clearVault: function (kind) {
          if (kind === 'failed') {
            if (failedVault.length > 0) {
              failedVaultBackup = failedVault.slice();
              persistFailedVaultBackup();
            }
            failedVault = [];
            persistFailedVault();
          } else {
            if (savedVault.length > 0) {
              savedVaultBackup = savedVault.slice();
              persistSavedVaultBackup();
            }
            savedVault = [];
            persistSavedVault();
          }
          notifyAndroidHostState();
        }
      };
    }
  } catch (e) {}
})();

