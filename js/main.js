/* Page behaviour: header show/hide on scroll, and guide search on the home page. */
(function () {
  var THRESHOLD = 80; // px scrolled before the category row starts to hide

  // 0. Start every page at the top, unless the link points to a #section.
  //    "manual" stops the browser restoring an old scroll position on load.
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  if (!window.location.hash) {
    window.scrollTo(0, 0);
  }

  // 1. Header: hide the category row when scrolling down, show it when scrolling up.
  //    The brand row stays fixed at the top. Only a class changes; CSS does the sliding.
  var header = document.querySelector(".site-header");
  if (header) {
    var lastY = window.scrollY;
    var ticking = false;

    function updateHeader() {
      var y = window.scrollY;
      if (y > lastY && y > THRESHOLD) {
        header.classList.add("nav-hidden");
      } else if (y < lastY) {
        header.classList.remove("nav-hidden");
      }
      lastY = Math.max(y, 0);
      ticking = false;
    }

    window.addEventListener(
      "scroll",
      function () {
        if (!ticking) {
          window.requestAnimationFrame(updateHeader);
          ticking = true;
        }
      },
      { passive: true }
    );

    // Keyboard users must be able to reach the category links:
    // if focus enters the header, show the row again.
    header.addEventListener("focusin", function () {
      header.classList.remove("nav-hidden");
    });
  }

  // 1b. Category row: on small screens it scrolls sideways and a new page would start it back at
  //     the left. Remember where it was when a category is pressed, restore that on the next page,
  //     and make sure the current category is in view.
  var navRow = document.querySelector(".nav-row");
  if (navRow) {
    try {
      var savedScroll = sessionStorage.getItem("fixwiseNavScroll");
      if (savedScroll !== null) navRow.scrollLeft = parseInt(savedScroll, 10) || 0;
    } catch (e) {}

    var activeChip = navRow.querySelector('[aria-current="page"]');
    if (activeChip) {
      var chipLeft = activeChip.offsetLeft;
      var chipRight = chipLeft + activeChip.offsetWidth;
      if (chipLeft < navRow.scrollLeft) {
        navRow.scrollLeft = chipLeft - 16;
      } else if (chipRight > navRow.scrollLeft + navRow.clientWidth) {
        navRow.scrollLeft = chipRight - navRow.clientWidth + 16;
      }
    }

    navRow.addEventListener("click", function () {
      try {
        sessionStorage.setItem("fixwiseNavScroll", String(navRow.scrollLeft));
      } catch (e) {}
    });
  }

  // 2. Search: filter guide cards as the visitor types.
  var input = document.getElementById("search");
  if (input) {
    var cards = document.querySelectorAll("[data-search]");
    var noResults = document.getElementById("no-results");

    input.addEventListener("input", function () {
      var terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      var shown = 0;

      cards.forEach(function (card) {
        var text = card.getAttribute("data-search");
        var match = terms.every(function (term) {
          return text.indexOf(term) !== -1;
        });
        card.hidden = !match;
        if (match) shown++;
      });

      if (noResults) noResults.hidden = shown !== 0;
    });
  }
})();

// 3. Ads: Google AdSense slots. Stays off until enabled is set to true.
(function () {
  var ADS = {
    enabled: false, // change to true once AdSense has approved the site
    client: "ca-pub-XXXXXXXXXXXXXXXX", // your AdSense publisher ID
    slots: {
      top: "1111111111",    // ad unit ID for the slot under the intro
      bottom: "2222222222", // ad unit ID for the slot at the end of the page
      side: "3333333333"    // ad unit ID for the desktop sidebar (1440px and wider)
    }
  };

  if (!ADS.enabled) return;

  var main = document.getElementById("main");
  if (!main) return;

  // Load the AdSense library once.
  var script = document.createElement("script");
  script.async = true;
  script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + ADS.client;
  document.head.appendChild(script);

  // Build one ad container. Ad containers get a fixed minimum height so the page does not jump.
  function makeSlot(slotId, isSide) {
    var wrap = document.createElement("div");
    wrap.className = isSide ? "ad-side" : "ad-slot";
    wrap.setAttribute("aria-label", "Advertisement");
    if (!isSide) {
      wrap.style.cssText = "margin:1.5rem auto;max-width:728px;min-height:100px;text-align:center;";
    }

    var ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.setAttribute("data-ad-client", ADS.client);
    ins.setAttribute("data-ad-slot", slotId);
    ins.setAttribute("data-ad-format", "auto");
    ins.setAttribute("data-full-width-responsive", "true");

    wrap.appendChild(ins);
    return wrap;
  }

  // Top slot: straight after the intro on the home page, or at the top of other pages.
  var topSlot = makeSlot(ADS.slots.top);
  var intro = main.querySelector(".intro");
  if (intro) {
    intro.insertAdjacentElement("afterend", topSlot);
  } else {
    main.insertBefore(topSlot, main.firstChild);
  }

  // Bottom slot: end of the main content.
  main.appendChild(makeSlot(ADS.slots.bottom));

  // Desktop sidebar: only created at 1440px and wider, where there is room beside the content.
  if (window.matchMedia("(min-width: 1440px)").matches) {
    document.body.appendChild(makeSlot(ADS.slots.side, true));
  }

  // Ask AdSense to fill each container.
  document.querySelectorAll(".adsbygoogle").forEach(function () {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  });
})();
