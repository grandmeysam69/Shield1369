(function (root) {
  "use strict";

  const AD_HOSTS = [
    // Iranian ad networks & trackers
    "yektanet.com",
    "yektanet.ir",
    "mediaad.org",
    "kaprila.com",
    "sabavision.com",
    "tavoos.net",
    "adexofiles.ir",
    "adexo.ir",
    "adways.ir",
    "adtodate.ir",
    "najva.com",
    "pushe.co",
    "tapsell.ir",
    "clickyab.com",
    "adnegah.net",
    "anetwork.ir",
    "magnetad.com",
    "adivery.com",
    "parto.media",
    "cayot.ir",
    "dezh.ir",
    // Global ad networks, SSPs, header-bidding & anti-adblock vendors
    "googlesyndication.com",
    "doubleclick.net",
    "googletagservices.com",
    "googleadservices.com",
    "adservice.google.com",
    "googletagmanager.com",
    "google-analytics.com",
    "amazon-adsystem.com",
    "criteo.com",
    "criteo.net",
    "taboola.com",
    "outbrain.com",
    "mgid.com",
    "revcontent.com",
    "pubmatic.com",
    "rubiconproject.com",
    "openx.net",
    "adnxs.com",
    "casalemedia.com",
    "teads.tv",
    "mediavine.com",
    "adthrive.com",
    "raptive.com",
    "ezoic.net",
    "ezojs.com",
    "freestar.com",
    "nitropay.com",
    "playwire.com",
    "venatusmedia.com",
    "connatix.com",
    "primis.tech",
    "media.net",
    "sovrn.com",
    "lijit.com",
    "33across.com",
    "bidswitch.net",
    "sharethrough.com",
    "triplelift.com",
    "yieldmo.com",
    "smartadserver.com",
    "adroll.com",
    "quantserve.com",
    "scorecardresearch.com",
    "permutive.com",
    "getadmiral.com",
    "admiral.io",
    "fundingchoicesmessages.google.com",
    "blockadblock.com",
    "imasdk.googleapis.com",
    "adsafeprotected.com",
    "doubleverify.com",
    "moatads.com",
    "conde.digital",
  ];

  const AD_URL_PATTERNS = [
    /^https?:\/\/img\.soft98\.ir\/1\//i,
    /^https?:\/\/biz\.varzesh3\.ir\//i,
    /^https?:\/\/biz-cdn\.varzesh3\.ir\/banners\//i,
    /^https?:\/\/dsp\.aparat\.com\//i,
    /^https?:\/\/api2\.zoom(?:it|g)\.ir\/ads\//i,
    /^https?:\/\/static\.tgju\.org\/advertisement\//i,
    /^https?:\/\/([^/]+\.)?soft98\.ir\/adv\.html/i,
    /^https?:\/\/([^/]+\.)?downloadly\.ir\/ads\//i,
    /^https?:\/\/([^/]+\.)?sarzamindownload\.com\/images\/banners\//i,
    /^https?:\/\/([^/]+\.)?par30games\.net\/wp-content\/uploads\/.*banner/i,
    /^https?:\/\/([^/]+\.)?vigiato\.net\/wp-content\/uploads\/.*\/Banner-/i,
    /^https?:\/\/([^/]+\.)?30book\.com\/Media\/WSSEBanner\//i,
    /^https?:\/\/([^/]+\.)?youtube\.com\/(api\/stats\/ads|pagead\/|ptracking|get_midroll_info)/i,
  ];

  const VAST_URL_PATTERNS = [
    /^https?:\/\/([^/]+\.)?cayot\.ir\/v\//i,
    /^https?:\/\/video\.tavoos\.net\/services\/vast\//i,
    /^https?:\/\/plus\.sabavision\.com\/video\//i,
    /^https?:\/\/dsp\.aparat\.com\/v\d+\/dsp\/bid/i,
  ];

  const SITE_ADAPTERS = [
    {
      id: "soft98",
      name: "Soft98.ir",
      hostRe: /(^|\.)soft98\.ir$/i,
      selectors: [
        "#abddh",
        "#abdds",
        "#abddw",
        "#sbds",
        ".abdd",
        ".abdds",
        ".abddf",
        '[id^="kaprila"]',
        ".dbdlli-buysellads",
        ".item-sell",
        'a[href*="kaprila.com"]',
        'a[data-href*="kaprila.com"]',
        'img[src*="img.soft98.ir/1/"]',
      ],
    },
    {
      id: "youtube",
      name: "YouTube",
      hostRe: /(^|\.)youtube\.com$/i,
      selectors: [
        "ytd-ad-slot-renderer",
        "ytd-in-feed-ad-layout-renderer",
        "ytd-banner-promo-renderer",
        "ytd-promoted-sparkles-web-renderer",
        "ytd-display-ad-renderer",
        "ytd-companion-slot-renderer",
        "ytd-statement-banner-renderer",
        "#masthead-ad",
        "#player-ads",
        ".ytp-ad-module",
        ".ytp-ad-overlay-container",
        "ytd-enforcement-message-view-model",
      ],
    },
    {
      id: "twitch",
      name: "Twitch",
      hostRe: /(^|\.)twitch\.tv$/i,
      selectors: [
        ".stream-display-ad",
        '[data-a-target="video-ad-label"]',
        '[data-test-selector="ad-banner-default-text"]',
        ".top-nav-ad",
      ],
    },
    {
      id: "fandom",
      name: "Fandom / Metacritic",
      hostRe: /(^|\.)(fandom\.com|metacritic\.com|ign\.com|gamespot\.com)$/i,
      selectors: [
        ".fandom-ad-label",
        ".top-ads-container",
        ".bottom-ads-container",
        "#WikiaAdInContentPlaceHolder",
        ".ad-slot-placeholder",
        '[class*="fandom-ad"]',
        ".ad-unit",
        ".ad-slot-container",
      ],
    },
    {
      id: "varzesh3",
      name: "Varzesh3.ir",
      hostRe: /(^|\.)varzesh3\.(ir|com)$/i,
      selectors: [
        "[data-ad]",
        'a[href*="biz.varzesh3.ir"]',
        'img[src*="biz-cdn.varzesh3.ir/banners/"]',
      ],
    },
    {
      id: "zoomit_zoomg",
      name: "Zoomit / Zoomg",
      hostRe: /(^|\.)(zoomit|zoomg)\.ir$/i,
      selectors: [
        "[data-ad-early]",
        '[class*="max-w-(--ad-max)"]',
      ],
    },
    {
      id: "digiato_vigiato",
      name: "Digiato / Vigiato",
      hostRe: /(^|\.)(digiato\.com|vigiato\.net)$/i,
      selectors: [
        ".digiBannerArea",
        '[id^="digiad-"]',
        ".ad_728_90",
        ".ad_720_90",
        ".ad_290_290",
        ".homeMainBanner",
        'img[src*="Banner-"]',
      ],
    },
    {
      id: "aparat",
      name: "Aparat",
      hostRe: /(^|\.)aparat\.(com|ir)$/i,
      selectors: [
        '[class*="banner-ad"]',
        '[class*="vast-ad"]',
        '[id^="sabavision_"]',
        'a[href*="sabavision.com"]',
        'a[href*="dsp.aparat.com"]',
      ],
    },
  ];

  // Universal Iranian & international ad-network/portal selectors applied across all TLDs
  // without claiming a site-specific adapter in the popup UI.
  const COMMON_AD_SELECTORS = [
    '[id^="pos-article-"]',
    ".yn-bnr",
    '[id^="yn-"]',
    '[class*="yektanet"]',
    '[id^="mediaad"]',
    '[class*="mediaad"]',
    '[class*="adx-container"]',
    '[class*="adx-banner"]',
    '[class*="adx-header"]',
    '[id^="kaprila"]',
    '[class*="kaprila"]',
    '[id^="sabavision"]',
    '[class*="sabavision"]',
    '[id^="tavoos"]',
    '[class*="tavoos"]',
    ".tavoos-bnr",
    '[id^="adexo"]',
    '[id^="najva"]',
    ".bam-floating-ad",
    '[class*="better-ads-loc-"]',
    "[data-ad-slot]",
    "[data-ad-unit]",
    "[data-ad-client]",
    ".namank-ad",
    "#namank-ad-analytics",
    "#namnak-weighted-ads",
    ".setare-ad",
    "#setare-ad-analytics",
    ".bseddads-ad",
    ".box-ads-120sma-sidebar",
    ".farsroid-ads",
    ".gtm-farsroid-ads",
    ".ads-dashed-banner",
    ".single-text-ads",
    ".widget-reportage-ads",
    ".site-middle-banners",
    ".ads-120",
    ".ads-block",
    ".text-ads-top",
    ".top-ads-wrap",
    ".top-left-ads",
    ".top-posts-ads",
    ".top-large-ads",
    ".left-slider-ads",
    ".popup-ads",
    ".text-ads",
    ".block-ads",
    ".block-ads2",
    ".block-ads4",
    ".header_adv",
    ".first_header_adv",
    ".second_header_adv",
    ".sticky_adv",
    ".fixed_adv_mob",
    ".twin_adv",
    ".all_adv",
    ".desktop_adv",
    ".mobile_adv",
    ".mobile-adv",
    ".mobile-adv2",
    ".text_adv",
    ".text_adv_parent",
    ".adv_content",
    ".ads-parent",
    ".ads-sec",
    ".show-adv-desktop",
    ".show-adv-mobile",
    "#adv_header",
    "#adv_mobile_sticky",
    "#sticky-banner",
    ".banner-slot",
    ".fixedbanner",
    ".sidebar-box.ads",
    ".textadvrt",
    'img[src*="static.tgju.org/advertisement/"]',
    'img[src*="adexofiles.ir"]',
  ];

  function hostMatches(hostname, domain) {
    return hostname === domain || hostname.endsWith("." + domain);
  }

  function isAdHost(hostname) {
    if (!hostname) return false;
    const h = hostname.toLowerCase();
    for (let i = 0; i < AD_HOSTS.length; i++) {
      if (hostMatches(h, AD_HOSTS[i])) return true;
    }
    return false;
  }

  function isAdUrl(url) {
    for (let i = 0; i < AD_URL_PATTERNS.length; i++) {
      if (AD_URL_PATTERNS[i].test(url)) return true;
    }
    return false;
  }

  function isVastUrl(url) {
    for (let i = 0; i < VAST_URL_PATTERNS.length; i++) {
      if (VAST_URL_PATTERNS[i].test(url)) return true;
    }
    return false;
  }

  function getAdaptersForHost(hostname) {
    if (!hostname) return [];
    const h = hostname.toLowerCase();
    return SITE_ADAPTERS.filter(function (a) {
      return a.hostRe.test(h);
    });
  }

  const api = {
    AD_HOSTS: AD_HOSTS,
    AD_URL_PATTERNS: AD_URL_PATTERNS,
    VAST_URL_PATTERNS: VAST_URL_PATTERNS,
    SITE_ADAPTERS: SITE_ADAPTERS,
    COMMON_AD_SELECTORS: COMMON_AD_SELECTORS,
    isAdHost: isAdHost,
    isAdUrl: isAdUrl,
    isVastUrl: isVastUrl,
    getAdaptersForHost: getAdaptersForHost,
  };

  root.AdBlockerRules = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
