/* Runs inside the WebView. Talks to React Native via postMessage / window.__rn(msg).
   Protocol is documented in src/reader/protocol.ts. */
(function () {
  'use strict';
  var RN = window.ReactNativeWebView;
  function post(m) { RN.postMessage(JSON.stringify(m)); }

  var THEMES = {
    light: { bg: '#fbf6ea', fg: '#2b2118' },
    sepia: { bg: '#f1e4c8', fg: '#4a3826' },
    dark: { bg: '#14110e', fg: '#d9cdb8' },
    amoled: { bg: '#000000', fg: '#c9c1b0' }
  };
  var FONTS = {
    serif: 'Georgia, "Times New Roman", serif',
    sans: '-apple-system, Roboto, "Helvetica Neue", Arial, sans-serif',
    mono: '"Courier New", Courier, monospace'
  };
  var COLOURS = { amber: '#f2b632', rose: '#e8788a', green: '#6dbf7a', blue: '#6aa7e8' };

  var chunks = [];
  var book = null;
  var rendition = null;
  var locationsReady = false;
  var currentCfi = null;
  var cfiById = {};
  var pendingSettings = { theme: 'light', fontSize: 100, fontFamily: 'serif', lineHeight: 150, margin: 16 };

  function applySettings(s) {
    pendingSettings = s;
    var t = THEMES[s.theme] || THEMES.light;
    document.body.style.background = t.bg;
    if (!rendition) return;
    rendition.themes.override('color', t.fg);
    rendition.themes.override('background', t.bg);
    rendition.themes.fontSize(s.fontSize + '%');
    rendition.themes.override('font-family', FONTS[s.fontFamily] || FONTS.serif, true);
    rendition.themes.override('line-height', String(s.lineHeight / 100), true);
    // Margins are applied to the container, not the book body, so the next page can never leak into the gutter.
    var v = document.getElementById('viewer');
    v.style.marginLeft = s.margin + 'px';
    v.style.width = 'calc(100vw - ' + (s.margin * 2) + 'px)';
    if (rendition.manager) rendition.resize();
  }

  function onRelocated(loc) {
    if (!loc || !loc.start) return;
    currentCfi = loc.start.cfi;
    var pct = locationsReady ? book.locations.percentageFromCfi(currentCfi) : (loc.start.percentage || 0);
    post({ type: 'relocated', cfi: currentCfi, percentage: pct, href: loc.start.href || '', atEnd: !!loc.atEnd, locationsReady: locationsReady });
  }

  function addHighlight(h) {
    if (!rendition || cfiById[h.id]) return;
    cfiById[h.id] = h.cfi;
    rendition.annotations.highlight(h.cfi, { id: h.id }, function () {
      post({ type: 'highlightTap', id: h.id });
    }, 'hl', { fill: COLOURS[h.colour] || COLOURS.amber, 'fill-opacity': '0.4', 'mix-blend-mode': 'multiply' });
  }

  function removeHighlight(id) {
    if (!rendition || !cfiById[id]) return;
    rendition.annotations.remove(cfiById[id], 'highlight');
    delete cfiById[id];
  }

  function zone(r) {
    if (r < 0.22) rendition.prev(); else if (r > 0.78) rendition.next(); else post({ type: 'tap' });
  }

  // Taps in the side margins land on the page itself, not inside the book frame.
  document.body.addEventListener('click', function (ev) {
    if (rendition) zone(ev.clientX / (window.innerWidth || 1));
  });

  function openBook(startCfi, highlights) {
    try {
      var b64 = chunks.join('');
      chunks = [];
      var bin = atob(b64);
      b64 = null;
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      bin = null;
      if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        post({ type: 'error', message: 'This file is not a valid EPUB (it is not a zip archive).' });
        return;
      }

      book = ePub(bytes.buffer);
      rendition = book.renderTo('viewer', { width: '100%', height: '100%', flow: 'paginated', spread: 'none' });
      applySettings(pendingSettings);

      rendition.hooks.content.register(function (contents) {
        var t0 = null;
        contents.document.addEventListener('touchstart', function (e) {
          var t = e.changedTouches[0];
          t0 = { x: t.clientX, y: t.clientY, at: Date.now() };
        }, { passive: true });
        contents.document.addEventListener('touchend', function (e) {
          if (!t0) return;
          var t = e.changedTouches[0];
          var dx = t.clientX - t0.x, dy = t.clientY - t0.y;
          var hasSel = contents.window.getSelection().toString().length > 0;
          if (!hasSel && Math.abs(dx) > 50 && Math.abs(dy) < 60 && Date.now() - t0.at < 600) {
            if (dx < 0) rendition.next(); else rendition.prev();
          }
          t0 = null;
        }, { passive: true });
      });

      rendition.on('relocated', onRelocated);
      rendition.on('selected', function (cfiRange, contents) {
        var text = contents.window.getSelection().toString();
        if (text && text.trim()) post({ type: 'selected', cfi: cfiRange, text: text.trim().slice(0, 600) });
      });
      rendition.on('click', function (ev, contents) {
        if (contents.window.getSelection().toString().length > 0) return;
        // The content frame is as wide as the whole chapter (CSS columns), so convert the tap
        // to on-screen coordinates before deciding which zone it is in.
        var fr = contents.window.frameElement;
        var left = fr ? fr.getBoundingClientRect().left : 0;
        zone((left + ev.clientX) / (window.innerWidth || 1));
      });

      (highlights || []).forEach(addHighlight);

      book.loaded.metadata.then(function (md) {
        post({ type: 'meta', title: md.title || '', author: md.creator || '' });
      });
      book.loaded.navigation.then(function (nav) {
        var out = [];
        (function walk(items, depth) {
          items.forEach(function (it) {
            out.push({ label: String(it.label || '').trim(), href: it.href, depth: depth });
            if (it.subitems && it.subitems.length) walk(it.subitems, depth + 1);
          });
        })(nav.toc || [], 0);
        post({ type: 'toc', items: out });
      });

      function fail(e) { post({ type: 'error', message: 'This file could not be opened as an EPUB. ' + String(e && e.message ? e.message : e) }); }
      book.opened.catch(fail);
      rendition.display(startCfi || undefined).then(function () {
        post({ type: 'rendered' });
      }).catch(fail);

      book.ready.then(function () { return book.locations.generate(1200); }).then(function () {
        locationsReady = true;
        if (currentCfi) onRelocated({ start: { cfi: currentCfi, href: '' }, atEnd: false });
        post({ type: 'locations' });
      }).catch(function () { /* progress stays chapter-based; not fatal */ });
    } catch (e) {
      post({ type: 'error', message: String(e && e.message ? e.message : e) });
    }
  }

  window.__rn = function (m) {
    try {
      switch (m.type) {
        case 'chunk': chunks.push(m.data); break;
        case 'open': openBook(m.cfi, m.highlights); break;
        case 'settings': applySettings({ theme: m.theme, fontSize: m.fontSize, fontFamily: m.fontFamily, lineHeight: m.lineHeight, margin: m.margin }); break;
        case 'next': if (rendition) rendition.next(); break;
        case 'prev': if (rendition) rendition.prev(); break;
        case 'goto': if (rendition) rendition.display(m.target); break;
        case 'addHighlight': addHighlight(m); break;
        case 'removeHighlight': removeHighlight(m.id); break;
        case 'clearSelection':
          if (rendition) rendition.getContents().forEach(function (c) { c.window.getSelection().removeAllRanges(); });
          break;
      }
    } catch (e) {
      post({ type: 'error', message: String(e && e.message ? e.message : e) });
    }
  };

  window.addEventListener('resize', function () { if (rendition) rendition.resize(); });
  window.onerror = function (msg) { post({ type: 'error', message: String(msg) }); };
  post({ type: 'ready' });
})();
