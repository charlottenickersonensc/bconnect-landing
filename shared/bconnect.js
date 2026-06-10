/* ============================================================
   BConnect shared engine
   - hero canvas (4 modes: map / memory / boundary / cost)
   - scroll reveals
   - how-it-works stepper
   - terminal readout strip
   ============================================================ */
(function () {
  "use strict";

  var doc = document.documentElement;

  function motionOff() {
    return (
      doc.getAttribute("data-motion") === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function cssVar(name, fallback) {
    var v = getComputedStyle(doc).getPropertyValue(name).trim();
    return v || fallback;
  }

  /* ---------------- seeded rng ---------------- */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* ---------------- graph data ---------------- */
  var LABELS = [
    "ERP-CORE", "MES-04", "SCADA", "BATCH-07", "LEDGER", "QMS",
    "EDI-GW", "HIST-DB", "OPS-RPT", "VENDOR-X", "AUTH-SVC", "PLC-NET",
    "WMS", "BILLING", "LIMS", "ARCHIVE", "HR-SYNC", "CRM-LNK"
  ];

  function buildGraph(seed) {
    var r = rng(seed);
    var nodes = [];
    var cols = 5, rows = 4, i = 0;
    for (var gy = 0; gy < rows; gy++) {
      for (var gx = 0; gx < cols; gx++) {
        if (i >= LABELS.length) break;
        if ((gx === 0 && gy === 0) || (gx === cols - 1 && gy === rows - 1)) {
          if (r() < 0.5) continue;
        }
        nodes.push({
          x: (gx + 0.5) / cols + (r() - 0.5) * 0.13,
          y: 0.12 + ((gy + 0.5) / rows) * 0.74 + (r() - 0.5) * 0.1,
          label: LABELS[i],
          big: r() < 0.28,
          phase: r() * 10,
          seen: -99
        });
        i++;
      }
    }
    var edges = [];
    nodes.forEach(function (n, ni) {
      var dists = nodes
        .map(function (m, mi) {
          var dx = m.x - n.x, dy = m.y - n.y;
          return { i: mi, d: dx * dx + dy * dy };
        })
        .filter(function (o) { return o.i !== ni; })
        .sort(function (a, b) { return a.d - b.d; });
      var k = 1 + Math.floor(r() * 2);
      for (var j = 0; j < k; j++) {
        var mi = dists[j].i;
        var key = Math.min(ni, mi) + "-" + Math.max(ni, mi);
        if (!edges.some(function (e) { return e.key === key; })) {
          edges.push({ key: key, a: ni, b: mi });
        }
      }
    });
    return { nodes: nodes, edges: edges };
  }

  /* ---------------- cost blocks ---------------- */
  function buildBlocks() {
    return [
      { x: 0.04, y: 0.07, w: 0.34, h: 0.30, label: "ERP-CORE",  heat: 0.95, v: "MAINT 41%" },
      { x: 0.40, y: 0.07, w: 0.25, h: 0.18, label: "SCADA",     heat: 0.45, v: "MAINT 12%" },
      { x: 0.67, y: 0.07, w: 0.29, h: 0.30, label: "VENDOR-X",  heat: 0.80, v: "LOCK-IN" },
      { x: 0.40, y: 0.27, w: 0.25, h: 0.10, label: "EDI-GW",    heat: 0.30, v: "STABLE" },
      { x: 0.04, y: 0.39, w: 0.20, h: 0.24, label: "BATCH-07",  heat: 0.70, v: "EXPERT-DEP" },
      { x: 0.26, y: 0.39, w: 0.39, h: 0.24, label: "LEDGER",    heat: 0.55, v: "COMPLIANCE" },
      { x: 0.67, y: 0.39, w: 0.29, h: 0.13, label: "QMS",       heat: 0.35, v: "STABLE" },
      { x: 0.67, y: 0.54, w: 0.29, h: 0.09, label: "OPS-RPT",   heat: 0.25, v: "STABLE" },
      { x: 0.04, y: 0.65, w: 0.30, h: 0.22, label: "HIST-DB",   heat: 0.60, v: "NO DOCS" },
      { x: 0.36, y: 0.65, w: 0.17, h: 0.22, label: "PLC-NET",   heat: 0.40, v: "MANUAL" },
      { x: 0.55, y: 0.65, w: 0.20, h: 0.22, label: "WMS",       heat: 0.50, v: "WORKAROUND" },
      { x: 0.77, y: 0.65, w: 0.19, h: 0.22, label: "BILLING",   heat: 0.65, v: "FRAGILE" }
    ];
  }

  /* ---------------- canvas engine ---------------- */
  function initHeroCanvas(canvas) {
    var mode = canvas.dataset.mode || "map";
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0, dpr = 1;
    var mouse = { x: -999, y: -999 };
    var graph = buildGraph(mode === "memory" ? 7 : mode === "boundary" ? 11 : 5);
    var blocks = buildBlocks();
    var accent = "#3fd8c8", heatCol = "#d9a73c", faint = "#5d737d";
    var raf = null, t0 = performance.now();
    var pulses = []; // boundary mode
    var lastSpawn = 0;

    function refreshColors() {
      accent = cssVar("--accent", accent);
      heatCol = cssVar("--heat", heatCol);
      faint = cssVar("--faint", faint);
    }
    refreshColors();
    setInterval(refreshColors, 800);

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    new ResizeObserver(function () { resize(); if (motionOff()) drawStatic(); }).observe(canvas);
    resize();

    canvas.addEventListener("mousemove", function (e) {
      var r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    });
    canvas.addEventListener("mouseleave", function () { mouse.x = mouse.y = -999; });

    function alpha(hex, a) {
      var n = parseInt(hex.slice(1), 16);
      return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
    }
    function px(n) { return { x: n.x * W, y: n.y * H }; }

    function drawNodeDot(p, r, col) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    }
    function drawUnknown(p, r, a) {
      ctx.beginPath();
      ctx.setLineDash([3, 4]);
      ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
      ctx.strokeStyle = alpha("#7d97a2", 0.35 * a);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = alpha("#7d97a2", 0.55 * a);
      ctx.font = "10px IBM Plex Mono, monospace";
      ctx.textAlign = "center";
      ctx.fillText("?", p.x, p.y + 3.5);
    }
    function label(p, text, col, dy) {
      ctx.font = "9.5px IBM Plex Mono, monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = col;
      ctx.fillText(text, p.x, p.y + (dy || -12));
    }
    function hoverNode() {
      var best = null, bd = 30 * 30;
      graph.nodes.forEach(function (n) {
        var p = px(n);
        var dx = p.x - mouse.x, dy = p.y - mouse.y;
        var d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = n; }
      });
      return best;
    }
    function drawHover(n, extra) {
      if (!n) return;
      var p = px(n);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = "10px IBM Plex Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = accent;
      ctx.fillText(n.label + (extra || ""), p.x + 16, p.y - 8);
    }
    function corner(text) {
      ctx.font = "10px IBM Plex Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = alpha("#7d97a2", 0.8);
      ctx.fillText(text, 16, 24);
    }

    /* ---- mode: map ---- */
    function drawMap(t) {
      var P = 17;
      var ph = (t % P) / P;
      var scan = Math.min(1, ph * 1.25); // hold at end
      var sx = scan * W;
      graph.edges.forEach(function (e) {
        var a = graph.nodes[e.a], b = graph.nodes[e.b];
        var pa = px(a), pb = px(b);
        if (pa.x <= sx && pb.x <= sx) {
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.strokeStyle = alpha(accent, 0.22);
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      });
      var mapped = 0;
      graph.nodes.forEach(function (n) {
        var p = px(n);
        if (p.x <= sx) {
          mapped++;
          var r = n.big ? 4.5 : 3;
          drawNodeDot(p, r, accent);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = alpha(accent, 0.25);
          ctx.lineWidth = 1;
          ctx.stroke();
          label(p, n.label, alpha("#9fb6bf", 0.85));
        } else {
          drawUnknown(p, n.big ? 4.5 : 3, 1);
        }
      });
      if (scan < 1) {
        var g = ctx.createLinearGradient(sx - 70, 0, sx, 0);
        g.addColorStop(0, alpha(accent, 0));
        g.addColorStop(1, alpha(accent, 0.10));
        ctx.fillStyle = g;
        ctx.fillRect(sx - 70, 0, 70, H);
        ctx.beginPath();
        ctx.moveTo(sx, 0); ctx.lineTo(sx, H);
        ctx.strokeStyle = alpha(accent, 0.85);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      corner("MAPPING  " + mapped + "/" + graph.nodes.length + " COMPONENTS" + (scan >= 1 ? "  ·  COMPLETE" : ""));
      drawHover(hoverNode(), "  [TRACE]");
    }

    /* ---- mode: memory ---- */
    function drawMemory(t) {
      var P = 7;            // capture pulse period
      var since = ((t % P) + P) % P;
      var ringR = since * (Math.max(W, H) * 0.22);
      var cx = W * 0.5, cy = H * 0.5;
      graph.nodes.forEach(function (n) {
        var p = px(n);
        var d = Math.hypot(p.x - cx, p.y - cy);
        if (d < ringR && since < 4) n.seen = t - (since - d / (Math.max(W, H) * 0.22));
      });
      graph.edges.forEach(function (e) {
        var a = graph.nodes[e.a], b = graph.nodes[e.b];
        var ra = ret(a, t), rb = ret(b, t);
        var m = Math.min(ra, rb);
        var pa = px(a), pb = px(b);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = alpha(accent, 0.05 + 0.2 * m);
        ctx.lineWidth = 1;
        ctx.stroke();
      });
      function ret(n, t) {
        var age = t - n.seen;
        return Math.max(0.12, 1 - age / 9);
      }
      var fading = 0;
      graph.nodes.forEach(function (n) {
        var p = px(n);
        var m = ret(n, t);
        if (m < 0.4) fading++;
        var r = n.big ? 4.5 : 3;
        drawNodeDot(p, r, alpha(accent, 0.25 + 0.75 * m));
        if (m > 0.38) {
          label(p, n.label, alpha("#9fb6bf", 0.25 + 0.7 * m));
        } else {
          drawUnknown(p, r, 1 - m);
        }
      });
      // capture ring
      if (since < 4) {
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = alpha(accent, 0.5 * (1 - since / 4));
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      drawNodeDot({ x: cx, y: cy }, 5, accent);
      label({ x: cx, y: cy }, "SYSTEM MEMORY", accent, -14);
      corner("RETENTION SWEEP  ·  " + (graph.nodes.length - fading) + "/" + graph.nodes.length + " VALIDATED");
      drawHover(hoverNode(), "  [CAPTURE]");
    }

    /* ---- mode: boundary ---- */
    function drawBoundary(t) {
      var inset = { x: W * 0.16, y: H * 0.14, w: W * 0.68, h: H * 0.6 };
      var gates = [
        { x: inset.x, y: inset.y + inset.h * 0.5 },
        { x: inset.x + inset.w, y: inset.y + inset.h * 0.35 },
        { x: inset.x + inset.w * 0.5, y: inset.y + inset.h }
      ];
      var outs = [
        { x: W * 0.05, y: H * 0.5, label: "AI QUERY" },
        { x: W * 0.95, y: H * 0.3, label: "LLM DRAFT" },
        { x: W * 0.5, y: H * 0.93, label: "AI SUGGEST" }
      ];
      // inner graph scaled into boundary
      function inPx(n) {
        return { x: inset.x + 24 + n.x * (inset.w - 48), y: inset.y + 22 + ((n.y - 0.12) / 0.74) * (inset.h - 44) };
      }
      ctx.strokeStyle = alpha(accent, 0.5);
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(inset.x, inset.y, inset.w, inset.h);
      ctx.setLineDash([]);
      ctx.font = "9.5px IBM Plex Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = alpha(accent, 0.85);
      ctx.fillText("HUMAN-REVIEWED BOUNDARY", inset.x, inset.y - 8);

      graph.edges.forEach(function (e) {
        var pa = inPx(graph.nodes[e.a]), pb = inPx(graph.nodes[e.b]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = alpha(accent, 0.16);
        ctx.stroke();
      });
      graph.nodes.forEach(function (n) {
        var p = inPx(n);
        drawNodeDot(p, n.big ? 4 : 2.8, alpha(accent, 0.9));
        if (n.big) label(p, n.label, alpha("#9fb6bf", 0.75));
      });
      outs.forEach(function (o) {
        drawUnknown(o, 4, 1);
        label(o, o.label, alpha("#7d97a2", 0.8), o.y > H * 0.85 ? 20 : -14);
      });
      gates.forEach(function (g) {
        ctx.fillStyle = "#050d16";
        ctx.fillRect(g.x - 6, g.y - 6, 12, 12);
        ctx.strokeStyle = accent;
        ctx.strokeRect(g.x - 6, g.y - 6, 12, 12);
      });
      // pulses
      if (t - lastSpawn > 2.6 && pulses.length < 4) {
        lastSpawn = t;
        var oi = Math.floor(Math.random() * outs.length);
        var target = graph.nodes[Math.floor(Math.random() * graph.nodes.length)];
        pulses.push({ from: outs[oi], gate: gates[oi], to: inPx(target), t0: t, state: 0 });
      }
      pulses = pulses.filter(function (p) {
        var age = t - p.t0;
        var pos, col = accent;
        if (age < 1.4) {                       // travel to gate
          var k = age / 1.4;
          pos = lerp(p.from, p.gate, ease(k));
        } else if (age < 2.4) {                // hold at gate (review)
          pos = p.gate;
          var hold = (age - 1.4);
          ctx.beginPath();
          ctx.arc(p.gate.x, p.gate.y, 8 + hold * 10, 0, Math.PI * 2);
          ctx.strokeStyle = alpha(heatCol, 0.7 * (1 - hold));
          ctx.stroke();
          ctx.font = "9px IBM Plex Mono, monospace";
          ctx.textAlign = "center";
          ctx.fillStyle = heatCol;
          ctx.fillText("REVIEW", p.gate.x, p.gate.y - 14);
          col = heatCol;
        } else if (age < 3.6) {                // travel inside
          pos = lerp(p.gate, p.to, ease((age - 2.4) / 1.2));
        } else if (age < 4.2) {                // arrival flash
          pos = p.to;
          ctx.beginPath();
          ctx.arc(p.to.x, p.to.y, 6 + (age - 3.6) * 14, 0, Math.PI * 2);
          ctx.strokeStyle = alpha(accent, 0.6 * (1 - (age - 3.6) / 0.6));
          ctx.stroke();
        } else return false;
        drawNodeDot(pos, 3, col);
        return true;
      });
      corner("AI ASSIST PATHS  ·  ALL CROSSINGS REVIEWED");
      function lerp(a, b, k) { return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
      function ease(k) { return k * k * (3 - 2 * k); }
    }

    /* ---- mode: cost ---- */
    function drawCost(t) {
      var hot = blocks.slice().sort(function (a, b) { return b.heat - a.heat; });
      var focusI = ((Math.floor(t / 3.2) % 3) + 3) % 3;
      var focus = hot[focusI];
      var hoverB = null;
      blocks.forEach(function (b) {
        var x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
        var pulse = 0.6 + 0.4 * Math.sin(t * (0.6 + b.heat) + b.x * 9);
        var hotness = b.heat > 0.55;
        var col = hotness ? heatCol : accent;
        if (mouse.x > x && mouse.x < x + w && mouse.y > y && mouse.y < y + h) hoverB = b;
        ctx.fillStyle = alpha(col, 0.04 + b.heat * 0.16 * pulse);
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = alpha(col, 0.25 + b.heat * 0.3);
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, w, h);
        ctx.font = "9.5px IBM Plex Mono, monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = alpha("#9fb6bf", 0.85);
        ctx.fillText(b.label, x + 10, y + 18);
        ctx.fillStyle = alpha(col, 0.8);
        ctx.fillText(b.v, x + 10, y + 32);
      });
      // reticle on focus block
      var fx = focus.x * W, fy = focus.y * H, fw = focus.w * W, fh = focus.h * H;
      var L = 12;
      ctx.strokeStyle = heatCol;
      ctx.lineWidth = 1.5;
      [[fx, fy, 1, 1], [fx + fw, fy, -1, 1], [fx, fy + fh, 1, -1], [fx + fw, fy + fh, -1, -1]].forEach(function (c) {
        ctx.beginPath();
        ctx.moveTo(c[0] + c[2] * L, c[1]);
        ctx.lineTo(c[0], c[1]);
        ctx.lineTo(c[0], c[1] + c[3] * L);
        ctx.stroke();
      });
      ctx.font = "9.5px IBM Plex Mono, monospace";
      ctx.textAlign = "left";
      ctx.fillStyle = heatCol;
      ctx.fillText("ASSESS FIRST →", fx + fw - 104, fy + fh - 10);
      if (hoverB) {
        ctx.fillStyle = accent;
        ctx.fillText(hoverB.label + " · " + hoverB.v + " · RISK " + Math.round(hoverB.heat * 100), 16, H - 16);
      }
      corner("LEGACY COST / RISK SURFACE  ·  12 SYSTEMS SCANNED");
    }

    function frame(now) {
      var t = Math.max(0, (now - t0) / 1000);
      ctx.clearRect(0, 0, W, H);
      if (mode === "map") drawMap(t);
      else if (mode === "memory") drawMemory(t);
      else if (mode === "boundary") drawBoundary(t);
      else drawCost(t);
      raf = requestAnimationFrame(frame);
    }

    function drawStatic() {
      ctx.clearRect(0, 0, W, H);
      if (mode === "map") drawMap(15);
      else if (mode === "memory") drawMemory(2);
      else if (mode === "boundary") drawBoundary(0.5);
      else drawCost(1);
    }

    function start() {
      if (raf) cancelAnimationFrame(raf);
      if (motionOff()) { drawStatic(); raf = null; }
      else { t0 = performance.now(); raf = requestAnimationFrame(frame); }
    }
    start();
    window.addEventListener("bc:motion", start);
  }

  /* ---------------- terminal strip ---------------- */
  function initTerminal(el) {
    var lines;
    try { lines = JSON.parse(el.dataset.lines); } catch (e) { return; }
    var span = el.querySelector(".txt");
    if (!span || !lines.length) return;
    if (motionOff()) { span.textContent = lines[0]; return; }
    var li = 0, ci = 0, mode = "type", timer = null;

    function tick() {
      if (motionOff()) { span.textContent = lines[0]; return; }
      var line = lines[li];
      if (mode === "type") {
        ci++;
        span.textContent = line.slice(0, ci);
        if (ci >= line.length) { mode = "hold"; timer = setTimeout(tick, 2400); return; }
        timer = setTimeout(tick, 22 + Math.random() * 30);
      } else {
        li = (li + 1) % lines.length;
        ci = 0; mode = "type";
        span.textContent = "";
        timer = setTimeout(tick, 400);
      }
    }
    tick();
    window.addEventListener("bc:motion", function () {
      clearTimeout(timer);
      if (motionOff()) span.textContent = lines[0];
      else { mode = "type"; ci = 0; tick(); }
    });
  }

  /* ---------------- stepper ---------------- */
  function initStepper(root) {
    var btns = Array.prototype.slice.call(root.querySelectorAll(".step-btn"));
    var detailP = root.querySelector(".step-detail p");
    var detailM = root.querySelector(".step-detail .step-meta");
    var auto = true, idx = 0, timer = null;

    function select(i) {
      idx = i;
      btns.forEach(function (b, bi) { b.setAttribute("aria-selected", bi === i ? "true" : "false"); });
      var b = btns[i];
      detailP.innerHTML = "<strong>" + b.querySelector(".st").textContent + ".</strong> " + b.dataset.detail;
      detailM.textContent = b.dataset.meta || "";
    }
    btns.forEach(function (b, i) {
      b.addEventListener("click", function () {
        auto = false;
        clearInterval(timer);
        select(i);
      });
    });
    select(0);
    if (!motionOff()) {
      timer = setInterval(function () {
        if (!auto) return;
        select((idx + 1) % btns.length);
      }, 4500);
    }
  }

  /* ---------------- reveals ---------------- */
  function initReveals() {
    var els = document.querySelectorAll(".rv");
    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) { el.classList.add("on"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add("on");
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12 });
    els.forEach(function (el) { io.observe(el); });
    // Fallback 1: immediately reveal anything already in the viewport at boot.
    var vh = window.innerHeight || document.documentElement.clientHeight;
    els.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) el.classList.add("on");
    });
    // Fallback 2: if IO never fires (some embedded contexts), reveal all after 1s.
    setTimeout(function () {
      var any = false;
      els.forEach(function (el) { if (el.classList.contains("on")) any = true; });
      if (!any) els.forEach(function (el) { el.classList.add("on"); });
    }, 1000);
  }

  /* ---------------- boot ---------------- */
  function boot() {
    document.querySelectorAll("canvas[data-mode]").forEach(initHeroCanvas);
    document.querySelectorAll(".term-line[data-lines]").forEach(initTerminal);
    document.querySelectorAll(".steps").forEach(initStepper);
    initReveals();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else boot();
})();
