/* Page behaviour: header show/hide on scroll, and guide search on the home page. */
(function () {
  var THRESHOLD = 80; // px scrolled before the header starts to hide

  // 0. Start every page at the top, unless the link points to a #section.
  //    "manual" stops the browser restoring an old scroll position on load.
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  if (!window.location.hash) {
    window.scrollTo(0, 0);
  }

  // 1. Header: hide the whole header (brand row and category row) when scrolling down,
  //    show it again when scrolling up. Only a class changes; CSS does the sliding.
  //    It stays visible while the search panel is open or a header control has keyboard focus.
  //    Only keyboard focus counts (:focus-visible): after a tap or click on the hamburger or the
  //    search button focus stays on that button, and that must not stop the header hiding.
  var header = document.querySelector(".site-header");
  if (header) {
    var lastY = window.scrollY;
    var upDistance = 0; // px scrolled up since the last downward scroll
    var SHOW_AFTER = 60; // px of upward scrolling before the header comes back
    var ticking = false;
    var searchPanel = document.getElementById("site-search");

    function updateHeader() {
      var y = window.scrollY;
      var keyboardFocus;
      try {
        keyboardFocus = !!header.querySelector(":focus-visible");
      } catch (e) {
        keyboardFocus = header.contains(document.activeElement); // very old browsers
      }
      var moreOpen = document.getElementById("nav-more-panel");
      var groupOpen = header.querySelector(".nav-group-panel.is-open");
      var keepOpen = (searchPanel && !searchPanel.hidden) || keyboardFocus || (moreOpen && !moreOpen.hidden) || groupOpen;
      if (y > lastY) {
        upDistance = 0; // scrolling down: start counting again
        if (y > THRESHOLD && !keepOpen) header.classList.add("nav-hidden");
      } else if (y < lastY) {
        // Scrolling up: show the header only after a deliberate scroll up (SHOW_AFTER px in one
        // direction) or when near the top. Tiny upward jumps (a late-loading image, a trackpad
        // bounce) no longer make it pop back in.
        upDistance += lastY - y;
        if (upDistance >= SHOW_AFTER || y <= THRESHOLD) header.classList.remove("nav-hidden");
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

    // Keyboard users must be able to reach the header links:
    // if focus enters the header, show it again.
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

  // 1b2. Tablet and up: show as many category chips as fit on one line and move the rest into a
  //      "More" dropdown at the end of the row. Runs again whenever the window size changes.
  var tabRow = document.querySelector(".nav-row");
  var moreWrap = document.getElementById("nav-more");
  var moreBtn = document.getElementById("navMoreBtn");
  var morePanel = document.getElementById("nav-more-panel");
  //      Not used while the row has category groups (.nav-group): the groups keep the row short, and
  //      this code would otherwise move the Home chip to the end of the row.
  if (tabRow && moreWrap && moreBtn && morePanel && !tabRow.querySelector(".nav-group")) {
    var wide = window.matchMedia("(min-width: 768px)");
    var allChips = Array.prototype.slice.call(tabRow.querySelectorAll(":scope > .nav-chip"));

    function setMore(open) {
      morePanel.hidden = !open;
      moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }

    function layoutNav() {
      // Start from "everything in the row", then move chips from the end while they do not fit.
      setMore(false);
      allChips.forEach(function (chip) {
        tabRow.insertBefore(chip, moreWrap);
      });
      moreWrap.hidden = true;
      moreBtn.classList.remove("is-current");
      if (!wide.matches) return; // phones use the slide-in menu instead

      var style = window.getComputedStyle(tabRow);
      var gap = parseFloat(style.columnGap) || 8;
      var available = tabRow.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      var widths = allChips.map(function (chip) { return chip.offsetWidth; });
      var total = widths.reduce(function (sum, w) { return sum + w; }, 0) + gap * (allChips.length - 1);
      if (total <= available) return; // everything fits: no dropdown needed

      moreWrap.hidden = false;
      var room = available - moreWrap.offsetWidth - gap;
      for (var i = allChips.length - 1; i >= 0 && total > room; i--) {
        total -= widths[i] + gap;
        morePanel.insertBefore(allChips[i], morePanel.firstChild);
      }
      moreBtn.classList.toggle("is-current", !!morePanel.querySelector('[aria-current="page"]'));
    }

    moreBtn.addEventListener("click", function () {
      setMore(morePanel.hidden);
    });
    document.addEventListener("click", function (event) {
      if (!morePanel.hidden && !event.target.closest("#nav-more")) setMore(false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !morePanel.hidden) {
        setMore(false);
        moreBtn.focus();
      }
    });

    layoutNav();
    window.addEventListener("resize", layoutNav);
    window.addEventListener("load", layoutNav);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutNav);
  }

  // 1b3. Tablet and up: each category group in the row is a button that opens a panel of its
  //      categories (the CSS shows the panel when it has the class is-open). Only one panel is open
  //      at a time. A click elsewhere, Escape, or tabbing out of the group closes it.
  var groupButtons = Array.prototype.slice.call(document.querySelectorAll(".nav-group-btn"));
  if (groupButtons.length) {
    function setGroup(button, open) {
      var panel = document.getElementById(button.getAttribute("aria-controls"));
      if (!panel) return;
      panel.classList.toggle("is-open", open);
      button.setAttribute("aria-expanded", open ? "true" : "false");
    }

    function closeGroups(except) {
      groupButtons.forEach(function (button) {
        if (button !== except) setGroup(button, false);
      });
    }

    groupButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var willOpen = button.getAttribute("aria-expanded") !== "true";
        closeGroups(button);
        setGroup(button, willOpen);
      });
    });
    document.addEventListener("click", function (event) {
      if (!event.target.closest(".nav-group")) closeGroups(null);
    });
    document.addEventListener("focusin", function (event) {
      if (!event.target.closest(".nav-group")) closeGroups(null);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      var openButton = groupButtons.filter(function (button) {
        return button.getAttribute("aria-expanded") === "true";
      })[0];
      if (openButton) {
        setGroup(openButton, false);
        openButton.focus();
      }
    });
  }

  // 1b4. Phone drawer: the category groups are <details> elements. Opening one closes the others,
  //      so only one group is expanded at a time, and each one slides open or shut. A <details>
  //      element cannot animate by itself, so the click is taken over: the element keeps its
  //      "open" attribute while its height is animated, and the attribute is removed at the end of
  //      a close. With reduced motion (or no Web Animations support) it just opens and closes.
  var drawerGroups = Array.prototype.slice.call(document.querySelectorAll(".drawer-group"));
  var motionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  function slideGroup(group, open) {
    var summary = group.querySelector(".drawer-group-summary");
    if (!summary || !group.animate || (motionQuery && motionQuery.matches)) {
      group.open = open;
      return;
    }
    var startHeight = group.offsetHeight;
    if (group._slide) {
      group._slide.onfinish = null;
      group._slide.oncancel = null;
      group._slide.cancel();
    }
    group.style.overflow = "hidden";
    group.classList.toggle("is-closing", !open);
    if (open) group.open = true;
    var endHeight = open ? group.offsetHeight : summary.offsetHeight;
    var slide = group.animate(
      { height: [startHeight + "px", endHeight + "px"] },
      { duration: 250, easing: "ease" }
    );
    group._slide = slide;
    function done() {
      group._slide = null;
      group.style.overflow = "";
      group.classList.remove("is-closing");
      if (!open) group.open = false;
    }
    slide.onfinish = done;
    slide.oncancel = function () {
      group._slide = null;
      group.style.overflow = "";
    };
  }

  drawerGroups.forEach(function (group) {
    var summary = group.querySelector(".drawer-group-summary");
    if (!summary) return;
    summary.addEventListener("click", function (event) {
      event.preventDefault();
      var willOpen = !group.open || group.classList.contains("is-closing");
      if (willOpen) {
        drawerGroups.forEach(function (other) {
          if (other !== group && other.open) slideGroup(other, false);
        });
      }
      slideGroup(group, willOpen);
    });
  });

  // 1c. Phone menu: the hamburger opens a panel that slides in from the left (the CSS does the
  //     sliding; this only toggles a class on <html>). Tablet and up use the category row instead.
  var menuBtn = document.getElementById("menuToggle");
  var drawer = document.getElementById("site-drawer");
  var drawerClose = document.getElementById("drawerClose");
  var drawerOverlay = document.getElementById("drawer-overlay");
  if (menuBtn && drawer && drawerClose && drawerOverlay) {
    var page = document.documentElement;

    var closingTimer = null;

    function setDrawer(open) {
      var wasOpen = page.classList.contains("drawer-open");
      // While the menu slides away (0.4s) the X turns back into bars; the CSS reads this class.
      clearTimeout(closingTimer);
      page.classList.remove("drawer-closing");
      if (!open && wasOpen) {
        page.classList.add("drawer-closing");
        closingTimer = setTimeout(function () { page.classList.remove("drawer-closing"); }, 450);
      }
      page.classList.toggle("drawer-open", open);
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      if (open) {
        drawerClose.focus();
      }
    }

    menuBtn.addEventListener("click", function () {
      setDrawer(true);
    });
    drawerClose.addEventListener("click", function () {
      setDrawer(false);
      menuBtn.focus();
    });
    drawerOverlay.addEventListener("click", function () {
      setDrawer(false);
      menuBtn.focus();
    });

    document.addEventListener("keydown", function (event) {
      if (!page.classList.contains("drawer-open")) return;
      if (event.key === "Escape") {
        setDrawer(false);
        menuBtn.focus();
      } else if (event.key === "Tab") {
        // Keep keyboard focus inside the open menu.
        var items = drawer.querySelectorAll("a[href], button, input");
        var first = items[0];
        var last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    // If the window grows to tablet size with the menu open, close it. (Same test as the "phone"
    // media query in styles.css: narrow, or sideways and short.)
    var phoneQuery = window.matchMedia("(max-width: 767.98px), (max-width: 1000px) and (max-height: 500px)");
    window.addEventListener("resize", function () {
      if (!phoneQuery.matches && page.classList.contains("drawer-open")) setDrawer(false);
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
      if (window.FixwiseSearch) window.FixwiseSearch.log(input.value, shown);
    });
  }
})();

// 2b. Enlarge a guide picture. Tapping (or clicking, or pressing Enter on) a diagram or photo in a guide opens it in a
//     full-screen viewer, fitted to the screen. Pinch (or Ctrl + scroll) zooms in further; drag to move while zoomed.
//     Press Escape or use the Close button to go back. Closing resets the zoom to fitted.
(function () {
  var pictures = document.querySelectorAll(".step-figure img, .hero-figure img");
  if (!pictures.length) return;

  var viewer = document.createElement("div");
  viewer.className = "image-viewer";
  viewer.hidden = true;
  viewer.setAttribute("role", "dialog");
  viewer.setAttribute("aria-modal", "true");
  viewer.setAttribute("aria-label", "Enlarged picture");

  var closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "image-viewer-close";
  closeBtn.textContent = "Close";

  var scroller = document.createElement("div");
  scroller.className = "image-viewer-scroll";
  var big = document.createElement("img");
  big.className = "image-viewer-img";
  scroller.appendChild(big);

  var hint = document.createElement("p");
  hint.className = "image-viewer-hint";
  hint.textContent = "Pinch or Ctrl + scroll to zoom";

  viewer.appendChild(closeBtn);
  viewer.appendChild(hint);
  viewer.appendChild(scroller);
  document.body.appendChild(viewer);

  var opener = null;

  // Zoom state. The picture starts fitted to the screen. Pinch with two fingers, or Ctrl + scroll (a trackpad pinch on
  // most computers), zooms in up to MAX_SCALE. One finger or the mouse drags the picture while it is zoomed.
  var MAX_SCALE = 4;
  var scale = 1, panX = 0, panY = 0;
  var pointers = {};
  var startX = 0, startY = 0, lastX = 0, lastY = 0;
  var pinchStartDist = 0, pinchStartScale = 1;
  var gestureMoved = false; // true once a drag or pinch has happened, so letting go is not a tap that closes the viewer

  function applyZoom() {
    big.style.transform = "translate(" + panX + "px, " + panY + "px) scale(" + scale + ")";
  }

  function clampPan() {
    var maxX = (big.offsetWidth * (scale - 1)) / 2;
    var maxY = (big.offsetHeight * (scale - 1)) / 2;
    panX = Math.max(-maxX, Math.min(maxX, panX));
    panY = Math.max(-maxY, Math.min(maxY, panY));
  }

  function resetZoom() {
    scale = 1;
    panX = 0;
    panY = 0;
    pointers = {};
    applyZoom();
  }

  // Shape of the picture as it appears in the guide (SVG diagrams have no fixed size, so the shape is taken from the page).
  var shapeW = 1, shapeH = 1;

  // Size the picture to fill the space inside the viewer, up or down, keeping its shape.
  function fit() {
    var s = Math.min(scroller.clientWidth / shapeW, scroller.clientHeight / shapeH);
    big.style.width = Math.floor(shapeW * s) + "px";
    big.style.height = Math.floor(shapeH * s) + "px";
    clampPan();
    applyZoom();
  }
  window.addEventListener("resize", function () { if (!viewer.hidden) fit(); });

  function open(img) {
    opener = img;
    var rect = img.getBoundingClientRect();
    if (rect.width && rect.height) {
      shapeW = rect.width;
      shapeH = rect.height;
    }
    resetZoom();
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    viewer.hidden = false;
    document.documentElement.classList.add("viewer-open");
    fit();
    closeBtn.focus();
  }

  function close() {
    if (viewer.hidden) return;
    viewer.hidden = true;
    document.documentElement.classList.remove("viewer-open");
    big.removeAttribute("src");
    resetZoom(); // the next open starts fitted to the screen
    if (opener) opener.focus();
  }

  function distance() {
    var pts = Object.keys(pointers).map(function (id) { return pointers[id]; });
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  scroller.addEventListener("pointerdown", function (event) {
    pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    if (Object.keys(pointers).length === 2) {
      pinchStartDist = distance();
      pinchStartScale = scale;
      gestureMoved = true;
    } else {
      startX = lastX = event.clientX;
      startY = lastY = event.clientY;
      gestureMoved = false;
    }
  });

  scroller.addEventListener("pointermove", function (event) {
    if (!pointers[event.pointerId]) return;
    pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
    if (Object.keys(pointers).length === 2) {
      scale = Math.max(1, Math.min(MAX_SCALE, pinchStartScale * distance() / pinchStartDist));
    } else {
      if (Math.abs(event.clientX - startX) + Math.abs(event.clientY - startY) > 8) gestureMoved = true;
      if (scale > 1) {
        panX += event.clientX - lastX;
        panY += event.clientY - lastY;
      }
    }
    lastX = event.clientX;
    lastY = event.clientY;
    clampPan();
    applyZoom();
  });

  function endPointer(event) {
    delete pointers[event.pointerId];
    var ids = Object.keys(pointers);
    if (ids.length === 1) { // one finger left after a pinch: carry on dragging from where it is
      lastX = pointers[ids[0]].x;
      lastY = pointers[ids[0]].y;
    }
  }
  scroller.addEventListener("pointerup", endPointer);
  scroller.addEventListener("pointercancel", endPointer);

  // Ctrl + scroll zooms; plain scrolling is left alone.
  scroller.addEventListener("wheel", function (event) {
    if (!event.ctrlKey) return;
    event.preventDefault();
    scale = Math.max(1, Math.min(MAX_SCALE, scale * Math.exp(-event.deltaY * 0.01)));
    clampPan();
    applyZoom();
  }, { passive: false });

  Array.prototype.forEach.call(pictures, function (img) {
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.setAttribute("aria-label", (img.alt ? img.alt + " " : "") + "(press to enlarge)");
    img.addEventListener("click", function () { open(img); });
    img.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open(img);
      }
    });
  });

  closeBtn.addEventListener("click", close);
  // A tap on the dark area around the picture also closes it (a tap on the picture itself does not, so scrolling is safe).
  viewer.addEventListener("click", function (event) {
    if (gestureMoved) return; // a drag or pinch is not a tap
    if (event.target === viewer || event.target === scroller) close();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") close();
    // Keep keyboard focus on the Close button while the viewer is open.
    if (event.key === "Tab" && !viewer.hidden) {
      event.preventDefault();
      closeBtn.focus();
    }
  });
})();

