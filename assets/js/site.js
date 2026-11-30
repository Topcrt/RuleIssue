/* =========================================================
   模型实验室 · 交互脚本
   负责：渲染卡片、分类筛选、导航高亮、移动端菜单、滚动渐显
   不需要改这里的内容 —— 内容都在 models-data.js
   ========================================================= */

(function () {
  "use strict";

  var STATUS_TEXT = {
    live: "可运行",
    wip: "制作中",
    planned: "计划中"
  };

  /* ---------------- 1. 渲染模型卡片 ---------------- */
  function renderCards() {
    var grid = document.getElementById("model-grid");
    if (!grid) return;

    var models = Array.isArray(window.SITE_MODELS) ? window.SITE_MODELS : [];

    if (models.length === 0) {
      grid.innerHTML = '<p class="empty">还没有模型数据，去 assets/js/models-data.js 里添加第一条。</p>';
      return;
    }

    var frag = document.createDocumentFragment();

    models.forEach(function (m) {
      var card = document.createElement("article");
      card.className = "card";
      card.setAttribute("data-category", m.category || "其他");

      /* 封面 */
      var cover = document.createElement("div");
      cover.className = "cover";
      cover.style.setProperty("--card-accent", m.accent || "var(--accent)");

      if (m.cover) {
        var img = document.createElement("img");
        img.className = "cover-img";
        img.src = m.cover;
        img.alt = "";
        img.loading = "lazy";
        cover.appendChild(img);
      } else {
        var no = document.createElement("span");
        no.className = "cover-no";
        no.textContent = m.no || "MODEL";
        cover.appendChild(no);
      }

      /* 正文 */
      var body = document.createElement("div");
      body.className = "card-body";

      var top = document.createElement("div");
      top.className = "card-top";

      var tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = m.category || "其他";

      var status = document.createElement("span");
      status.className = "status";
      status.setAttribute("data-status", m.status || "planned");
      status.textContent = STATUS_TEXT[m.status] || "计划中";

      top.appendChild(tag);
      top.appendChild(status);

      var title = document.createElement("h3");
      title.textContent = m.title || "未命名模型";

      var summary = document.createElement("p");
      summary.className = "summary";
      summary.textContent = m.summary || "";

      var tags = document.createElement("div");
      tags.className = "card-tags";
      (m.tags || []).forEach(function (t) {
        var s = document.createElement("span");
        s.textContent = t;
        tags.appendChild(s);
      });

      body.appendChild(top);
      body.appendChild(title);
      body.appendChild(summary);
      if ((m.tags || []).length) body.appendChild(tags);

      /* 整张卡可点 */
      var link = document.createElement("a");
      link.className = "card-link";
      link.href = m.href || "#demo";
      link.setAttribute("aria-label", "打开模型：" + (m.title || "未命名模型"));

      card.appendChild(cover);
      card.appendChild(body);
      card.appendChild(link);
      frag.appendChild(card);
    });

    grid.appendChild(frag);
  }

  /* ---------------- 2. 分类筛选 ---------------- */
  function setupFilter() {
    var filters = document.getElementById("filters");
    var grid = document.getElementById("model-grid");
    var empty = document.getElementById("empty-state");
    if (!filters || !grid) return;

    filters.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;

      var value = chip.getAttribute("data-filter") || "all";

      Array.prototype.forEach.call(filters.querySelectorAll(".chip"), function (c) {
        var on = c === chip;
        c.classList.toggle("is-active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });

      var visible = 0;
      Array.prototype.forEach.call(grid.querySelectorAll(".card"), function (card) {
        var show = value === "all" || card.getAttribute("data-category") === value;
        card.classList.toggle("is-hidden", !show);
        if (show) visible++;
      });

      if (empty) empty.hidden = visible > 0;
    });
  }

  /* ---------------- 3. 导航高亮 ---------------- */
  function setupNavHighlight() {
    var links = Array.prototype.slice.call(document.querySelectorAll(".site-nav a[data-nav]"));
    if (!links.length) return;

    var sections = links
      .map(function (a) { return document.getElementById(a.getAttribute("data-nav")); })
      .filter(Boolean);
    if (!sections.length) return;

    var ticking = false;

    function update() {
      var y = window.scrollY + 120;
      var current = null;

      sections.forEach(function (sec) {
        if (sec.offsetTop <= y) current = sec.id;
      });

      links.forEach(function (a) {
        a.classList.toggle("is-active", a.getAttribute("data-nav") === current);
      });

      ticking = false;
    }

    window.addEventListener("scroll", function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }, { passive: true });

    update();
  }

  /* ---------------- 4. 移动端菜单 ---------------- */
  function setupMenu() {
    var header = document.getElementById("site-header");
    var toggle = document.getElementById("nav-toggle");
    var nav = document.getElementById("site-nav");
    if (!header || !toggle || !nav) return;

    function setOpen(open) {
      header.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.querySelector(".sr-only").textContent = open ? "关闭菜单" : "打开菜单";
    }

    toggle.addEventListener("click", function () {
      setOpen(!header.classList.contains("is-open"));
    });

    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setOpen(false);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setOpen(false);
    });
  }

  /* ---------------- 5. 滚动渐显 ---------------- */
  function setupReveal() {
    if (!("IntersectionObserver" in window)) return;

    var targets = document.querySelectorAll(
      ".section-head, .card, .demo-frame, .step, .timeline li, .about-text, .about-card"
    );
    if (!targets.length) return;

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

    Array.prototype.forEach.call(targets, function (el) {
      el.classList.add("reveal");
      io.observe(el);
    });
  }

  /* ---------------- 6. 页脚年份 ---------------- */
  function setupYear() {
    var y = document.getElementById("year");
    if (y) y.textContent = String(new Date().getFullYear());
  }

  /* ---------------- 启动 ---------------- */
  document.addEventListener("DOMContentLoaded", function () {
    renderCards();
    setupFilter();
    setupNavHighlight();
    setupMenu();
    setupReveal();
    setupYear();
  });
})();
