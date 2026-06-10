/* ============================================================
   BConnect mock product previews — pane switching
   Generic: any element with [data-show="x"] inside a .mock
   reveals the sibling .mock-pane[data-pane="x"]. Elements with
   [data-pick] are visual-only selections (left rails).
   ============================================================ */
(function () {
  "use strict";

  function init(mock) {
    var triggers = Array.prototype.slice.call(mock.querySelectorAll("[data-show]"));
    var panes = Array.prototype.slice.call(mock.querySelectorAll(".mock-pane"));

    function show(t) {
      triggers.forEach(function (x) { x.classList.toggle("sel", x === t); });
      panes.forEach(function (p) {
        p.classList.toggle("on", p.getAttribute("data-pane") === t.getAttribute("data-show"));
      });
    }

    triggers.forEach(function (t) {
      t.addEventListener("click", function () { show(t); });
    });

    var def = triggers.filter(function (t) { return t.hasAttribute("data-default"); })[0] || triggers[0];
    if (def) show(def);

    mock.querySelectorAll("[data-pick]").forEach(function (el) {
      el.addEventListener("click", function () {
        el.parentElement.querySelectorAll("[data-pick]").forEach(function (s) {
          s.classList.toggle("sel", s === el);
        });
      });
    });
  }

  function boot() {
    document.querySelectorAll(".mock").forEach(init);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else boot();
})();
