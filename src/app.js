(function () {
  document.documentElement.classList.add("js");

  // QR-код со ссылкой на бота
  var link = document.getElementById("hero-cta");
  if (window.qrcode && link) {
    try {
      var qr = qrcode(0, "M");
      qr.addData(link.href);
      qr.make();
      var n = qr.getModuleCount(), q = 2, d = "";
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += "M" + (c + q) + " " + (r + q) + "h1v1h-1z";
      var svg = '<svg viewBox="0 0 ' + (n + q * 2) + " " + (n + q * 2) + '" shape-rendering="crispEdges" aria-hidden="true"><path fill="#17181C" d="' + d + '"/></svg>';
      document.querySelectorAll("[data-qr]").forEach(function (el) { el.innerHTML = svg; });
    } catch (e) { /* без QR страница остаётся рабочей: кнопки ведут в бота */ }
  }

  // Плавающая кнопка на телефоне: видна, когда основные кнопки вне экрана
  var dock = document.getElementById("dock");
  var targets = ["hero-cta", "biz-cta", "end-cta"].map(function (id) { return document.getElementById(id); });
  if ("IntersectionObserver" in window && dock && targets[0]) {
    var visible = new Set();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
      var on = targets[0].getBoundingClientRect().bottom < 0 && visible.size === 0;
      dock.classList.toggle("is-on", on);
      dock.querySelector("a").tabIndex = on ? 0 : -1;
    });
    targets.forEach(function (t) { if (t) io.observe(t); });
  }
  // Шапка: тень при прокрутке, подсветка текущего раздела, меню на телефоне
  var bar = document.getElementById("bar");
  if (bar) {
    var nav = bar.querySelector(".nav"), pill = nav && nav.querySelector(".nav__pill");
    var links = nav ? Array.prototype.slice.call(nav.querySelectorAll("a")) : [];
    var sections = links.map(function (a) { return document.querySelector(a.getAttribute("href")); });
    var current = -2, ticking = false;
    var place = function (i) {
      if (!pill) return;
      if (i < 0) { pill.style.opacity = "0"; return; }
      var a = links[i];
      pill.style.width = a.offsetWidth + "px";
      pill.style.transform = "translateX(" + a.offsetLeft + "px)";
      pill.style.opacity = "1";
    };
    var update = function () {
      ticking = false;
      bar.classList.toggle("is-scrolled", window.scrollY > 8);
      var line = window.innerHeight * 0.4, idx = -1;
      sections.forEach(function (sec, i) { if (sec && sec.getBoundingClientRect().top <= line) idx = i; });
      var last = sections[sections.length - 1];
      if (idx === sections.length - 1 && last && last.getBoundingClientRect().bottom < line * 0.5) idx = -1;
      if (idx !== current) {
        current = idx;
        links.forEach(function (a, i) { if (i === idx) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
        place(idx);
      }
    };
    var request = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", function () { place(current); request(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { place(current); });
    update();

    var btn = bar.querySelector(".bar__menu"), menu = document.getElementById("menu");
    var toggle = function (open) {
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      menu.hidden = !open;
      bar.classList.toggle("is-open", open);
    };
    if (btn && menu) {
      btn.addEventListener("click", function () { toggle(menu.hidden); });
      menu.addEventListener("click", function (e) { if (e.target.closest("a")) toggle(false); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { toggle(false); btn.focus(); } });
      document.addEventListener("click", function (e) { if (!menu.hidden && !bar.contains(e.target)) toggle(false); });
    }
  }
})();
