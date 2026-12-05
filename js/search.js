/* Site-wide search. The search button in the header opens a panel that searches every guide.
   Needs js/search-index.js (written by generate.py) to be loaded first. */
// One search panel is wired up per search box by setupSearch(cfg). cfg holds the element ids:
// the header search and the phone menu search each have their own box, panel and results.
function setupSearch(cfg) {
  var toggle = document.getElementById(cfg.toggle);
  var panel = document.getElementById(cfg.panel);
  var input = document.getElementById(cfg.input);
  var list = document.getElementById(cfg.list);
  var statusEl = document.getElementById(cfg.status);
  var box = document.getElementById(cfg.box);
  if (!toggle || !panel || !input || !list || !statusEl || !box) return;

  var root = document.body.getAttribute("data-root") || "";
  var index = window.FIXWISE_SEARCH || [];

  // A dark layer over the page while search is open, so the results stand out. It sits just below the
  // header (the header and the search panel stay bright). Clicking it closes search.
  var backdrop = document.createElement("div");
  backdrop.className = "search-backdrop";
  backdrop.hidden = true;
  document.body.appendChild(backdrop);
  backdrop.addEventListener("click", function () { close(false); });

  // Keep the results list inside the part of the screen that is actually visible. On a phone the on-screen
  // keyboard covers the bottom half, so the list shrinks to fit above it and scrolls inside itself.
  function sizeResults() {
    // The menu search has no fixed height: the whole menu scrolls instead.
    if (panel.hidden || cfg.inDrawer) return;
    var vv = window.visualViewport;
    var bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    var top = list.getBoundingClientRect().top;
    var room = bottom - top - 28;  // 28px = panel padding and a little space
    list.style.maxHeight = Math.max(110, Math.round(room)) + "px";
    // If the filters are open and everything still does not fit, the whole panel scrolls instead of running
    // off the bottom of the screen.
    panel.style.maxHeight = Math.max(160, Math.round(bottom - panel.getBoundingClientRect().top)) + "px";
    panel.style.overflowY = "auto";
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", sizeResults);
    window.visualViewport.addEventListener("scroll", sizeResults);
  }
  window.addEventListener("resize", sizeResults);

  function open() {
    box.classList.add("is-open");
    panel.hidden = false;
    backdrop.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    input.focus();
    render();
  }

  function close(returnFocus) {
    box.classList.remove("is-open");
    panel.hidden = true;
    backdrop.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (returnFocus) toggle.focus();
  }

  // Filters: two drop-down lists above the results (category and difficulty). They work with the typed
  // words, and on their own too, so a visitor can browse "Easy guides in Cooking" without typing.
  // Built here from the search index, so the page template does not change.
  var filters = { category: "", difficulty: "", time: "" };
  var updateFilterButton = function () {};  // replaced when the filters are built
  // Time choices: the value is the longest a guide may take, in minutes ("over" means more than an hour).
  var TIME_CHOICES = [["5", "Up to 5 minutes"], ["15", "Up to 15 minutes"], ["30", "Up to 30 minutes"],
                      ["60", "Up to 1 hour"], ["over", "Over 1 hour"]];
  (function buildFilters() {
    var categories = [];
    index.forEach(function (e) { if (categories.indexOf(e.category) === -1) categories.push(e.category); });
    categories.sort();
    var levels = ["Easy", "Medium", "Hard"].filter(function (d) {
      return index.some(function (e) { return e.difficulty === d; });
    });
    var wrap = document.createElement("div");
    wrap.className = "search-filters";
    wrap.id = "search-filters";
    // On phones the three lists are hidden behind a "Filters" button (the CSS shows the button only on
    // small screens), so the results keep the room above the keyboard.
    var filterBtn = document.createElement("button");
    filterBtn.type = "button";
    filterBtn.className = "search-filters-toggle";
    filterBtn.setAttribute("aria-expanded", "false");
    filterBtn.setAttribute("aria-controls", "search-filters");
    filterBtn.textContent = "Filters";
    filterBtn.addEventListener("click", function () {
      var openNow = wrap.classList.toggle("is-open");
      filterBtn.setAttribute("aria-expanded", openNow ? "true" : "false");
      requestAnimationFrame(sizeResults);
    });
    updateFilterButton = function () {
      var n = (filters.category ? 1 : 0) + (filters.difficulty ? 1 : 0) + (filters.time ? 1 : 0);
      filterBtn.textContent = n ? "Filters (" + n + " on)" : "Filters";
    };
    function makeSelect(key, label, allText, options) {
      var field = document.createElement("label");
      var name = document.createElement("span");
      var select = document.createElement("select");
      name.textContent = label;
      select.appendChild(new Option(allText, ""));
      options.forEach(function (o) {
        // An option is either a plain word, or a [value, label] pair.
        select.appendChild(typeof o === "string" ? new Option(o, o) : new Option(o[1], o[0]));
      });
      select.addEventListener("change", function () {
        filters[key] = select.value;
        updateFilterButton();
        render();
      });
      field.appendChild(name);
      field.appendChild(select);
      wrap.appendChild(field);
    }
    makeSelect("category", "Category", "All categories", categories);
    if (levels.length) makeSelect("difficulty", "Difficulty", "Any difficulty", levels);
    if (index.some(function (e) { return typeof e.minutes === "number"; })) {
      makeSelect("time", "Time", "Any time", TIME_CHOICES);
    }
    statusEl.parentNode.insertBefore(filterBtn, statusEl);
    statusEl.parentNode.insertBefore(wrap, statusEl);
  })();

  function passesTime(entry) {
    if (!filters.time) return true;
    if (typeof entry.minutes !== "number") return false;  // no time recorded: not shown under a time filter
    return filters.time === "over" ? entry.minutes > 60 : entry.minutes <= Number(filters.time);
  }

  function passesFilters(entry) {
    return (!filters.category || entry.category === filters.category) &&
           (!filters.difficulty || entry.difficulty === filters.difficulty) &&
           passesTime(entry);
  }

  // How matching works (the main search and the phone menu search both use this):
  //  1. Whole words only. "car" finds car, cars and "car seat", but not carrot, card, care or scarf.
  //     A plural matches its singular (tyre / tyres, box / boxes), and a few common pairs match each
  //     other (bike / bicycle).
  //  2. Every word typed must be found. Words found in the title count most, then the category, then
  //     the tools, then the summary and ingredients, and the best matches are listed first.
  //  3. Only if nothing matches whole words, the typed letters are treated as the start of a word, so a
  //     half-typed word still finds things ("carp" finds carpet).
  var SYNONYMS = {
    bike: ["bicycle"], bicycle: ["bike"], phone: ["mobile", "smartphone"], mobile: ["phone"],
    smartphone: ["phone"], tv: ["television"], television: ["tv"], pc: ["computer"], computer: ["pc"],
    tire: ["tyre"], tyre: ["tire"], repair: ["fix"], fix: ["repair"]
  };
  var FIELD_WEIGHTS = [["title", 10], ["category", 8], ["tools", 3], ["summary", 2], ["ingredients", 2]];

  function wordsOf(text) {
    var plain = String(text).toLowerCase();
    if (plain.normalize) plain = plain.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return plain.match(/[a-z0-9]+/g) || [];
  }

  // The same word, allowing a plural on either side: tyre / tyres, box / boxes, battery / batteries.
  function sameWord(a, b) {
    if (a === b) return true;
    var longer = a.length > b.length ? a : b;
    var shorter = a.length > b.length ? b : a;
    if (shorter.length < 3) return false;
    return longer === shorter + "s" || longer === shorter + "es" ||
           (/y$/.test(shorter) && longer === shorter.slice(0, -1) + "ies");
  }

  // The words of each guide, split by field (done once per guide, the first time it is needed).
  function fieldsOf(entry) {
    if (!entry._words) {
      entry._words = {
        title: wordsOf(entry.title), category: wordsOf(entry.category),
        tools: wordsOf((entry.tools || []).join(" ")), summary: wordsOf(entry.summary),
        ingredients: wordsOf((entry.ingredients || []).join(" "))
      };
    }
    return entry._words;
  }

  // How well one typed word matches a guide: 0 means no match. A word in the title scores highest.
  function termScore(entry, term, allowPrefix) {
    var fields = fieldsOf(entry);
    var options = [term].concat(SYNONYMS[term] || []);
    var best = 0;
    FIELD_WEIGHTS.forEach(function (fw) {
      fields[fw[0]].forEach(function (word) {
        options.forEach(function (option, n) {
          var weight = n === 0 ? fw[1] : fw[1] * 0.6;       // a synonym counts a little less
          if (sameWord(word, option)) {
            best = Math.max(best, weight);
          } else if (allowPrefix && option.length >= 2 && word.indexOf(option) === 0) {
            best = Math.max(best, weight * 0.3);             // half-typed word: lower, and only used as a fallback
          }
        });
      });
    });
    return best;
  }

  // The guides that match the typed text, best first. "pool" is the list to search (all guides by default).
  function search(query, pool) {
    var terms = wordsOf(query);
    if (!terms.length) return [];
    pool = pool || index;
    for (var pass = 0; pass < 2; pass++) {
      var results = [];
      pool.forEach(function (entry, position) {
        var total = 0;
        for (var i = 0; i < terms.length; i++) {
          var score = termScore(entry, terms[i], pass === 1);
          if (!score) return;
          total += score;
        }
        results.push({ entry: entry, score: total, position: position });
      });
      if (results.length) {
        results.sort(function (a, b) { return b.score - a.score || a.position - b.position; });
        return results.map(function (r) { return r.entry; });
      }
    }
    return [];
  }

  // Search log: records what visitors search for (the words only) in GoatCounter, a free,
  // cookie-free counter. Stays off until enabled is true and code is your GoatCounter site code.
  var LOG = {
    enabled: false,        // change to true after creating a GoatCounter site
    code: "your-site-code", // the name in https://your-site-code.goatcounter.com
    waitMs: 1500            // wait this long after typing stops, so "pl", "plu", "plug" count once
  };
  var logTimer = null;
  var lastLogged = "";

  function cleanQuery(query) {
    var q = query.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);
    // Never log anything that looks like personal data (an email address or a long number).
    if (q.length < 3 || /@/.test(q) || /\d{5,}/.test(q)) return "";
    return q;
  }

  function sendLog(query, count) {
    var q = cleanQuery(query);
    if (!q || q === lastLogged) return;
    lastLogged = q;
    var event = { path: (count ? "search/" : "search-none/") + q, title: "Search: " + q, event: true };
    if (window.goatcounter && window.goatcounter.count) {
      window.goatcounter.count(event);
      return;
    }
    // Load the counter script once, then send the first search when it is ready.
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://gc.zgo.at/count.js";
    s.setAttribute("data-goatcounter", "https://" + LOG.code + ".goatcounter.com/count");
    s.setAttribute("data-goatcounter-settings", JSON.stringify({ no_onload: true }));
    s.onload = function () { window.goatcounter.count(event); };
    document.head.appendChild(s);
  }

  // Call with the visitor's text and how many guides matched. Sends after typing pauses.
  function logSearch(query, count, now) {
    if (!LOG.enabled) return;
    clearTimeout(logTimer);
    if (now) { sendLog(query, count); return; }
    logTimer = setTimeout(function () { sendLog(query, count); }, LOG.waitMs);
  }

  // The phone menu (js/main.js) has its own search box and uses this to look guides up.
  if (!cfg.inDrawer) window.FixwiseSearch = {
    log: logSearch,
    find: function (query) {
      return search(query);
    },
    total: function () {
      return index.length;
    },
  };

  function render() {
    var terms = wordsOf(input.value);
    list.textContent = "";
    requestAnimationFrame(sizeResults);

    var filtering = !!(filters.category || filters.difficulty || filters.time);
    if (!terms.length && !filtering) {
      statusEl.textContent = "Type to search " + index.length + " guides, or pick a category, difficulty or time.";
      return;
    }

    var allowed = index.filter(passesFilters);
    var found = terms.length ? search(input.value, allowed) : allowed;

    if (terms.length) logSearch(input.value, found.length);

    if (!found.length) {
      statusEl.textContent = filtering
        ? "No guides match. Try a shorter word, or set a filter back to All."
        : "No guides match. Try a shorter or different word.";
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
      category.textContent = entry.category + (entry.difficulty ? " · " + entry.difficulty : "");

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
    if (!panel.hidden && !event.target.closest(cfg.scope)) {
      close(false);
    }
  });
}

setupSearch({ toggle: "searchToggle", panel: "site-search", input: "site-search-input",
  list: "site-search-results", status: "site-search-status", box: "site-search-box", scope: ".site-header" });
setupSearch({ toggle: "menuSearchToggle", panel: "menu-search-panel", input: "menu-search-input",
  list: "menu-search-results", status: "menu-search-status", box: "menu-search-box", scope: ".drawer", inDrawer: true });
