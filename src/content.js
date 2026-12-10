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

  // Combine selectors from matching adapters + global known selectors + universal portal rules.
  const COMBINED_SELECTOR = Array.from(
    new Set(
      ADAPTERS.reduce(
        function (acc, a) {
          return acc.concat(a.selectors || []);
        },
        GLOBAL_KNOWN_SELECTORS.concat(AdBlockerRules.COMMON_AD_SELECTORS || [])
      )
    )
  ).join(",");

  const STRICT_AD_TOKEN_RE =
    /(?:^|[\s_-])(ads|advert(?:s|isement)?|ad[-_]?slot|ad[-_]?unit|ad[-_]?box|ad[-_]?wrapper|ad[-_]?container|ad[-_]?banner|ad[-_]?widget|widget[-_]?ads?|ads?[-_]?box|ads?[-_]?wrap(?:per)?|ads?[-_]?sec|ads?[-_]?parent|sidebar[-_]?ads?|top[-_]?large[-_]?ads?|left[-_]?slider[-_]?ads?|banner[-_]?ad|banner[-_]?slot|fixed[-_]?banner|sticky[-_]?banner|sticky[-_]?adv?|floating[-_]?ad|popup[-_]?ads?|text[-_]?adv(?:rt)?|tabligh(?:at)?|tbligh|sponsor(?:ed)?[-_]?(?:ad|box|banner)|dfp[-_]?ad|header[-_]?adv|mobile[-_]?adv|adv[-_]?(?:box|slot|banner|header|content|mobile|sticky|area|wrap)|pos[-_]article[-_](?:display|text|native))(?:[\s_-]|$|[0-9]+$)/i;

  const TEXT_AD_TOKEN_RE =
    /(?:^|[\s_-])(text[-_]?ads?|text[-_]?adv(?:rt)?|widget[-_]?reportage[-_]?ads?|single[-_]?text[-_]?ads?)(?:[\s_-]|$|[0-9]+$)/i;

  // Weak tokens never trigger removal alone; only corroborate external textless banner links.
  const WEAK_AD_HINT_RE =
    /(?:^|[\s_-])(ad|ads|adv|banner|sponsor(?:ed)?|promo|vip|tabligh|fixed|sticky|floating|sidebars|slot)(?:[\s_-]|$|[0-9]+$)/i;

  const AD_LABEL_RE =
    /^(تبلیغات(?:\s+متنی)?|تبلیغ|آگهی(?:\s*(?:های)?\s*متنی)?|رپورتاژ\s*آگهی|لینک\s*تبلیغاتی|advertisement|sponsored(?:\s+links?)?|promoted|ad)$/i;

  const SPONSORED_REL_RE = /\bsponsored\b/i;
  const AD_TRACKING_URL_RE =
    /(?:[?&](?:utm_medium=(?:banner|ads?|display|sidebar|header|footer|popup|sponsor|promo|native)|ad_?id=|banner_?id=|campaign_?id=)|\/(?:campaign|banner|ad)[-_]?click\b|\/(?:adclick|adserver|ads\/redirect)\b)/i;
  const AD_SELF_PATH_RE =
    /^\/(?:adv|ads|tabligh(?:at)?|advertise|sponsor)\/?(?:\?.*)?$/i;
  const GIF_URL_RE = /\.gif(?:$|[?#,\s])/i;
  const BANNER_MEDIA_RE =
    /(?:^|[-_/.])(?:1920x\d{2,3}|1200x\d{2,3}|970x90|970x250|728x90|720x90|648x167|600x\d{2,3}|468x6[08]|320x50|320x100|300x250|300x600|250x250|240x400|160x600|120x240|120x600|banner|tabligh(?:at)?|sponsor|promo)(?:[-_/.0-9]|$)/i;
  const SOCIAL_OR_TRUST_HOST_RE =
    /(?:^|\.)(facebook\.com|fb\.com|twitter\.com|x\.com|instagram\.com|t\.me|telegram\.me|youtube\.com|youtu\.be|aparat\.com|linkedin\.com|pinterest\.com|github\.com|enamad\.ir|samandehi\.ir|zarinpal\.com)$/i;

  const PROTECTED_TAGS = new Set([
    "HTML",
    "HEAD",
    "BODY",
    "MAIN",
    "NAV",
    "HEADER",
    "FOOTER",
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
    cleanupEmptyWrappers(parent, 3);
    return 1;
  }

  function getRegistrableDomain(hostname) {
    if (!hostname) return "";
    const parts = hostname.toLowerCase().split(".").filter(Boolean);
    if (parts.length <= 2) return parts.join(".");
    const secondLast = parts[parts.length - 2];
    if (
      secondLast.length <= 3 &&
      /^(co|com|org|net|gov|edu|ac)$/.test(secondLast) &&
      parts.length >= 3
    ) {
      return parts.slice(-3).join(".");
    }
    return parts.slice(-2).join(".");
  }

  function isExternalHost(reqHost) {
    if (!reqHost || !HOST) return false;
    const h1 = getRegistrableDomain(reqHost);
    const h2 = getRegistrableDomain(HOST);
    return Boolean(h1 && h2 && h1 !== h2);
  }

  function isInsideProtectedNavOrFooter(el) {
    return Boolean(
      el.closest &&
        el.closest(
          'footer, nav, [role="navigation"], [role="search"], .comment, #comments, .comments, .social, .social-networks'
        )
    );
  }

  function getMediaUrls(el) {
    const urls = [];
    if (!el || !el.querySelectorAll) return urls;
    const nodes = el.querySelectorAll("img, source");
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const attrs = ["src", "data-src", "data-lazy-src", "data-original", "srcset"];
      for (let j = 0; j < attrs.length; j++) {
        const val = n.getAttribute(attrs[j]);
        if (val && !val.startsWith("data:image/svg")) {
          urls.push(val);
        }
      }
    }
    return urls;
  }

  function isTinyIconLink(anchor) {
    const img = anchor.querySelector("img");
    if (!img) return false;
    const wAttr = parseInt(img.getAttribute("width") || "0", 10);
    const hAttr = parseInt(img.getAttribute("height") || "0", 10);
    if (wAttr > 0 && wAttr <= 36 && hAttr > 0 && hAttr <= 36) return true;
    return false;
  }

  function hasBannerSizedImageAttr(anchor) {
    const img = anchor.querySelector("img");
    if (!img) return false;
    const w = parseInt(img.getAttribute("width") || "0", 10);
    const h = parseInt(img.getAttribute("height") || "0", 10);
    if ((w >= 460 && h >= 50 && h <= 220) || (w >= 200 && h >= 200 && w === h)) {
      return true;
    }
    return false;
  }

  function hasWeakAncestorAdHint(node) {
    let cur = node.parentElement;
    let depth = 0;
    while (cur && depth < 2 && !isProtectedElement(cur)) {
      const clsId =
        (cur.id || "") +
        " " +
        (typeof cur.className === "string" ? cur.className : "");
      if (WEAK_AD_HINT_RE.test(clsId)) return true;
      cur = cur.parentElement;
      depth += 1;
    }
    return false;
  }

  function findCompactAdWrapper(node) {
    let target = node;
    let cur = node.parentElement;
    let steps = 0;
    while (cur && steps < 3 && !isProtectedElement(cur)) {
      const tag = cur.tagName;
      if (tag === "PICTURE" || tag === "A" || tag === "FIGURE") {
        target = cur;
        cur = cur.parentElement;
        steps += 1;
        continue;
      }
      if (
        (tag === "DIV" || tag === "ASIDE" || tag === "SECTION" || tag === "LI") &&
        cur.children.length <= 2 &&
        cur.textContent.trim().length <= 80 &&
        !cur.querySelector("article, h1, h2, h3, form, input, video, nav, textarea")
      ) {
        const clsId =
          (cur.id || "") +
          " " +
          (typeof cur.className === "string" ? cur.className : "");
        if (cur.children.length === 1 || STRICT_AD_TOKEN_RE.test(clsId)) {
          target = cur;
          cur = cur.parentElement;
          steps += 1;
          continue;
        }
      }
      break;
    }
    return target;
  }

  function isExternalBannerLink(anchor, url, reqHost) {
    if (isInsideProtectedNavOrFooter(anchor)) return false;
    if (SOCIAL_OR_TRUST_HOST_RE.test(reqHost)) return false;

    const rel = anchor.getAttribute("rel") || "";
    const hasSponsoredRel = SPONSORED_REL_RE.test(rel);
    const mediaUrls = getMediaUrls(anchor);
    if (mediaUrls.length === 0) return false;

    const txtLen = anchor.textContent.trim().length;
    if (txtLen > 35) return false;
    if (isTinyIconLink(anchor)) return false;

    if (hasSponsoredRel) return true;
    if (AD_TRACKING_URL_RE.test(url)) return true;

    for (let i = 0; i < mediaUrls.length; i++) {
      if (GIF_URL_RE.test(mediaUrls[i]) || BANNER_MEDIA_RE.test(mediaUrls[i])) {
        return true;
      }
    }

    if (hasBannerSizedImageAttr(anchor)) return true;
    if (hasWeakAncestorAdHint(anchor)) return true;

    return false;
  }

  function hasExplicitAdLabel(el) {
    if (!el.children || el.children.length === 0 || el.children.length > 5) {
      return false;
    }
    const first = el.firstElementChild;
    if (first && AD_LABEL_RE.test((first.textContent || "").trim())) {
      return true;
    }
    if (first && first.children && first.children.length === 1) {
      const nested = (first.firstElementChild.textContent || "").trim();
      if (AD_LABEL_RE.test(nested)) return true;
    }
    return false;
  }

  /**
   * Intelligent multi-signal heuristic detector for sites without explicit rules.
   * Conservative by design: never removes editorial articles, navbars, forms, or players.
   */
  function heuristicScan(root) {
    if (!root || root.nodeType !== 1 || !root.querySelectorAll) return 0;
    let count = 0;

    // Signal A: Ad-network URLs, rel="sponsored", campaign/UTM external banners, and self-promo /adv/ banners
    const media = root.querySelectorAll("a[href], img[src], img[data-src], iframe[src]");
    for (let i = 0; i < media.length; i++) {
      const node = media[i];
      if (!node.isConnected) continue;
      const url =
        node.getAttribute("href") ||
        node.getAttribute("src") ||
        node.getAttribute("data-src") ||
        "";
      if (!url || url.startsWith("#") || url.startsWith("javascript:")) continue;

      let parsedUrl = null;
      try {
        parsedUrl = new URL(url, location.href);
      } catch (_) {}
      const reqHost = parsedUrl ? parsedUrl.hostname.toLowerCase() : "";
      const isExt = isExternalHost(reqHost);

      let matched =
        (reqHost && reqHost !== HOST && AdBlockerRules.isAdHost(reqHost)) ||
        AdBlockerRules.isAdUrl(url);

      if (!matched && node.tagName === "A") {
        if (isExt) {
          matched = isExternalBannerLink(node, url, reqHost);
        } else if (
          parsedUrl &&
          AD_SELF_PATH_RE.test(parsedUrl.pathname) &&
          !isInsideProtectedNavOrFooter(node) &&
          node.textContent.trim().length === 0 &&
          getMediaUrls(node).length > 0
        ) {
          matched = true;
        }
      }

      if (matched) {
        count += removeElementCleanly(findCompactAdWrapper(node));
      }
    }

    // Signal B & C: Strict ad-token class/id/data-attr OR explicit Persian/English ad label
    const candidates = root.querySelectorAll("div, section, aside, ins");
    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (!el.isConnected || isProtectedElement(el)) continue;

      const idStr = el.id || "";
      const clsStr = typeof el.className === "string" ? el.className : "";
      const hasDataAdAttr =
        el.hasAttribute("data-ad-slot") ||
        el.hasAttribute("data-ad-unit") ||
        el.hasAttribute("data-ad-client") ||
        el.hasAttribute("data-adv");
      const hasStrictToken =
        hasDataAdAttr ||
        STRICT_AD_TOKEN_RE.test(idStr) ||
        STRICT_AD_TOKEN_RE.test(clsStr);
      const hasAdLabel = !hasStrictToken && hasExplicitAdLabel(el);

      if (!hasStrictToken && !hasAdLabel) continue;
      if (el.querySelector("h1, article, main, nav, form, input, video, textarea")) {
        continue;
      }

      const textLen = el.textContent.trim().length;
      const links = el.querySelectorAll("a[href]");
      const isMediaOrEmptySlot =
        el.tagName === "INS" ||
        el.children.length === 0 ||
        Boolean(el.querySelector("img, picture, iframe, ins, object, embed, canvas"));

      if (isMediaOrEmptySlot && textLen <= 220 && links.length <= 6) {
        count += removeElementCleanly(el);
        continue;
      }

      // Text-ad cards ("تبلیغات متنی" / .text-ads) containing external links without editorial media
      const isTextAdHint =
        hasAdLabel || TEXT_AD_TOKEN_RE.test(idStr) || TEXT_AD_TOKEN_RE.test(clsStr);
      if (isTextAdHint && textLen <= 600 && links.length >= 1 && links.length <= 12) {
        let extLinks = 0;
        for (let k = 0; k < links.length; k++) {
          try {
            const lh = new URL(links[k].getAttribute("href"), location.href).hostname;
            if (isExternalHost(lh)) extLinks += 1;
          } catch (_) {}
        }
        if (extLinks > 0 || hasAdLabel) {
          count += removeElementCleanly(el);
        }
      }
    }

    // Signal D: Fixed/sticky floating external banner overlays (after stylesheets settle)
    if (
      document.readyState !== "loading" &&
      typeof window.getComputedStyle === "function"
    ) {
      const floatCandidates = root.querySelectorAll("div, aside, section");
      for (let i = 0; i < floatCandidates.length; i++) {
        const el = floatCandidates[i];
        if (!el.isConnected || isProtectedElement(el)) continue;
        if (isInsideProtectedNavOrFooter(el) || el.closest("header")) continue;
        if (el.textContent.trim().length > 40) continue;
        if (el.querySelector("nav, form, input, video, audio, h1, h2")) continue;

        const mediaUrls = getMediaUrls(el);
        const frame = el.querySelector("iframe[src]");
        if (mediaUrls.length === 0 && !frame) continue;

        const anchor = el.querySelector("a[href]");
        let hasExternalTarget = false;
        if (anchor) {
          try {
            const ah = new URL(anchor.getAttribute("href"), location.href).hostname;
            hasExternalTarget =
              isExternalHost(ah) && !SOCIAL_OR_TRUST_HOST_RE.test(ah);
          } catch (_) {}
        }
        if (!hasExternalTarget && !frame) continue;

        const cs = window.getComputedStyle(el);
        if (cs.position !== "fixed" && cs.position !== "sticky") continue;
        const rect = el.getBoundingClientRect();
        const isGif = mediaUrls.some(function (u) {
          return GIF_URL_RE.test(u);
        });
        if (
          rect.width > 60 &&
          ((rect.height > 20 && rect.height <= 340) || isGif)
        ) {
          count += removeElementCleanly(el);
        }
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

  function stripJbdeFromElement(el) {
    if (!el || el.nodeType !== 1 || !el.getAttribute) return;
    const cls = el.getAttribute("class");
    if (cls && cls.indexOf("jbde") !== -1) {
      const cleaned = cls.replace(/jbde/g, "").replace(/\s{2,}/g, " ").trim();
      if (cleaned) {
        el.setAttribute("class", cleaned);
      } else {
        el.removeAttribute("class");
      }
    }
  }

  function cleanBodyTransitionClass(scope) {
    if (!IS_SOFT98) return;
    const target = scope && scope.querySelectorAll ? scope : document;
    if (scope && scope.nodeType === 1) stripJbdeFromElement(scope);
    if (target.querySelectorAll) {
      const nodes = target.querySelectorAll('[class*="jbde"]');
      for (let i = 0; i < nodes.length; i++) {
        stripJbdeFromElement(nodes[i]);
      }
    }
  }

  function startBlocking() {
    const root = document.documentElement;
    if (!root) return;

    root.classList.remove("s98-ab-off");
    cleanBodyTransitionClass(root);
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
          if (IS_SOFT98) cleanBodyTransitionClass(node);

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

    function runDeferredSweep() {
      cleanBodyTransitionClass(document.documentElement);
      queueReport(purgeAds(document.documentElement));
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", runDeferredSweep, { once: true });
    } else {
      cleanBodyTransitionClass(document.documentElement);
    }

    if (document.readyState === "complete") {
      setTimeout(runDeferredSweep, 800);
    } else {
      window.addEventListener(
        "load",
        function () {
          runDeferredSweep();
          setTimeout(runDeferredSweep, 1200);
        },
        { once: true }
      );
    }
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
