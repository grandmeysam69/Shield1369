(function () {
  "use strict";

  function applyPageDefuser() {
    if (window !== window.top) return;
    const host = (location.hostname || "").toLowerCase();
    // Soft98.ir is handled completely at network script-patch level.
    if (/(^|\.)soft98\.ir$/.test(host)) return;
    if (typeof window.wrappedJSObject === "undefined") return;

    const win = window.wrappedJSObject;
    let defused = 0;

    function safeExportFn(fn, targetObj, name) {
      try {
        if (typeof exportFunction === "function") {
          return exportFunction(fn, targetObj, { defineAs: name });
        }
      } catch (_) {}
      return null;
    }

    // 1. Neutralize Admiral anti-adblock bootstrap (window.admiral)
    try {
      if (!win.admiral) {
        const admiralStub = safeExportFn(function () {}, win, "admiral");
        if (admiralStub) {
          admiralStub.q = new win.Array();
          admiralStub.v = 4;
          win.Object.defineProperty(win, "admiral", {
            configurable: true,
            get: safeExportFn(function () { return admiralStub; }, win),
            set: safeExportFn(function () {}, win),
          });
          defused += 1;
        }
      }
    } catch (_) {}

    // 2. Neutralize BlockAdBlock / FuckAdBlock / SniffAdBlock
    try {
      const babNames = [
        "blockAdBlock",
        "fuckAdBlock",
        "sniffAdBlock",
        "BlockAdBlock",
        "FuckAdBlock",
      ];
      const babProto = new win.Object();
      babProto.on = safeExportFn(function (detected, fn) {
        if (!detected && typeof fn === "function") {
          try { fn(); } catch (_) {}
        }
        return this;
      }, win);
      babProto.onDetected = safeExportFn(function () { return this; }, win);
      babProto.onNotDetected = safeExportFn(function (fn) {
        if (typeof fn === "function") {
          try { fn(); } catch (_) {}
        }
        return this;
      }, win);
      babProto.check = safeExportFn(function () { return false; }, win);
      babProto.setOption = safeExportFn(function () { return this; }, win);

      for (let i = 0; i < babNames.length; i++) {
        const prop = babNames[i];
        if (!win[prop]) {
          win.Object.defineProperty(win, prop, {
            configurable: true,
            get: safeExportFn(function () { return babProto; }, win),
            set: safeExportFn(function () {}, win),
          });
        }
      }
    } catch (_) {}

    // 3. Keep PMC bait flag false (Variety, RollingStone, Deadline, etc.)
    try {
      win.Object.defineProperty(win, "pmc_is_adblocked", {
        configurable: true,
        get: safeExportFn(function () { return false; }, win),
        set: safeExportFn(function () {}, win),
      });
    } catch (_) {}

    // 4. Safe googletag stub so blocked gpt.js does not break site callbacks
    try {
      if (!win.googletag) {
        const gt = new win.Object();
        gt.apiReady = true;
        gt.cmd = new win.Array();
        gt.cmd.push = safeExportFn(function (fn) {
          if (typeof fn === "function") {
            try { fn(); } catch (_) {}
          }
          return 1;
        }, win);
        const noopChain = safeExportFn(function () { return gt; }, win);
        const slotObj = new win.Object();
        slotObj.addService = noopChain;
        slotObj.setTargeting = noopChain;
        slotObj.defineSizeMapping = noopChain;
        slotObj.setCollapseEmptyDiv = noopChain;
        const pubadsObj = new win.Object();
        pubadsObj.enableSingleRequest = noopChain;
        pubadsObj.collapseEmptyDivs = noopChain;
        pubadsObj.setTargeting = noopChain;
        pubadsObj.addEventListener = noopChain;
        pubadsObj.refresh = noopChain;
        gt.pubads = safeExportFn(function () { return pubadsObj; }, win);
        gt.companionAds = safeExportFn(function () { return pubadsObj; }, win);
        gt.sizeMapping = safeExportFn(function () {
          const sm = new win.Object();
          sm.addSize = safeExportFn(function () { return sm; }, win);
          sm.build = safeExportFn(function () { return new win.Array(); }, win);
          return sm;
        }, win);
        gt.defineSlot = safeExportFn(function () { return slotObj; }, win);
        gt.defineOutOfPageSlot = safeExportFn(function () { return slotObj; }, win);
        gt.enableServices = noopChain;
        gt.display = noopChain;
        gt.destroySlots = noopChain;
        win.googletag = gt;
      }
    } catch (_) {}

    // 5. YouTube initial player response ad pruning (prevents pre-roll & enforcement checks)
    if (/(^|\.)youtube\.com$/.test(host)) {
      try {
        let ytRespVal = win.ytInitialPlayerResponse;
        function pruneYtObj(obj) {
          if (!obj || typeof obj !== "object") return obj;
          try {
            delete obj.adPlacements;
            delete obj.playerAds;
            delete obj.adSlots;
            delete obj.adBreakHeartbeatParams;
          } catch (_) {}
          return obj;
        }
        if (ytRespVal) pruneYtObj(ytRespVal);
        win.Object.defineProperty(win, "ytInitialPlayerResponse", {
          configurable: true,
          get: safeExportFn(function () { return ytRespVal; }, win),
          set: safeExportFn(function (v) {
            ytRespVal = pruneYtObj(v);
            defused += 1;
          }, win),
        });
      } catch (_) {}
    }

    if (defused > 0) {
      browser.runtime
        .sendMessage({ type: "reportDefused", count: defused })
        .catch(function () {});
    }
  }

  browser.storage.local
    .get({ enabled: true, disabledHosts: [] })
    .then(function (res) {
      if (res.enabled === false) return;
      const host = (location.hostname || "").toLowerCase();
      const disabled = Array.isArray(res.disabledHosts) ? res.disabledHosts : [];
      if (disabled.some((d) => host === d || host.endsWith("." + d))) return;
      applyPageDefuser();
    })
    .catch(function () {});
})();
