/* Theme handling.
   Runs in <head> so the right theme is set before the page paints (no flash).
   Order of preference: saved choice in localStorage, then the visitor's system setting. */
(function () {
  var KEY = "fixwise-theme";
  var root = document.documentElement;

  function systemTheme() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }

  var saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch (e) {
    /* Storage blocked: fall back to the system setting. */
  }
  root.setAttribute("data-theme", saved || systemTheme());
  // Lets the CSS switch to the phone menu only when JavaScript is available to open it.
  root.classList.add("js");

  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;

    function refreshLabel() {
      var current = root.getAttribute("data-theme");
      // The button shows the mode it will switch to (the CSS picks the sun or moon icon from
      // the data-theme attribute); here only the accessible name changes.
      btn.setAttribute(
        "aria-label",
        current === "light" ? "Switch to dark mode" : "Switch to light mode"
      );
    }

    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      root.setAttribute("data-theme", next);
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {
        /* Not saved, but the switch still works for this visit. */
      }
      refreshLabel();
    });

    refreshLabel();
  });
})();
