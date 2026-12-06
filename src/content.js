(function () {
  "use strict";

  const ext = typeof browser !== "undefined" ? browser : chrome;
  const HOST = (location.hostname || "").toLowerCase();
  const ADAPTERS = AdBlockerRules.getAdaptersForHost(HOST);
  const IS_SOFT98 = /(^|\.)soft98\.ir$/i.test(HOST);
  const IS_VARZESH3 = /(^|\.)varzesh3\.(ir|com)$/i.test(HOST);
  const IS_ZOOMIT_GROUP = /(^|\.)(zoomit|zoomg)\.ir$/i.test(HOST);
  const IS_YOUTUBE = /(^|\.)youtube\.com$/i.test(HOST);

  const GLOBAL_KNOWN_SELECTORS = [
    "ins.adsbygoogle",
    '[id^="div-gpt-ad"]',
    '[id^="google_ads_iframe"]',
    "[data-google-query-id]",
    ".OUTBRAIN",
    '[id^="taboola-"]',
    ".trc_rbox",
    '[id^="mgid"]',
    ".mgbox",
    ".fc-ab-root",
    "iframe[src*='doubleclick.net']",
    "iframe[src*='googlesyndication.com']",
    "iframe[src*='yektanet.com']",
    "iframe[src*='mediaad.org']",
    "iframe[src*='sabavision.com']",
    "iframe[src*='tavoos.net']",
  ];

  // Combine selectors from matching adapters + global known selectors.
  const COMBINED_SELECTOR = Array.from(
    new Set(
      ADAPTERS.reduce(
        function (acc, a) {
          return acc.concat(a.selectors || []);
        },
        GLOBAL_KNOWN_SELECTORS.slice()
      )
    )
  ).join(",");

  const STRICT_AD_TOKEN_RE =
    /(?:^|[-_])(ad[-_]?slot|ad[-_]?unit|ad[-_]?box|ad[-_]?wrapper|ad[-_]?container|ad[-_]?banner|banner[-_]?ad|sticky[-_]?adv?|floating[-_]?ad|popup[-_]?ads?|tabligh(?:at)?|tbligh|sponsor(?:ed)?[-_]?ad|dfp[-_]?ad|header[-_]?adv|mobile[-_]?adv)(?:[-_0-9]|$)/i;

  const AD_LABEL_RE = /^(تبلیغات|تبلیغ|آگهی|advertisement|sponsored|ad)$/i;
  const PROTECTED_TAGS = new Set([
    "HTML",
    "HEAD",
    "BODY",
    "MAIN",
    "NAV",
    "ARTICLE",
    "FORM",
    "VIDEO",
    "AUDIO",
  ]);
  const PROTECTED_IDS = new Set([
    "cbdt",
    "cbdb",
    "tbdl",
    "dbdll",
    "lbdo",
    "v3-app",
    "pmc-ad-bait",
  ]);

  let removedBuffer = 0;
  let flushScheduled = false;
  let observer = null;

  function queueReport(count) {
    if (count <= 0) return;
    removedBuffer += count;
    if (flushScheduled) return;
    flushScheduled = true;
    setTimeout(function () {
      const toSend = removedBuffer;
      removedBuffer = 0;
      flushScheduled = false;
      if (toSend > 0) {
        try {
          const p = ext.runtime.sendMessage({ type: "reportRemoved", count: toSend });
          if (p && p.catch) p.catch(function () {});
        } catch (_) {}
      }
    }, 150);
  }

  function isHrOnlyElement(el) {
    return (
      el &&
      el.nodeType === 1 &&
      el.children.length === 1 &&
      el.firstElementChild.tagName === "HR" &&
      el.textContent.trim() === ""
    );
  }

  function isBaitElement(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === "pmc-ad-bait" || el.classList.contains("ad-bait")) return true;
    const style = el.getAttribute("style") || "";
    if (/left:\s*-\d{4,}px/i.test(style) && el.textContent.trim().length <= 5) {
      return true;
    }
    return false;
  }

  function isProtectedElement(el) {
    if (!el || el.nodeType !== 1) return true;
    if (PROTECTED_TAGS.has(el.tagName)) return true;
    if (el.id && PROTECTED_IDS.has(el.id)) return true;
    if (isBaitElement(el)) return true;
    return false;
  }

  function cleanupEmptyWrappers(parent, maxLevels) {
    let cur = parent;
    let level = 0;
    while (
      cur &&
      level < maxLevels &&
      cur.nodeType === 1 &&
      !isProtectedElement(cur) &&
      (cur.tagName === "DIV" || cur.tagName === "ASIDE" || cur.tagName === "SECTION")
    ) {
      if (cur.children.length === 0 && cur.textContent.trim() === "") {
        const nextParent = cur.parentElement;
        cur.remove();
        cur = nextParent;
        level += 1;
      } else {
        break;
      }
    }
  }

  function removeElementCleanly(el) {
    if (!el || !el.isConnected || isProtectedElement(el)) return 0;

    // Soft98-specific wrapper & divider cleanups
    if (IS_SOFT98) {
      if (el.id === "abddh") {
        const col = el.parentElement;
        if (
          col &&
          col.classList.contains("cbd1211") &&
          col.classList.contains("cbdlg11") &&
          col.children.length === 1
        ) {
          col.remove();
          return 1;
        }
        el.remove();
        return 1;
      }
      if (el.id === "sbds") {
        const prev = el.previousElementSibling;
        if (prev && prev.tagName === "HR") prev.remove();
        el.remove();
        return 1;
      }
      if (el.id && el.id.indexOf("kaprila") === 0) {
        const parent = el.parentElement;
        if (parent && parent.classList.contains("tbdc") && parent.children.length === 1) {
          parent.remove();
          return 1;
        }
        el.remove();
        return 1;
      }
      if (el.classList.contains("item-sell") || el.classList.contains("dbdlli-buysellads")) {
        const prev = el.previousElementSibling;
        const next = el.nextElementSibling;
        if (isHrOnlyElement(prev) && isHrOnlyElement(next)) prev.remove();
        el.remove();
        return 1;
      }
      if (el.tagName === "IMG" || el.tagName === "A") {
        const card = el.closest(".abdd, .abdds, .abddf, #sbds");
        if (card && card !== el) return removeElementCleanly(card);
      }
    }

    // Varzesh3: remove enclosing [data-zone] if all links inside are ads
    if (IS_VARZESH3) {
      const zone = el.closest("[data-zone]");
      if (zone && !isProtectedElement(zone)) {
        const links = zone.querySelectorAll("a[href]");
        const allAdLinks =
          links.length > 0 &&
          Array.from(links).every(function (a) {
            return (
              a.hasAttribute("data-ad") ||
              (a.getAttribute("href") || "").indexOf("biz.varzesh3.ir") !== -1
            );
          });
        if (allAdLinks || zone.querySelectorAll("[data-ad]").length > 0) {
          const zp = zone.parentElement;
          zone.remove();
          cleanupEmptyWrappers(zp, 1);
          return 1;
        }
      }
    }

    // Zoomit / Zoomg: remove outer aspect-ratio skeleton & max-w ad wrapper
    if (IS_ZOOMIT_GROUP && el.hasAttribute("data-ad-early")) {
      const outer =
        el.closest('[class*="max-w-(--ad-max)"]') ||
        el.closest(".relative.w-full");
      if (outer && !isProtectedElement(outer)) {
        const op = outer.parentElement;
        outer.remove();
        cleanupEmptyWrappers(op, 1);
        return 1;
      }
    }

    // Digiato / Vigiato: remove enclosing .digiBannerArea when digiad-* matched
    if (el.id && el.id.indexOf("digiad-") === 0) {
      const area = el.closest(".digiBannerArea");
      if (area && !isProtectedElement(area)) {
        area.remove();
        return 1;
      }
    }

    // Funding Choices anti-adblock modal: remove and unlock scroll
    if (el.classList && el.classList.contains("fc-ab-root")) {
      el.remove();
      if (document.body) document.body.style.removeProperty("overflow");
      if (document.documentElement) document.documentElement.style.removeProperty("overflow");
      return 1;
    }

    // YouTube: remove enclosing home grid card / enforcement dialog cleanly
    if (IS_YOUTUBE) {
      if (el.tagName === "YTD-AD-SLOT-RENDERER") {
        const card = el.closest("ytd-rich-item-renderer");
        if (card && !isProtectedElement(card)) {
          card.remove();
          return 1;
        }
      }
      if (el.tagName === "YTD-ENFORCEMENT-MESSAGE-VIEW-MODEL") {
        const dialog = el.closest("tp-yt-paper-dialog");
        if (dialog) {
          dialog.remove();
          return 1;
        }
      }
    }

    // General: if a standalone ad IMG/A sits inside a tiny ad wrapper, remove wrapper
    if (el.tagName === "IMG" || el.tagName === "A") {
      const box = el.closest(
        ".abdd, .abdds, .abddf, #sbds, .yn-bnr, .digiBannerArea, .bam-floating-ad, .tavoos-bnr"
      );
      if (box && box !== el && !isProtectedElement(box)) {
        return removeElementCleanly(box);
      }
    }

    const parent = el.parentElement;
    el.remove();
    cleanupEmptyWrappers(parent, 1);
    return 1;
  }

  /**
   * Intelligent multi-signal heuristic detector for sites without explicit rules.
   * Conservative by design: never removes editorial articles, navbars, forms, or players.
   */
  function heuristicScan(root) {
    if (!root || root.nodeType !== 1 || !root.querySelectorAll) return 0;
    let count = 0;

    // Signal A: Links/images pointing directly to known ad networks
    const media = root.querySelectorAll("a[href], img[src], iframe[src]");
    for (let i = 0; i < media.length; i++) {
      const node = media[i];
      if (!node.isConnected) continue;
      const url = node.getAttribute("href") || node.getAttribute("src") || "";
      if (!url || url.startsWith("#") || url.startsWith("javascript:")) continue;

      let reqHost = "";
      try {
        reqHost = new URL(url, location.href).hostname;
      } catch (_) {}

      if (
        (reqHost && reqHost !== HOST && AdBlockerRules.isAdHost(reqHost)) ||
        AdBlockerRules.isAdUrl(url)
      ) {
        // Walk up to a compact ad slot wrapper if safe
        let target = node;
        const p = node.parentElement;
        if (
          p &&
          !isProtectedElement(p) &&
          p.children.length <= 3 &&
          p.textContent.trim().length < 120 &&
          !p.querySelector("article, h1, form, input, video, nav")
        ) {
          target = p;
        }
        count += removeElementCleanly(target);
      }
    }

    // Signal B & C: Strict ad-token class/id OR explicit "تبلیغات / Advertisement" card
    const candidates = root.querySelectorAll("div, section, aside, ins");
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!el.isConnected || isProtectedElement(el)) continue;

      const idStr = el.id || "";
      const clsStr = typeof el.className === "string" ? el.className : "";
      const hasStrictToken =
        STRICT_AD_TOKEN_RE.test(idStr) || STRICT_AD_TOKEN_RE.test(clsStr);

      let hasAdLabel = false;
      if (!hasStrictToken && el.children.length > 0 && el.children.length <= 4) {
        const firstTxt = (el.firstElementChild.textContent || "").trim();
        if (AD_LABEL_RE.test(firstTxt)) {
          hasAdLabel = true;
        }
      }

      if (!hasStrictToken && !hasAdLabel) continue;

      // Safety verification: must not hold editorial content, headings, forms, or videos
      const textLen = el.textContent.trim().length;
      if (textLen > 180) continue;
      if (el.querySelector("h1, article, main, nav, form, input, video, textarea")) {
        continue;
      }
      if (el.querySelectorAll("a").length > 4) continue;

      // Ensure it actually looks like an ad container (media, iframe, or empty slot)
      const hasMediaOrSlot =
        el.tagName === "INS" ||
        el.children.length === 0 ||
        Boolean(el.querySelector("img, iframe, ins, object, embed"));
      if (hasMediaOrSlot) {
        count += removeElementCleanly(el);
      }
    }

    return count;
  }

  function purgeAds(root) {
    if (!root || root.nodeType !== 1) return 0;
    let count = 0;

    // Soft98 sidebar card containing .abdd/.abddf (preserves #tbdl software list)
    if (IS_SOFT98) {
      if (
        root.matches &&
        root.matches("#sbd > .cbdd") &&
        root.querySelector(".abdd, .abddf")
      ) {
        const prev = root.previousElementSibling;
        if (prev && prev.tagName === "HR") prev.remove();
        root.remove();
        return 1;
      }
      const sbdCards = root.querySelectorAll
        ? root.querySelectorAll("#sbd > .cbdd")
        : [];
      for (let i = 0; i < sbdCards.length; i++) {
        const card = sbdCards[i];
        if (card.querySelector(".abdd, .abddf")) {
          const prev = card.previousElementSibling;
          if (prev && prev.tagName === "HR") prev.remove();
          card.remove();
          count += 1;
        }
      }
    }

    if (COMBINED_SELECTOR) {
      if (root.matches && root.matches(COMBINED_SELECTOR)) {
        count += removeElementCleanly(root);
        return count;
      }
      if (root.querySelectorAll) {
        const matches = root.querySelectorAll(COMBINED_SELECTOR);
        for (let i = 0; i < matches.length; i++) {
          count += removeElementCleanly(matches[i]);
        }
      }
    }

    count += heuristicScan(root);
    return count;
  }

  function cleanBodyTransitionClass() {
    if (IS_SOFT98 && document.body && document.body.classList.contains("jbde")) {
      document.body.classList.remove("jbde");
    }
  }

  function startBlocking() {
    const root = document.documentElement;
    if (!root) return;

    root.classList.remove("s98-ab-off");
    queueReport(purgeAds(root));

    let pendingNodes = [];
    let rafPending = false;

    function processPending() {
      rafPending = false;
      const batch = pendingNodes;
      pendingNodes = [];
      let total = 0;
      for (let i = 0; i < batch.length; i++) {
        const node = batch[i];
        if (node.isConnected) {
          total += purgeAds(node);
        }
      }
      if (total > 0) queueReport(total);
    }

    observer = new MutationObserver(function (mutations) {
      let immediateCount = 0;
      for (let i = 0; i < mutations.length; i++) {
        const added = mutations[i].addedNodes;
        for (let j = 0; j < added.length; j++) {
          const node = added[j];
          if (node.nodeType !== 1) continue;
          if (node.tagName === "BODY") cleanBodyTransitionClass();

          // Direct selector match removed immediately; deeper subtree scanned in batch
          if (COMBINED_SELECTOR && node.matches && node.matches(COMBINED_SELECTOR)) {
            immediateCount += removeElementCleanly(node);
          } else {
            pendingNodes.push(node);
          }
        }
      }
      if (immediateCount > 0) queueReport(immediateCount);
      if (pendingNodes.length > 0 && !rafPending) {
        rafPending = true;
        Promise.resolve().then(processPending);
      }
    });

    observer.observe(root, { childList: true, subtree: true });

    if (IS_YOUTUBE) {
      setInterval(function () {
        const player = document.getElementById("movie_player");
        if (player && player.classList.contains("ad-showing")) {
          const skipBtn = document.querySelector(
            ".ytp-skip-ad-button, .ytp-ad-skip-button-modern, .ytp-ad-skip-button"
          );
          if (skipBtn) skipBtn.click();
          const video = player.querySelector("video");
          if (video && Number.isFinite(video.duration) && video.duration > 0) {
            video.muted = true;
            video.currentTime = video.duration;
          }
        }
      }, 400);
    }

    if (document.readyState === "loading") {
      document.addEventListener(
        "DOMContentLoaded",
        function () {
          cleanBodyTransitionClass();
          queueReport(purgeAds(document.documentElement));
        },
        { once: true }
      );
    } else {
      cleanBodyTransitionClass();
    }

    window.addEventListener(
      "load",
      function () {
        cleanBodyTransitionClass();
        queueReport(purgeAds(document.documentElement));
      },
      { once: true }
    );
  }

  // Bridge defused-script reports from MV3 MAIN world to background service worker
  window.addEventListener("message", function (event) {
    if (
      event.source === window &&
      event.data &&
      event.data.__shield1369Defused > 0
    ) {
      try {
        const p = ext.runtime.sendMessage({
          type: "reportDefused",
          count: event.data.__shield1369Defused,
        });
        if (p && p.catch) p.catch(function () {});
      } catch (_) {}
    }
  });

  ext.storage.local
    .get({ enabled: true, disabledHosts: [] })
    .then(function (res) {
      const disabled = Array.isArray(res.disabledHosts) ? res.disabledHosts : [];
      const hostOff = disabled.some(function (d) {
        return HOST === d || HOST.endsWith("." + d);
      });
      if (res.enabled === false || hostOff) {
        if (document.documentElement) {
          document.documentElement.classList.add("s98-ab-off");
        }
        return;
      }
      startBlocking();
    })
    .catch(function () {
      startBlocking();
    });
})();
