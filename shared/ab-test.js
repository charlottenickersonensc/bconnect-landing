(function () {
  "use strict";

  var STORAGE_KEY = "bconnect_ab_variant";
  var EXPERIMENT_ID = "bconnect-landing-v1";
  var doc = document.documentElement;
  var variant = doc.dataset.variant || "";
  var params = new URLSearchParams(window.location.search);
  var forced = (params.get("variant") || params.get("v") || "").toLowerCase();

  if (forced && /^[abcd]$/.test(forced)) {
    variant = forced;
    try { window.localStorage.setItem(STORAGE_KEY, forced); } catch (e) {}
  } else if (variant) {
    try {
      if (!window.localStorage.getItem(STORAGE_KEY)) {
        window.localStorage.setItem(STORAGE_KEY, variant);
      }
    } catch (e) {}
  }

  function endpoint() {
    var meta = document.querySelector('meta[name="bconnect:analytics-endpoint"]');
    return window.BCONNECT_ANALYTICS_ENDPOINT || (meta && meta.content) || "";
  }

  function send(name, payload) {
    var event = Object.assign({
      event: name,
      experiment_id: EXPERIMENT_ID,
      variant: variant,
      path: window.location.pathname,
      url: window.location.href,
      ts: new Date().toISOString()
    }, payload || {});

    window.dispatchEvent(new CustomEvent("bconnect:experiment", { detail: event }));

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(event);

    if (typeof window.plausible === "function") {
      window.plausible(name, { props: event });
    }

    if (window.posthog && typeof window.posthog.capture === "function") {
      window.posthog.capture(name, event);
    }

    var url = endpoint();
    if (!url) return;

    var body = JSON.stringify(event);
    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      return;
    }

    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      keepalive: true
    }).catch(function () {});
  }

  function text(el) {
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function boot() {
    send("variant_view", {
      referrer: document.referrer || "",
      assigned_variant: (function () {
        try { return window.localStorage.getItem(STORAGE_KEY) || ""; } catch (e) { return ""; }
      })()
    });

    document.querySelectorAll("[data-variant-switch]").forEach(function (link) {
      link.addEventListener("click", function () {
        var next = link.dataset.variantSwitch;
        try { window.localStorage.setItem(STORAGE_KEY, next); } catch (e) {}
        send("variant_switch", { target_variant: next });
      });
    });

    document.querySelectorAll(".btn").forEach(function (button) {
      button.addEventListener("click", function () {
        var section = button.closest("[data-screen-label]");
        send("cta_click", {
          label: text(button),
          href: button.getAttribute("href") || "",
          section: section ? section.dataset.screenLabel : ""
        });
      });
    });

    if (!("IntersectionObserver" in window)) return;
    var seen = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var label = entry.target.dataset.screenLabel;
        if (!label || seen[label]) return;
        seen[label] = true;
        send("section_view", { section: label });
        io.unobserve(entry.target);
      });
    }, { threshold: 0.45 });

    document.querySelectorAll("[data-screen-label]").forEach(function (section) {
      io.observe(section);
    });
  }

  window.BConnectExperiment = {
    id: EXPERIMENT_ID,
    variant: variant,
    track: send
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
