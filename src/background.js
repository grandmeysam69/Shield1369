(function () {
  "use strict";

  const SOFT98_TEMPLATE_JS_RE =
    /^https?:\/\/([^/]+\.)?soft98\.ir\/templates\/.*\.js(\?.*)?$/i;
  const APARAT_VIDEO_API_RE =
    /^https?:\/\/([^/]+\.)?aparat\.(com|ir)\/api\/fa\/v1\/video\/video\/show\//i;
  const YOUTUBE_PLAYER_API_RE =
    /^https?:\/\/([^/]+\.)?youtube\.com\/youtubei\/v1\/player/i;

  let isEnabled = true;
  let disabledHosts = new Set();
  const tabStats = new Map();

  function extractHost(url) {
    if (!url) return "";
    try {
      return new URL(url).hostname.toLowerCase();
    } catch (_) {
      return "";
    }
  }

  function isHostDisabled(host) {
    if (!host) return false;
    const h = host.toLowerCase();
    for (const d of disabledHosts) {
      if (h === d || h.endsWith("." + d)) return true;
    }
    return false;
  }

  function getPageHostForRequest(details) {
    const tabStat = details.tabId >= 0 ? tabStats.get(details.tabId) : null;
    if (tabStat && tabStat.pageHost) return tabStat.pageHost;
    return extractHost(details.documentUrl || details.originUrl || "");
  }

  function getOrCreateStats(tabId, pageHost) {
    if (tabId < 0) return null;
    let s = tabStats.get(tabId);
    if (!s) {
      const adapters = AdBlockerRules.getAdaptersForHost(pageHost);
      s = {
        pageHost: pageHost || "",
        adapterName: adapters.length > 0 ? adapters[0].name : "",
        blockedRequests: 0,
        removedElements: 0,
        defusedScripts: 0,
        scriptPatched: false,
      };
      tabStats.set(tabId, s);
    }
    return s;
  }

  function updateBadge(tabId) {
    if (tabId < 0) return;
    const s = tabStats.get(tabId);
    if (!isEnabled || (s && isHostDisabled(s.pageHost))) {
      browser.browserAction.setBadgeText({ text: "OFF", tabId: tabId });
      browser.browserAction.setBadgeBackgroundColor({
        color: "#6c757d",
        tabId: tabId,
      });
      return;
    }
    const total = s
      ? s.blockedRequests + s.removedElements + s.defusedScripts
      : 0;
    browser.browserAction.setBadgeText({
      text: total > 0 ? String(total) : "",
      tabId: tabId,
    });
    browser.browserAction.setBadgeBackgroundColor({
      color: "#198754",
      tabId: tabId,
    });
  }

  function addCacheBustParam(url) {
    const sep = url.indexOf("?") === -1 ? "?" : "&";
    return url + sep + "_s98=1";
  }

  function hasCacheBustParam(url) {
    return /[?&]_s98=1(&|$)/.test(url);
  }

  function attachResponseFilter(requestId, transformFn, onPatched) {
    const filter = browser.webRequest.filterResponseData(requestId);
    const decoder = new TextDecoder("utf-8");
    const encoder = new TextEncoder();
    const chunks = [];

    filter.ondata = function (event) {
      chunks.push(decoder.decode(event.data, { stream: true }));
    };

    filter.onstop = function () {
      chunks.push(decoder.decode());
      const raw = chunks.join("");
      let output = raw;
      try {
        const res = transformFn(raw);
        output = res.code;
        if (res.patched && onPatched) {
          onPatched(res);
        }
      } catch (err) {
        console.error("[Universal Ad-Blocker] Filter error:", err);
      }
      filter.write(encoder.encode(output));
      filter.close();
    };

    filter.onerror = function () {
      try {
        filter.disconnect();
      } catch (_) {}
    };
  }

  browser.storage.local
    .get({ enabled: true, disabledHosts: [] })
    .then(function (res) {
      isEnabled = res.enabled !== false;
      disabledHosts = new Set(
        Array.isArray(res.disabledHosts) ? res.disabledHosts : []
      );
    });

  browser.storage.onChanged.addListener(function (changes, area) {
    if (area !== "local") return;
    if (changes.enabled) {
      isEnabled = changes.enabled.newValue !== false;
    }
    if (changes.disabledHosts) {
      disabledHosts = new Set(
        Array.isArray(changes.disabledHosts.newValue)
          ? changes.disabledHosts.newValue
          : []
      );
    }
    for (const tabId of tabStats.keys()) {
      updateBadge(tabId);
    }
  });

  browser.tabs.onRemoved.addListener(function (tabId) {
    tabStats.delete(tabId);
  });

  browser.webRequest.onBeforeRequest.addListener(
    function (details) {
      if (details.type === "main_frame") {
        const host = extractHost(details.url);
        const adapters = AdBlockerRules.getAdaptersForHost(host);
        tabStats.set(details.tabId, {
          pageHost: host,
          adapterName: adapters.length > 0 ? adapters[0].name : "",
          blockedRequests: 0,
          removedElements: 0,
          defusedScripts: 0,
          scriptPatched: false,
        });
        updateBadge(details.tabId);
        return {};
      }

      if (!isEnabled) return {};

      const pageHost = getPageHostForRequest(details);
      if (isHostDisabled(pageHost)) return {};

      // 1. Soft98.ir template JS unpack & structural anti-adblock neutralization
      if (
        details.type === "script" &&
        SOFT98_TEMPLATE_JS_RE.test(details.url)
      ) {
        if (!hasCacheBustParam(details.url)) {
          return { redirectUrl: addCacheBustParam(details.url) };
        }
        attachResponseFilter(
          details.requestId,
          function (raw) {
            return Soft98Patcher.patchSoft98Script(raw);
          },
          function () {
            const s = getOrCreateStats(details.tabId, pageHost);
            if (s) {
              s.scriptPatched = true;
              s.defusedScripts += 1;
              updateBadge(details.tabId);
            }
          }
        );
        return {};
      }

      // 2. Aparat video API JSON ad stripping (instant playback, no pre-roll stall)
      if (APARAT_VIDEO_API_RE.test(details.url)) {
        attachResponseFilter(
          details.requestId,
          function (raw) {
            return Soft98Patcher.patchAparatVideoJson(raw);
          },
          function () {
            const s = getOrCreateStats(details.tabId, pageHost);
            if (s) {
              s.defusedScripts += 1;
              updateBadge(details.tabId);
            }
          }
        );
        return {};
      }

      // 2b. YouTube player API JSON ad stripping
      if (YOUTUBE_PLAYER_API_RE.test(details.url)) {
        attachResponseFilter(
          details.requestId,
          function (raw) {
            return Soft98Patcher.patchYouTubePlayerJson(raw);
          },
          function () {
            const s = getOrCreateStats(details.tabId, pageHost);
            if (s) {
              s.defusedScripts += 1;
              updateBadge(details.tabId);
            }
          }
        );
        return {};
      }

      // 3. VAST endpoints -> return empty VAST XML immediately so players skip ads
      if (AdBlockerRules.isVastUrl(details.url)) {
        attachResponseFilter(
          details.requestId,
          function () {
            return { code: Soft98Patcher.EMPTY_VAST_XML, patched: true };
          },
          function () {
            const s = getOrCreateStats(details.tabId, pageHost);
            if (s) {
              s.blockedRequests += 1;
              updateBadge(details.tabId);
            }
          }
        );
        return {};
      }

      // 4. General ad/tracker network blocking (only subresources, never top-level navigation)
      const reqHost = extractHost(details.url);
      if (
        AdBlockerRules.isAdHost(reqHost) ||
        AdBlockerRules.isAdUrl(details.url)
      ) {
        const s = getOrCreateStats(details.tabId, pageHost);
        if (s) {
          s.blockedRequests += 1;
          updateBadge(details.tabId);
        }
        return { cancel: true };
      }

      return {};
    },
    { urls: ["<all_urls>"] },
    ["blocking"]
  );

  browser.webRequest.onBeforeSendHeaders.addListener(
    function (details) {
      if (!isEnabled || !SOFT98_TEMPLATE_JS_RE.test(details.url)) {
        return {};
      }
      const headers = details.requestHeaders.filter(function (h) {
        const name = h.name.toLowerCase();
        return name !== "if-none-match" && name !== "if-modified-since";
      });
      return { requestHeaders: headers };
    },
    { urls: ["*://*.soft98.ir/templates/*.js*"] },
    ["blocking", "requestHeaders"]
  );

  browser.webRequest.onHeadersReceived.addListener(
    function (details) {
      if (!isEnabled || !SOFT98_TEMPLATE_JS_RE.test(details.url)) {
        return {};
      }
      const headers = details.responseHeaders.filter(function (h) {
        const name = h.name.toLowerCase();
        return name !== "cache-control" && name !== "expires" && name !== "etag";
      });
      headers.push({
        name: "Cache-Control",
        value: "no-store, no-cache, must-revalidate",
      });
      return { responseHeaders: headers };
    },
    { urls: ["*://*.soft98.ir/templates/*.js*"] },
    ["blocking", "responseHeaders"]
  );

  browser.runtime.onMessage.addListener(function (msg, sender) {
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "reportRemoved" && sender.tab) {
      const host = extractHost(sender.tab.url);
      const s = getOrCreateStats(sender.tab.id, host);
      if (s && typeof msg.count === "number" && msg.count > 0) {
        s.removedElements += msg.count;
        updateBadge(sender.tab.id);
      }
      return Promise.resolve({ ok: true });
    }

    if (msg.type === "reportDefused" && sender.tab) {
      const host = extractHost(sender.tab.url);
      const s = getOrCreateStats(sender.tab.id, host);
      if (s && typeof msg.count === "number" && msg.count > 0) {
        s.defusedScripts += msg.count;
        s.scriptPatched = true;
        updateBadge(sender.tab.id);
      }
      return Promise.resolve({ ok: true });
    }

    if (msg.type === "getStatus") {
      const stats =
        typeof msg.tabId === "number" ? tabStats.get(msg.tabId) || null : null;
      return Promise.resolve({
        enabled: isEnabled,
        disabledHosts: Array.from(disabledHosts),
        stats: stats,
      });
    }

    if (msg.type === "setEnabled") {
      isEnabled = Boolean(msg.enabled);
      return browser.storage.local.set({ enabled: isEnabled }).then(function () {
        for (const tabId of tabStats.keys()) {
          updateBadge(tabId);
        }
        return { enabled: isEnabled };
      });
    }

    if (msg.type === "toggleHost" && typeof msg.host === "string") {
      const h = msg.host.toLowerCase();
      if (disabledHosts.has(h)) {
        disabledHosts.delete(h);
      } else {
        disabledHosts.add(h);
      }
      const list = Array.from(disabledHosts);
      return browser.storage.local
        .set({ disabledHosts: list })
        .then(function () {
          for (const tabId of tabStats.keys()) {
            updateBadge(tabId);
          }
          return { disabledHosts: list, hostDisabled: disabledHosts.has(h) };
        });
    }
  });
})();
