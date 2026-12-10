(function (root) {
  "use strict";

  const BASE62_CHARS =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

  function encodeBase(num, base) {
    if (num === 0) return "0";
    let res = "";
    while (num > 0) {
      res = BASE62_CHARS[num % base] + res;
      num = Math.floor(num / base);
    }
    return res;
  }

  /**
   * Unpacks a Dean Edwards packed script without calling eval().
   * Returns null if the input does not match the packer format.
   */
  function unpackDeanEdwards(source) {
    const startMatch = /return\s+\w+\}\('/.exec(source);
    const endMatch = /\.split\((['"])\|\1\),0,\{\}\)\)\s*;?\s*$/.exec(source);
    if (!startMatch || !endMatch) {
      return null;
    }

    const startIdx = startMatch.index + startMatch[0].length;
    const endIdx = endMatch.index;
    const dictQuote = endMatch[1];

    const dictStart = source.lastIndexOf("," + dictQuote, endIdx - 1);
    if (dictStart === -1) return null;

    const metaStart = source.lastIndexOf("',", dictStart - 1);
    if (metaStart === -1 || metaStart < startIdx) return null;

    const meta = source.slice(metaStart + 2, dictStart).split(",");
    if (meta.length !== 2) return null;

    let base = parseInt(meta[0], 10);
    const count = parseInt(meta[1], 10);
    if (!Number.isFinite(base) || !Number.isFinite(count)) return null;
    // Soft98's custom packer passes 0 as the base argument and hardcodes 62 in the decoder.
    if (base === 0) base = 62;

    const rawPayload = source.slice(startIdx, metaStart);
    const words = source.slice(dictStart + 2, endIdx - 1).split("|");

    let payload = "";
    for (let i = 0; i < rawPayload.length; i++) {
      if (
        rawPayload[i] === "\\" &&
        i + 1 < rawPayload.length &&
        (rawPayload[i + 1] === "'" || rawPayload[i + 1] === "\\")
      ) {
        payload += rawPayload[i + 1];
        i++;
      } else {
        payload += rawPayload[i];
      }
    }

    const table = Object.create(null);
    const limit = Math.min(count, words.length);
    for (let idx = 0; idx < limit; idx++) {
      if (words[idx]) {
        table[encodeBase(idx, base)] = words[idx];
      }
    }

    return payload.replace(/\b\w+\b/g, function (tok) {
      return Object.prototype.hasOwnProperty.call(table, tok)
        ? table[tok]
        : tok;
    });
  }

  /**
   * Injects optional `prefixCode` + `return;` immediately after the opening brace of
   * the last matching function declaration preceding `anchor` within `maxLookback` chars.
   */
  function neutralizeFunctionBefore(code, anchor, fnPattern, maxLookback, prefixCode) {
    const idx = code.indexOf(anchor);
    if (idx === -1) return { code: code, matched: false };

    const start = Math.max(0, idx - maxLookback);
    const windowStr = code.slice(start, idx);
    const re = new RegExp(fnPattern.source, "g");
    let lastMatch = null;
    let m;
    while ((m = re.exec(windowStr)) !== null) {
      lastMatch = m;
    }
    if (!lastMatch) return { code: code, matched: false };

    const insertPos = start + lastMatch.index + lastMatch[0].length;
    const inject = (prefixCode || "") + "return;";
    return {
      code: code.slice(0, insertPos) + inject + code.slice(insertPos),
      matched: true,
    };
  }

  /**
   * Unpacks (if packed) and neutralizes Soft98's anti-adblock functions
   * structurally while keeping download link decoding (L.lkg / L.znk) and
   * all normal UI features intact.
   */
  function patchSoft98Script(rawJs) {
    const unpacked = unpackDeanEdwards(rawJs);
    let code = unpacked || rawJs;
    const stats = {
      wasPacked: Boolean(unpacked),
      ji: false,
      Ri: false,
      Ci: false,
      Ti: false,
      Di: false,
      xcr: false,
      wiTimeout: false,
    };

    // Quick check: if this script has none of Soft98's anti-adblock markers, pass through.
    const looksLikeSoft98App =
      code.indexOf("//style[contains(., 'important')]") !== -1 ||
      code.indexOf("#cbdt, #cbdb, #fbd") !== -1 ||
      code.indexOf("error_abdd") !== -1;

    if (!looksLikeSoft98App) {
      return { code: rawJs, patched: false, stats: stats };
    }

    // 1. Main integrity verifier (ji) — deletes !important styles, checks DOM/naturalWidth, calls Ri().
    let res = neutralizeFunctionBefore(
      code,
      "//style[contains(., 'important')]",
      /function\s+\w+\s*\([^)]*\)\s*\{/,
      120
    );
    code = res.code;
    stats.ji = res.matched;

    // 2. Lockdown handler (Ri) — wipes #cbdt/#cbdb/#fbd, breaks download links via L.xcr(), hijacks title/reload.
    const riRegex =
      /(function\s+\w+\s*\(\)\s*\{)(function\s+\w+\s*\(\)\s*\{document\.title\|\|)/;
    if (riRegex.test(code)) {
      code = code.replace(riRegex, "$1return;$2");
      stats.Ri = true;
    } else {
      res = neutralizeFunctionBefore(
        code,
        '("#cbdt, #cbdb, #fbd").forEach',
        /function\s+\w+\s*\(\)\s*\{/,
        250
      );
      code = res.code;
      stats.Ri = res.matched;
    }

    // 3. Startup DOM guard & MutationObserver installer (Ci).
    // Keep Soft98's jbde class stripping (jbdedbdllf -> dbdllf, jbdedbdlls -> dbdlls)
    // so the fallback adblock warning collapses and the download box is revealed.
    res = neutralizeFunctionBefore(
      code,
      '"nullable"',
      /function\s+\w+\s*\([^)]*\)\s*\{/,
      260,
      'setTimeout(function(){document.querySelectorAll(\'[class*="jbde"]\').forEach(function(e){var c=e.getAttribute("class");if(c)e.setAttribute("class",c.replace(/jbde/g,""));});},10);'
    );
    code = res.code;
    stats.Ci = res.matched;

    // 4. 100ms polling style/attribute enforcer (Ti).
    res = neutralizeFunctionBefore(
      code,
      '["clip-path","display"]',
      /function\s+\w+\s*\(\w+,\w+\)\s*\{/,
      450
    );
    code = res.code;
    stats.Ti = res.matched;

    // 5. Per-element style/attribute/adguard checker (Di).
    res = neutralizeFunctionBefore(
      code,
      "/adguard/",
      /function\s+\w+\s*\(\w+,\w+\)\s*\{/,
      700
    );
    code = res.code;
    stats.Di = res.matched;

    // 6. Download-link disabler (L.xcr).
    const xcrRegex = /(\.\s*xcr\s*=\s*function\s*\([^)]*\)\s*\{)/;
    if (xcrRegex.test(code)) {
      code = code.replace(xcrRegex, "$1return;");
      stats.xcr = true;
    }

    // 7. 500ms .abddf visibility probe that flips xi=true and sets anti-adblock tooltips.
    const wiRegex =
      /(setTimeout\s*\(\s*function\s*\(\)\s*\{)(for\s*\(\s*var\s+\w+\s+in\s+\w+\s*\)\s*\w+\s*\([^)]*\)\.forEach)/;
    if (wiRegex.test(code)) {
      code = code.replace(wiRegex, "$1return;$2");
      stats.wiTimeout = true;
    }

    const patched =
      stats.ji || stats.Ri || stats.Ci || stats.Ti || stats.Di || stats.xcr;
    if (patched) {
      code += "\n;window.__soft98Patched=true;";
    }

    return { code: code, patched: patched, stats: stats };
  }

  const EMPTY_VAST_XML = '<VAST version="3.0"></VAST>';

  /**
   * Strips pre-roll/mid-roll/pause ad metadata from Aparat's video show API JSON
   * so the player starts immediately without stalling on blocked ad servers.
   */
  function patchAparatVideoJson(rawJson) {
    try {
      const data = JSON.parse(rawJson);
      let modified = false;

      function stripNode(obj) {
        if (!obj || typeof obj !== "object") return;
        if (Array.isArray(obj)) {
          for (let i = 0; i < obj.length; i++) stripNode(obj[i]);
          return;
        }
        const adKeys = [
          "advert_arr",
          "linkVast",
          "pauseAd",
          "syncReplaceAd",
          "link_pixel_sabavision",
          "banners_collection",
        ];
        for (let i = 0; i < adKeys.length; i++) {
          const k = adKeys[i];
          if (Object.prototype.hasOwnProperty.call(obj, k) && obj[k]) {
            obj[k] = Array.isArray(obj[k]) ? [] : null;
            modified = true;
          }
        }
        const vals = Object.values(obj);
        for (let i = 0; i < vals.length; i++) {
          if (vals[i] && typeof vals[i] === "object") stripNode(vals[i]);
        }
      }

      stripNode(data);
      return {
        code: modified ? JSON.stringify(data) : rawJson,
        patched: modified,
      };
    } catch (_) {
      return { code: rawJson, patched: false };
    }
  }

  /**
   * Strips adPlacements / playerAds / adSlots from YouTube player API JSON
   * responses to prevent pre-roll, mid-roll, and enforcement triggers.
   */
  function patchYouTubePlayerJson(rawJson) {
    try {
      const data = JSON.parse(rawJson);
      if (!data || typeof data !== "object") {
        return { code: rawJson, patched: false };
      }
      let modified = false;
      const ytKeys = [
        "adPlacements",
        "playerAds",
        "adSlots",
        "adBreakHeartbeatParams",
      ];
      for (let i = 0; i < ytKeys.length; i++) {
        const k = ytKeys[i];
        if (Object.prototype.hasOwnProperty.call(data, k) && data[k]) {
          delete data[k];
          modified = true;
        }
      }
      return {
        code: modified ? JSON.stringify(data) : rawJson,
        patched: modified,
      };
    } catch (_) {
      return { code: rawJson, patched: false };
    }
  }

  const api = {
    EMPTY_VAST_XML: EMPTY_VAST_XML,
    unpackDeanEdwards: unpackDeanEdwards,
    patchSoft98Script: patchSoft98Script,
    patchAparatVideoJson: patchAparatVideoJson,
    patchYouTubePlayerJson: patchYouTubePlayerJson,
  };

  root.Soft98Patcher = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
