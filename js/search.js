/* Site-wide search. The search button in the header opens a panel that searches every guide.
   Needs js/search-index.js (written by generate.py) to be loaded first. */
(function () {
  var toggle = document.getElementById("searchToggle");
  var panel = document.getElementById("site-search");
  var input = document.getElementById("site-search-input");
  var list = document.getElementById("site-search-results");
  var statusEl = document.getElementById("site-search-status");
  var box = document.getElementById("site-search-box");
  if (!toggle || !panel || !input || !list || !statusEl || !box) return;

  var root = document.body.getAttribute("data-root") || "";
  var index = window.FIXWISE_SEARCH || [];

  function open() {
    box.classList.add("is-open");
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    input.focus();
    render();
  }

  function close(returnFocus) {
    box.classList.remove("is-open");
    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (returnFocus) toggle.focus();
  }

  // Every word typed must appear somewhere in the guide's text.
  function matches(entry, terms) {
    var text = (entry.title + " " + entry.summary + " " + entry.category + " " + entry.tools.join(" ")).toLowerCase();
    return terms.every(function (term) {
      return text.indexOf(term) !== -1;
    });
  }

  function render() {
    var terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    list.textContent = "";

    if (!terms.length) {
      statusEl.textContent = "Type to search " + index.length + " guides.";
      return;
    }

    var found = index.filter(function (entry) {
      return matches(entry, terms);
    });

    if (!found.length) {
      statusEl.textContent = "No guides match. Try a shorter or different word.";
      return;
    }

    statusEl.textContent = found.length + (found.length === 1 ? " guide found" : " guides found");

    found.forEach(function (entry) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      var title = document.createElement("strong");
      var category = document.createElement("small");

      a.href = root + entry.href;
      title.textContent = entry.title;
      category.textContent = entry.category;

      a.appendChild(title);
      a.appendChild(document.createElement("br"));
      a.appendChild(category);
      li.appendChild(a);
      list.appendChild(li);
    });
  }

  toggle.addEventListener("click", function () {
    if (panel.hidden) {
      open();
    } else {
      close(true);
    }
  });

  input.addEventListener("input", render);

  input.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      close(true);
    } else if (event.key === "Enter") {
      var first = list.querySelector("a");
      if (first) window.location.href = first.href;
    } else if (event.key === "ArrowDown") {
      var link = list.querySelector("a");
      if (link) {
        event.preventDefault();
        link.focus();
      }
    }
  });

  // Click anywhere outside the header closes the panel.
  document.addEventListener("click", function (event) {
    if (!panel.hidden && !event.target.closest(".site-header")) {
      close(false);
    }
  });
})();