// 3. Ads: Google AdSense slots. Stays off until enabled is set to true.
(function () {
  var ADS = {
    enabled: false, // change to true once AdSense has approved the site
    preview: false, // true shows grey placeholder boxes to check the layout; loads nothing from Google
    client: "ca-pub-XXXXXXXXXXXXXXXX", // your AdSense publisher ID
    slots: {
      top: "1111111111",    // ad unit ID for the slot under the intro
      bottom: "2222222222", // ad unit ID for the slot at the end of the page
      middle: "3333333333"  // ad unit ID for the slot halfway through long guides
    },
    middleMinSteps: 6 // guides with fewer steps than this get no mid-guide ad
  };

  if (!ADS.enabled && !ADS.preview) return;

  var main = document.getElementById("main");
  if (!main) return;

  // Ads only appear on the home page, category pages (.intro) and guide pages (.guide),
  // never on About, Contact, Privacy, Terms, Licence or the site map.
  var intro = main.querySelector(".intro");
  var guide = main.querySelector(".guide");
  if (!intro && !guide) return;

  // Load the AdSense library once. Preview mode loads nothing from Google.
  if (!ADS.preview) {
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + ADS.client;
    document.head.appendChild(script);
  }

  // Build one ad container. Ad containers get a fixed minimum height so the page does not jump.
  function makeSlot(slotId) {
    var wrap = document.createElement("div");
    wrap.className = "ad-slot";
    wrap.setAttribute("aria-label", "Advertisement");
    wrap.style.cssText = "margin:1.5rem auto;max-width:728px;min-height:100px;text-align:center;";

    // A visible label, so visitors can tell the ad from the guide content.
    var label = document.createElement("p");
    label.className = "ad-label";
    label.textContent = "Advertisement";
    wrap.appendChild(label);

    if (ADS.preview) {
      var box = document.createElement("div");
      box.className = "ad-placeholder";
      box.textContent = "Ad space";
      wrap.appendChild(box);
      return wrap;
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

  // Top slot: only on the home and category pages, straight after the intro.
  // Guide pages get no top ad, so the title and any safety warning come first.
  if (intro) {
    intro.insertAdjacentElement("afterend", makeSlot(ADS.slots.top));
  }

  // Bottom slot: end of the main content. On a guide page it goes after the steps
  // and before "More in ..." so it is not mixed in with the guide cards.
  var bottomSlot = makeSlot(ADS.slots.bottom);
  var related = main.querySelector(".related");
  if (related) {
    related.insertAdjacentElement("beforebegin", bottomSlot);
  } else {
    main.appendChild(bottomSlot);
  }

  // Middle slot: only on guides with at least ADS.middleMinSteps steps. The step list is split
  // in two at the halfway point and the ad goes between the halves. The second half keeps
  // counting from where the first stopped, so the step numbers stay continuous.
  var steps = main.querySelector("ol.steps");
  if (guide && steps && steps.children.length >= ADS.middleMinSteps) {
    var items = Array.prototype.slice.call(steps.children);
    var splitAt = Math.ceil(items.length / 2);
    var secondHalf = document.createElement("ol");
    secondHalf.className = steps.className;
    secondHalf.start = splitAt + 1; // correct numbering for screen readers
    secondHalf.style.counterReset = "step " + splitAt; // correct numbering on screen
    items.slice(splitAt).forEach(function (li) { secondHalf.appendChild(li); });
    var middleSlot = makeSlot(ADS.slots.middle);
    steps.insertAdjacentElement("afterend", middleSlot);
    middleSlot.insertAdjacentElement("afterend", secondHalf);
  }

  // Ask AdSense to fill each container (not in preview mode).
  if (!ADS.preview) {
    document.querySelectorAll(".adsbygoogle").forEach(function () {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    });
  }
})();

// Print button on guide pages: opens the browser's print window. The print styles in the CSS do the rest.
(function () {
  document.addEventListener("click", function (event) {
    if (event.target.closest && event.target.closest(".print-btn")) {
      window.print();
    }
  });
})();
