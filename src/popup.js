(function () {
  "use strict";

  const ext = typeof browser !== "undefined" ? browser : chrome;

  const I18N = {
    en: {
      dir: "ltr",
      nextLangLabel: "FA",
      internalPage: "Browser Internal Page",
      globalOff: "Protection is off globally",
      sitePaused: "Paused on this site (click shield to resume)",
      siteActive: "Protection is active",
      ready: "Ready",
      disabled: "Disabled",
      adapterPrefix: "Site Adapter: ",
      heuristicMode: "Smart Heuristic Engine",
      lblRemoved: "Elements Removed",
      lblBlocked: "Requests Blocked",
      lblDefused: "Traps Defused",
      mtxNet: "Network & Video Filter (VAST / API)",
      mtxDom: "Physical DOM & Heuristic Removal",
      mtxDefuse: "Anti-Adblock Defuser",
      ledOn: "Active",
      ledOff: "Paused",
      reload: "Reload Page",
      lblGithub: "GitHub & Other Projects",
      lblBack: "Back",
    },
    fa: {
      dir: "rtl",
      nextLangLabel: "EN",
      internalPage: "صفحه داخلی مرورگر",
      globalOff: "محافظت در تمام سایت‌ها خاموش است",
      sitePaused: "مکث روی این سایت (برای فعال‌سازی کلیک کنید)",
      siteActive: "سپر محافظت فعال است",
      ready: "آماده به کار",
      disabled: "غیرفعال",
      adapterPrefix: "آداپتور اختصاصی: ",
      heuristicMode: "هسته هوشمند عمومی",
      lblRemoved: "المان حذف‌شده",
      lblBlocked: "درخواست مسدود",
      lblDefused: "ضدتبلیغ خنثی",
      mtxNet: "فیلتر شبکه و ویدیو (VAST / API)",
      mtxDom: "حذف فیزیکی DOM و اکتشافی",
      mtxDefuse: "خنثی‌ساز ضدتبلیغ (Defuser)",
      ledOn: "فعال",
      ledOff: "متوقف",
      reload: "بارگذاری مجدد صفحه",
      lblGithub: "گیت‌هاب و سایر پروژه‌ها",
      lblBack: "بازگشت",
    },
  };

  const shellEl = document.getElementById("shell");
  const toggleEl = document.getElementById("toggle-enabled");
  const aboutBtn = document.getElementById("about-btn");
  const backBtn = document.getElementById("back-btn");
  const dashboardView = document.getElementById("dashboard-view");
  const aboutView = document.getElementById("about-view");
  const langBtn = document.getElementById("lang-btn");
  const themeBtn = document.getElementById("theme-btn");
  const heroBtn = document.getElementById("hero-toggle-btn");
  const hostEl = document.getElementById("current-host");
  const statusTextEl = document.getElementById("status-text");
  const removedEl = document.getElementById("stat-removed");
  const blockedEl = document.getElementById("stat-blocked");
  const defusedEl = document.getElementById("stat-defused");
  const modeEl = document.getElementById("stat-mode");
  const reloadBtn = document.getElementById("reload-btn");
  const githubLink = document.getElementById("link-github");
  const leds = [
    document.getElementById("led-net"),
    document.getElementById("led-dom"),
    document.getElementById("led-defuse"),
  ];

  let currentTab = null;
  let currentHost = "";
  let currentTheme = "light";
  let currentLang = "en";
  let showingAbout = false;
  let lastState = null;

  try {
    if (ext.runtime && typeof ext.runtime.getManifest === "function") {
      const m = ext.runtime.getManifest();
      if (m && m.version) {
        const verLabel = "v" + String(m.version).replace(/\.0$/, "");
        document.querySelectorAll(".version-pill, .about-ver").forEach(function (el) {
          el.textContent = verLabel;
        });
      }
    }
  } catch (_) {}

  function extractHost(url) {
    if (!url || !/^https?:\/\//i.test(url)) return "";
    try {
      return new URL(url).hostname.toLowerCase();
    } catch (_) {
      return "";
    }
  }

  function isHostInList(host, list) {
    if (!host || !Array.isArray(list)) return false;
    return list.some(function (d) {
      return host === d || host.endsWith("." + d);
    });
  }

  function applyTheme(theme) {
    currentTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", currentTheme);
  }

  function setAboutVisible(show) {
    showingAbout = Boolean(show);
    dashboardView.classList.toggle("hidden", showingAbout);
    aboutView.classList.toggle("hidden", !showingAbout);
    aboutBtn.classList.toggle("active", showingAbout);
  }

  function applyLanguage(lang) {
    currentLang = lang === "fa" ? "fa" : "en";
    const t = I18N[currentLang];
    document.documentElement.setAttribute("lang", currentLang);
    document.documentElement.setAttribute("dir", t.dir);
    langBtn.textContent = t.nextLangLabel;
    document.getElementById("lbl-removed").textContent = t.lblRemoved;
    document.getElementById("lbl-blocked").textContent = t.lblBlocked;
    document.getElementById("lbl-defused").textContent = t.lblDefused;
    document.getElementById("mtx-net").textContent = t.mtxNet;
    document.getElementById("mtx-dom").textContent = t.mtxDom;
    document.getElementById("mtx-defuse").textContent = t.mtxDefuse;
    document.getElementById("lbl-reload").textContent = t.reload;
    document.getElementById("lbl-github").textContent = t.lblGithub;
    document.getElementById("lbl-back").textContent = t.lblBack;
    if (lastState) render(lastState);
  }

  function render(state) {
    lastState = state;
    const t = I18N[currentLang];
    const enabled = state.enabled !== false;
    const hostPaused = isHostInList(currentHost, state.disabledHosts);

    toggleEl.checked = enabled;
    hostEl.textContent = currentHost || t.internalPage;
    heroBtn.disabled = !enabled || !currentHost;

    shellEl.classList.remove("global-off", "site-paused");
    const activeOnSite = enabled && !hostPaused;

    if (!enabled) {
      shellEl.classList.add("global-off");
      statusTextEl.textContent = t.globalOff;
    } else if (hostPaused) {
      shellEl.classList.add("site-paused");
      statusTextEl.textContent = t.sitePaused;
    } else if (currentHost) {
      statusTextEl.textContent = t.siteActive;
    } else {
      statusTextEl.textContent = t.ready;
    }

    leds.forEach(function (led) {
      if (!led) return;
      led.textContent = activeOnSite ? t.ledOn : t.ledOff;
      led.className = activeOnSite ? "led on" : "led off";
    });

    const s = state.stats || {
      blockedRequests: 0,
      removedElements: 0,
      defusedScripts: 0,
      adapterName: "",
    };

    removedEl.textContent = String(s.removedElements || 0);
    blockedEl.textContent = String(s.blockedRequests || 0);
    defusedEl.textContent = String(s.defusedScripts || 0);

    if (!activeOnSite) {
      modeEl.textContent = t.disabled;
    } else if (s.adapterName) {
      modeEl.textContent = t.adapterPrefix + s.adapterName;
    } else if (currentHost) {
      modeEl.textContent = t.heuristicMode;
    } else {
      modeEl.textContent = t.ready;
    }
  }

  function openExternalUrl(url) {
    try {
      if (ext.tabs && ext.tabs.create) {
        const res = ext.tabs.create({ url: url });
        if (res && res.then) {
          res.then(function () { window.close(); }).catch(function () {});
          return;
        }
        window.close();
        return;
      }
    } catch (_) {}
    window.open(url, "_blank", "noopener,noreferrer");
  }

  if (githubLink) {
    githubLink.addEventListener("click", function (e) {
      e.preventDefault();
      openExternalUrl(githubLink.href);
    });
  }

  aboutBtn.addEventListener("click", function () {
    setAboutVisible(!showingAbout);
  });

  backBtn.addEventListener("click", function () {
    setAboutVisible(false);
  });

  ext.storage.local
    .get({ theme: "light", lang: "en" })
    .then(function (res) {
      applyTheme(res.theme);
      applyLanguage(res.lang);
    })
    .catch(function () {
      applyTheme("light");
      applyLanguage("en");
    });

  langBtn.addEventListener("click", function () {
    const next = currentLang === "en" ? "fa" : "en";
    applyLanguage(next);
    ext.storage.local.set({ lang: next }).catch(function () {});
  });

  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      const next = currentTheme === "light" ? "dark" : "light";
      applyTheme(next);
      ext.storage.local.set({ theme: next }).catch(function () {});
    });
  }

  ext.tabs
    .query({ active: true, currentWindow: true })
    .then(async function (tabs) {
      currentTab = tabs && tabs[0] ? tabs[0] : null;
      currentHost = extractHost(currentTab ? currentTab.url : "");
      const state = await ext.runtime.sendMessage({
        type: "getStatus",
        tabId: currentTab ? currentTab.id : -1,
      });
      if (
        state &&
        state.stats &&
        !state.stats.blockedRequests &&
        currentTab &&
        typeof window.__getMv3BlockedCount === "function"
      ) {
        try {
          state.stats.blockedRequests = await window.__getMv3BlockedCount(
            currentTab.id
          );
        } catch (_) {}
      }
      return state;
    })
    .then(function (state) {
      if (state) render(state);
    })
    .catch(function () {});

  toggleEl.addEventListener("change", function () {
    const nextEnabled = toggleEl.checked;
    ext.runtime
      .sendMessage({ type: "setEnabled", enabled: nextEnabled })
      .then(function () {
        if (currentTab && currentHost) {
          return ext.tabs.reload(currentTab.id, { bypassCache: true });
        }
      })
      .then(function () {
        window.close();
      })
      .catch(function () {});
  });

  heroBtn.addEventListener("click", function () {
    if (!currentHost) return;
    ext.runtime
      .sendMessage({ type: "toggleHost", host: currentHost })
      .then(function () {
        if (currentTab) {
          return ext.tabs.reload(currentTab.id, { bypassCache: true });
        }
      })
      .then(function () {
        window.close();
      })
      .catch(function () {});
  });

  reloadBtn.addEventListener("click", function () {
    if (currentTab) {
      ext.tabs
        .reload(currentTab.id, { bypassCache: true })
        .then(function () {
          window.close();
        })
        .catch(function () {});
    }
  });
})();
