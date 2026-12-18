/* HSK5_Study Studio v3.2 UX Controller
 * - Dark / Light Theme Toggle
 * - Mobile Collapsible Settings Drawer
 * - Instant Guest Entry
 * - Flashcard Touch Swipe Navigation
 * - Magnetic Rollover Glider + Flash Overlay Buttons (Desktop Hover + Mobile Tap)
 */
(function () {
  'use strict';

  function triggerFlash(el) {
    if (!el || !el.classList) return;
    el.classList.remove('is-flashing');
    void el.offsetWidth;
    el.classList.add('is-flashing');
    clearTimeout(el._flashTimer);
    el._flashTimer = setTimeout(function () {
      el.classList.remove('is-flashing');
    }, 640);
  }

  function initGliderGroup(container, itemSelector, solidHover) {
    if (!container || container._gliderBound) return;
    var items = container.querySelectorAll(itemSelector);
    if (!items || items.length === 0) return;

    container._gliderBound = true;
    container.classList.add('has-glider');

    var glider = document.createElement('span');
    glider.className = 'studio-glider';
    glider.setAttribute('aria-hidden', 'true');
    container.insertBefore(glider, container.firstChild);

    var hoveredItem = null;

    function getActiveItem() {
      return container.querySelector(itemSelector + '.active') || container.querySelector(itemSelector);
    }

    function positionGlider(target, isHover, flash) {
      if (!target) {
        glider.classList.remove('is-ready');
        return;
      }
      var cRect = container.getBoundingClientRect();
      var tRect = target.getBoundingClientRect();
      if (tRect.width === 0 || tRect.height === 0) return;

      var x = (tRect.left - cRect.left) + container.scrollLeft;
      var y = (tRect.top - cRect.top) + container.scrollTop;

      glider.style.width = tRect.width + 'px';
      glider.style.height = tRect.height + 'px';
      glider.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      glider.classList.add('is-ready');
      glider.classList.toggle('is-hovering', !!isHover);

      if (solidHover) {
        var all = container.querySelectorAll(itemSelector);
        for (var i = 0; i < all.length; i++) {
          var it = all[i];
          it.classList.toggle('is-hovered', !!isHover && it === target);
          it.classList.toggle('is-dimmed', !!isHover && it.classList.contains('active') && it !== target);
        }
      }

      if (flash) {
        triggerFlash(glider);
      }
    }

    function snapToActive(flash) {
      hoveredItem = null;
      positionGlider(getActiveItem(), false, !!flash);
    }

    function bindItem(item) {
      if (item._gliderItemBound) return;
      item._gliderItemBound = true;
      item.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        hoveredItem = item;
        positionGlider(item, true, true);
      });
      item.addEventListener('focus', function () {
        hoveredItem = item;
        positionGlider(item, true, false);
      });
      item.addEventListener('click', function () {
        hoveredItem = null;
        requestAnimationFrame(function () {
          positionGlider(getActiveItem(), false, true);
        });
      });
    }

    for (var i = 0; i < items.length; i++) bindItem(items[i]);

    container.addEventListener('pointerleave', function () {
      snapToActive(false);
    });
    container.addEventListener('focusout', function (e) {
      if (!container.contains(e.relatedTarget)) {
        snapToActive(false);
      }
    });

    // Keep glider synced when app.js toggles `.active` classes or language text changes width
    if (typeof MutationObserver === 'function') {
      var mo = new MutationObserver(function () {
        requestAnimationFrame(function () {
          positionGlider(hoveredItem || getActiveItem(), !!hoveredItem, false);
        });
      });
      mo.observe(container, { attributes: true, subtree: true, attributeFilter: ['class', 'style'], childList: true, characterData: true });
    }

    if (typeof ResizeObserver === 'function') {
      var ro = new ResizeObserver(function () {
        positionGlider(hoveredItem || getActiveItem(), !!hoveredItem, false);
      });
      ro.observe(container);
    }

    // Initial layout snap (and retry once fonts settle)
    requestAnimationFrame(function () { snapToActive(false); });
    setTimeout(function () { snapToActive(false); }, 260);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { snapToActive(false); });
    }

    return { refresh: function () { snapToActive(false); } };
  }

  function initFlashOverlayInteractions() {
    var selector = '.mode-card, .count-btn, .diff-btn, .primary-btn, .guest-start-btn, .card-nav-btn, .bridge-btn, .header-action-btn, .icon-pill-btn, .option-btn';

    // Delegated pointer-tracking spotlight glow (--mx, --my)
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var el = e.target && e.target.closest ? e.target.closest(selector) : null;
      if (!el) return;
      var rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - rect.left).toFixed(1) + 'px');
      el.style.setProperty('--my', (e.clientY - rect.top).toFixed(1) + 'px');
    }, { passive: true });

    // Delegated touch / click flash burst (Mobile & Desktop tactile feedback)
    document.addEventListener('pointerdown', function (e) {
      var el = e.target && e.target.closest ? e.target.closest(selector) : null;
      if (!el || el.disabled) return;
      var rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - rect.left).toFixed(1) + 'px');
      el.style.setProperty('--my', (e.clientY - rect.top).toFixed(1) + 'px');
      triggerFlash(el);
    }, { passive: true });
  }

  function init() {
    var rootEl = document.documentElement;
    var themeBtn = document.getElementById('theme-toggle-btn');
    var mobileBtn = document.getElementById('mobile-settings-btn');
    var drawer = document.getElementById('header-right-drawer');
    var guestBtn = document.getElementById('guest-start-btn');
    var metaTheme = document.getElementById('meta-theme-color');
    var gliders = [];

    function refreshAllGliders() {
      requestAnimationFrame(function () {
        for (var i = 0; i < gliders.length; i++) {
          if (gliders[i] && gliders[i].refresh) gliders[i].refresh();
        }
      });
    }

    function applyTheme(mode, persist) {
      var isDark = mode === 'dark';
      if (isDark) rootEl.setAttribute('data-theme', 'dark');
      else rootEl.removeAttribute('data-theme');
      if (themeBtn) {
        themeBtn.textContent = isDark ? '☀️' : '🌙';
        themeBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      }
      if (metaTheme) {
        metaTheme.setAttribute('content', isDark ? '#0f1216' : '#c92a2a');
      }
      if (persist) {
        try { localStorage.setItem('hsk5_theme', isDark ? 'dark' : 'light'); } catch (e) {}
      }
    }

    var saved = 'light';
    try {
      if (localStorage.getItem('hsk5_theme') === 'dark') saved = 'dark';
    } catch (e) {}
    applyTheme(saved, false);

    if (themeBtn && !themeBtn._studioBound) {
      themeBtn._studioBound = true;
      themeBtn.addEventListener('click', function () {
        var cur = rootEl.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        applyTheme(cur === 'dark' ? 'light' : 'dark', true);
      });
    }

    if (mobileBtn && drawer && !mobileBtn._studioBound) {
      mobileBtn._studioBound = true;
      mobileBtn.addEventListener('click', function () {
        var opened = drawer.classList.toggle('is-open');
        mobileBtn.classList.toggle('is-active', opened);
        mobileBtn.setAttribute('aria-expanded', opened ? 'true' : 'false');
        if (opened) setTimeout(refreshAllGliders, 60);
      });
    }

    if (guestBtn && !guestBtn._studioBound) {
      guestBtn._studioBound = true;
      guestBtn.addEventListener('click', function () {
        try { localStorage.setItem('loggedInUser', 'guest'); } catch (e) {}
        if (typeof window.checkAuth === 'function') {
          window.checkAuth();
        } else {
          var ac = document.getElementById('auth-container');
          var app = document.querySelector('.app-container');
          if (ac) ac.style.display = 'none';
          if (app) app.style.display = 'flex';
        }
        setTimeout(refreshAllGliders, 80);
      });
    }

    // Touch horizontal swipe navigation on Flashcard (Mobile Ergonomics)
    var scene = document.getElementById('flashcard-scene');
    if (scene && !scene._swipeBound) {
      scene._swipeBound = true;
      var startX = 0;
      var startY = 0;
      scene.addEventListener('touchstart', function (e) {
        if (!e.touches || e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }, { passive: true });
      scene.addEventListener('touchend', function (e) {
        if (!e.changedTouches || e.changedTouches.length !== 1) return;
        var dx = e.changedTouches[0].clientX - startX;
        var dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          var btn = document.getElementById(dx < 0 ? 'study-next-btn' : 'study-prev-btn');
          if (btn) btn.click();
        }
      }, { passive: true });
    }

    // Mount Magnetic Rollover Gliders across all menu bars
    var g1 = initGliderGroup(document.querySelector('.lang-switcher'), '.lang-tab', false);
    var g2 = initGliderGroup(document.getElementById('main-mode-nav'), '.main-mode-tab', false);
    var g3 = initGliderGroup(document.getElementById('ui-lang-switcher'), '.ui-lang-tab', true);
    var g4 = initGliderGroup(document.querySelector('.study-category-nav'), '.study-cat-btn', true);
    if (g1) gliders.push(g1);
    if (g2) gliders.push(g2);
    if (g3) gliders.push(g3);
    if (g4) gliders.push(g4);

    // Mount Gliders on each HSK / JLPT level chip group (only if a chip is active inside, or glides on hover)
    var levelGroups = document.querySelectorAll('.hsk-level-chips');
    for (var k = 0; k < levelGroups.length; k++) {
      (function (grp) {
        if (grp._gliderBound) return;
        var chips = grp.querySelectorAll('.hsk-level-tab');
        if (!chips.length) return;
        grp._gliderBound = true;
        grp.classList.add('has-glider');
        var glider = document.createElement('span');
        glider.className = 'studio-glider';
        glider.setAttribute('aria-hidden', 'true');
        grp.insertBefore(glider, grp.firstChild);

        var hovered = null;
        function pos(t, isHover, flash) {
          if (!t) {
            glider.classList.remove('is-ready');
            for (var j = 0; j < chips.length; j++) {
              chips[j].classList.remove('is-hovered', 'is-dimmed');
            }
            return;
          }
          var cr = grp.getBoundingClientRect();
          var tr = t.getBoundingClientRect();
          if (tr.width === 0) return;
          glider.style.width = tr.width + 'px';
          glider.style.height = tr.height + 'px';
          glider.style.transform = 'translate3d(' + (tr.left - cr.left).toFixed(1) + 'px,' + (tr.top - cr.top).toFixed(1) + 'px,0)';
          glider.classList.add('is-ready');
          glider.classList.toggle('is-hovering', !!isHover);
          for (var j = 0; j < chips.length; j++) {
            chips[j].classList.toggle('is-hovered', !!isHover && chips[j] === t);
            chips[j].classList.toggle('is-dimmed', !!isHover && chips[j].classList.contains('active') && chips[j] !== t);
          }
          if (flash) triggerFlash(glider);
        }
        function sync(flash) {
          hovered = null;
          pos(grp.querySelector('.hsk-level-tab.active'), false, !!flash);
        }
        for (var c = 0; c < chips.length; c++) {
          (function (ch) {
            ch.addEventListener('pointerenter', function (e) {
              if (e.pointerType === 'touch') return;
              hovered = ch;
              pos(ch, true, true);
            });
            ch.addEventListener('click', function () {
              setTimeout(refreshAllGliders, 30);
            });
          })(chips[c]);
        }
        grp.addEventListener('pointerleave', function () { sync(false); });
        if (typeof MutationObserver === 'function') {
          var mo = new MutationObserver(function () {
            requestAnimationFrame(function () { pos(hovered || grp.querySelector('.hsk-level-tab.active'), !!hovered, false); });
          });
          mo.observe(grp, { attributes: true, subtree: true, attributeFilter: ['class'] });
        }
        gliders.push({ refresh: function () { sync(false); } });
        requestAnimationFrame(function () { sync(false); });
      })(levelGroups[k]);
    }

    // Re-sync gliders whenever app container becomes visible (login / view switch) or window resizes
    window.addEventListener('resize', refreshAllGliders, { passive: true });
    var appEl = document.querySelector('.app-container');
    if (appEl && typeof MutationObserver === 'function') {
      var appMo = new MutationObserver(refreshAllGliders);
      appMo.observe(appEl, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    var studyView = document.getElementById('study-view');
    if (studyView && typeof MutationObserver === 'function') {
      var svMo = new MutationObserver(function () {
        if (studyView.classList.contains('active')) setTimeout(refreshAllGliders, 40);
      });
      svMo.observe(studyView, { attributes: true, attributeFilter: ['class'] });
    }

    initFlashOverlayInteractions();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
