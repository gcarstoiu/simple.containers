/* simple.containers - dialogs and the lists that open under a control.
 * Copyright (C) 2026  gcarstoiu
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2, as published
 * by the Free Software Foundation.
 *
 * Dialogs follow Simple Folders' (a title with x, the fields, then the
 * buttons), and become a sheet from the bottom on a phone. Lists open under
 * the control that opened them, take the arrow keys, Enter and Escape, and
 * close on a click anywhere else.
 */
(function (SC) {
  'use strict';

  var U = SC.U, M = SC.Model, el = U.el;
  var D = SC.D = {};
  var TYPES = { Path: 'path', Port: 'port', Variable: 'variable', Label: 'label', Device: 'device' };
  var stack = [];

  /* Dialogs and lists live outside the page's root, so they carry the
   * root's classes (tokens, Unraid's "unapi" opt-out) themselves. */
  function layer() {
    var l = el('div.sc-root.sc-layer.unapi', { 'data-theme': SC.config.theme });
    document.body.appendChild(l);
    return l;
  }

  function focusables(node) {
    return Array.prototype.filter.call(node.querySelectorAll('button, input, select, textarea, a[href], [tabindex]'), function (n) {
      return !n.disabled && n.offsetParent !== null && n.tabIndex >= 0;
    });
  }

  /* ---- dialog ------------------------------------------------------------- */

  D.dialog = function (o) {
    var host = layer(), prev = document.activeElement, closed = false;
    var titleId = U.uid('dlg');
    var x = el('button.sc-dialog-x', { type: 'button', 'aria-label': 'Close', onclick: function () { close(); } }, U.icon('x'));
    var body = el('div.sc-dialog-body', null, o.body);
    var dlg = el('div.sc-dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId },
      el('div.sc-dialog-head', null, el('h2.sc-dialog-title', { id: titleId }, o.title), o.sub ? el('span.sc-dialog-for', null, o.sub) : null, x),
      body,
      o.foot && o.foot.length ? el('div.sc-dialog-foot', null, o.foot) : null);
    var scrim = el('div.sc-scrim', {
      onmousedown: function (e) { if (e.target === scrim) scrim.dataset.down = '1'; },
      onclick: function (e) { if (e.target === scrim && scrim.dataset.down) close(); delete scrim.dataset.down; }
    }, dlg);
    host.appendChild(scrim);
    /* On the document, so Escape works wherever focus is; only the topmost
     * dialog answers, and an open list (capture phase) answers first. */
    function onKey(e) {
      if (stack[stack.length - 1] !== host) return;
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); return; }
      if (!host.contains(e.target)) return;
      if (e.key === 'Tab') {
        var f = focusables(dlg);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && o.onEnter) { e.preventDefault(); o.onEnter(); }
    }
    document.addEventListener('keydown', onKey);
    stack.push(host);
    document.documentElement.classList.add('sc-modal-open');
    var first = o.focus || focusables(body)[0] || x;
    window.setTimeout(function () { first.focus(); }, 0);
    function close() {
      if (closed) return;
      closed = true;
      D.closePopover();
      document.removeEventListener('keydown', onKey);
      stack = stack.filter(function (h) { return h !== host; });
      host.remove();
      if (!stack.length) document.documentElement.classList.remove('sc-modal-open');
      if (prev && prev.focus && document.contains(prev)) prev.focus();
      if (o.onClose) o.onClose();
    }
    return { close: close, node: dlg, body: body };
  };

  D.button = function (label, opts) {
    opts = opts || {};
    var cls = 'button.sc-btn.sc-btn-lg' + (opts.primary ? '.sc-btn-primary' : '') + (opts.danger ? '.sc-btn-danger' : '') + (opts.push ? '.sc-push' : '');
    return el(cls, { type: 'button', onclick: opts.onClick }, label);
  };

  D.confirm = function (o) {
    return new Promise(function (resolve) {
      var answered = false;
      var ok = D.button(o.ok || 'OK', { primary: !o.danger, danger: o.danger, onClick: function () { answered = true; d.close(); resolve(true); } });
      var d = D.dialog({
        title: o.title, body: el('p.sc-dialog-text', null, o.text),
        foot: [D.button(o.cancel || 'Cancel', { onClick: function () { d.close(); } }), ok],
        focus: ok,
        onClose: function () { if (!answered) resolve(false); }
      });
    });
  };

  /* ---- popover ------------------------------------------------------------ */

  var openPop = null;

  D.popover = function (anchor, content, o) {
    o = o || {};
    /* Tapping the control that opened a list closes it again. */
    if (openPop && openPop.anchor === anchor) { var was = openPop; was.close(); anchor.focus(); return was; }
    if (openPop) openPop.close();
    var host = layer(), closed = false;
    var pop = el('div.sc-pop', { role: o.role || 'dialog', 'aria-label': o.label || null }, content);
    host.appendChild(pop);
    anchor.setAttribute('aria-expanded', 'true');

    function place() {
      var r = (o.alignTo || anchor).getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
      var w = Math.min(Math.max(r.width, o.minWidth || 320), vw - 16);
      var left = Math.min(Math.max(8, r.left), vw - w - 8);
      pop.style.width = w + 'px';
      pop.style.left = left + 'px';
      var below = vh - r.bottom - 12, above = r.top - 12;
      var h = Math.min(pop.scrollHeight, 520);
      if (below < Math.min(h, 280) && above > below) {
        pop.style.top = ''; pop.style.bottom = (vh - r.top + 6) + 'px'; pop.style.maxHeight = Math.min(520, above) + 'px';
      } else {
        pop.style.bottom = ''; pop.style.top = (r.bottom + 6) + 'px'; pop.style.maxHeight = Math.min(520, Math.max(200, below)) + 'px';
      }
    }
    place();

    function outside(e) { if (!pop.contains(e.target) && !anchor.contains(e.target)) close(); }
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); anchor.focus(); return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (pop.contains(e.target) || anchor.contains(e.target))) {
        var items = Array.prototype.filter.call(pop.querySelectorAll('[data-sc-opt]'), function (n) { return n.offsetParent !== null && !n.disabled; });
        if (!items.length) return;
        e.preventDefault();
        var i = items.indexOf(document.activeElement);
        i = e.key === 'ArrowDown' ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1);
        items[i].focus();
      }
    }
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('touchstart', outside, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);

    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('touchstart', outside, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      host.remove();
      anchor.setAttribute('aria-expanded', 'false');
      if (openPop && openPop.node === pop) openPop = null;
      if (o.onClose) o.onClose();
    }
    openPop = { close: close, node: pop, place: place, anchor: anchor };
    var f = o.focus ? (typeof o.focus === 'function' ? o.focus(pop) : o.focus) : pop.querySelector('input, [data-sc-opt].is-on, [data-sc-opt]');
    if (f) window.setTimeout(function () { f.focus(); }, 0);
    return openPop;
  };

  D.closePopover = function () { if (openPop) openPop.close(); };

  /* A grouped list of choices: [{group, items: [{value, name, tag, desc, path, icon}]}] */
  D.list = function (anchor, groups, current, onPick, o) {
    o = o || {};
    var nodes = [];
    groups.forEach(function (g, gi) {
      if (!g.items.length) return;
      if (gi && nodes.length) nodes.push(el('div.sc-pop-divider', { role: 'separator' }));
      if (g.group) nodes.push(el('div.sc-pop-group', null, g.group));
      g.items.forEach(function (it) {
        var on = it.value === current;
        nodes.push(el('button.sc-opt' + (on ? '.is-on' : ''), {
          type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false', 'data-sc-opt': '1',
          onclick: function () { p.close(); onPick(it.value); }
        },
          it.icon ? U.icon(it.icon, 'sc-opt-ico') : null,
          el('span.sc-opt-text', null,
            el('span.sc-opt-name' + (it.mono ? '.is-mono' : ''), null, it.name, it.tag ? el('span.sc-select-tag', null, it.tag) : null),
            it.desc ? el('span.sc-opt-desc', null, it.desc) : null,
            it.path ? el('span.sc-opt-path', null, it.path) : null),
          on ? U.icon('check', 'sc-opt-check') : null));
      });
    });
    var p = D.popover(anchor, el('div.sc-pop-scroll', { role: 'listbox', 'aria-label': o.label || null }, nodes), { role: 'presentation', minWidth: o.minWidth || 360, label: o.label });
    return p;
  };

  /* ---- folder browser (Unraid's own FileTree.php) ------------------------- */

  function fileTree(dir, top, files) {
    return new Promise(function (resolve, reject) {
      window.jQuery.post('/webGui/include/FileTree.php', { dir: dir, root: top, multiSelect: false, filter: files ? '' : 'HIDE_FILES_FILTER', match: '.*', show_parent: false })
        .done(function (html) {
          if (/^ERROR/.test(html)) return reject(new Error(html));
          var doc = new DOMParser().parseFromString(html, 'text/html'), out = [];
          Array.prototype.forEach.call(doc.querySelectorAll('li'), function (li) {
            var a = li.querySelector('a[rel]');
            if (!a || a.textContent === '..') return;
            out.push({ dir: li.classList.contains('directory'), path: a.getAttribute('rel'), name: a.textContent });
          });
          resolve(out);
        })
        .fail(function () { reject(new Error('request failed')); });
    });
  }

  function slash(p) { return p.slice(-1) === '/' ? p : p + '/'; }

  /* Browse folders (or files under /dev) and hand back the one chosen. */
  D.browse = function (anchor, start, onPick, o) {
    o = o || {};
    var top = o.top || '/mnt/', files = !!o.files;
    var crumbs = el('div.sc-crumbs'), list = el('div.sc-pop-scroll', { role: 'listbox', 'aria-label': o.label || 'Folders' });
    var here = el('code'), use = el('button.sc-btn.sc-btn-primary.sc-btn-sm', { type: 'button' }, o.useLabel || 'Use this folder');
    var foot = el('div.sc-pop-foot', null, here, files ? null : use);
    var p = D.popover(anchor, [crumbs, list, foot], { label: o.label || 'Choose a folder', minWidth: 360, alignTo: o.alignTo, focus: function () { return list; } });
    list.tabIndex = -1;
    var dir = '';

    function go(path, fallback) {
      dir = slash(path);
      U.clear(list).appendChild(el('div.sc-pop-empty', null, 'Loading…'));
      fileTree(dir, top, files).then(function (rows) {
        drawCrumbs();
        here.textContent = dir.replace(/\/$/, '') || '/';
        U.clear(list);
        if (!rows.length) list.appendChild(el('div.sc-pop-empty', null, files ? 'Nothing here.' : 'No folders inside.'));
        rows.forEach(function (r) {
          list.appendChild(el('button.sc-tree-row', {
            type: 'button', 'data-sc-opt': '1',
            onclick: function () { if (r.dir) go(r.path); else { p.close(); onPick(r.path); } }
          }, U.icon(r.dir ? 'folder' : 'chip'), r.name, r.dir ? U.icon('right', 'sc-ico-sm sc-tree-go') : null));
        });
        p.place();
      }).catch(function () {
        if (fallback && fallback !== path) return go(fallback);
        U.clear(list).appendChild(el('div.sc-pop-empty', null, 'This folder could not be read.'));
      });
    }

    function drawCrumbs() {
      U.clear(crumbs);
      var parts = dir.slice(top.length).split('/').filter(Boolean), acc = top;
      crumbs.appendChild(el('button.sc-crumb' + (parts.length ? '' : '.is-here'), { type: 'button', onclick: function () { go(top); } }, top.replace(/\/$/, '') || '/'));
      parts.forEach(function (part, i) {
        acc += part + '/';
        var target = acc;
        crumbs.appendChild(el('span', { 'aria-hidden': 'true' }, '/'));
        crumbs.appendChild(el('button.sc-crumb' + (i === parts.length - 1 ? '.is-here' : ''), { type: 'button', onclick: function () { go(target); } }, part));
      });
    }

    use.addEventListener('click', function () { p.close(); onPick(dir.replace(/\/$/, '')); });
    var s = String(start || '');
    var startDir = s.indexOf(top) === 0 ? (files ? s.replace(/[^/]*$/, '') : s) : (o.home || top);
    go(startDir, o.home || top);
    return p;
  };

  /* ---- devices ------------------------------------------------------------ */

  var GROUPS = { serial: ['USB serial', 'usb'], graphics: ['Graphics', 'gpu'], usb: ['USB', 'usb'], other: ['Other', 'chip'] };

  D.devices = function (anchor, current, onPick, o) {
    o = o || {};
    var holder = el('div.sc-pop-scroll', { role: 'listbox', 'aria-label': 'Devices on the server' }, el('div.sc-pop-empty', null, 'Loading…'));
    var browse = el('button.sc-btn.sc-btn-sm', { type: 'button' }, 'Browse /dev');
    var p = D.popover(anchor, [holder, el('div.sc-pop-foot', null, el('span', { style: { flex: '1 1 auto' } }, 'Not listed?'), browse)], { label: 'Choose a device', minWidth: 420, alignTo: o.alignTo });
    browse.addEventListener('click', function () { p.close(); D.browse(anchor, current || '/dev/', onPick, { top: '/dev/', files: true, label: 'Browse /dev', home: '/dev/', alignTo: o.alignTo }); });
    window.fetch(SC.config.base + '/include/devices.php', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (list) {
        U.clear(holder);
        if (!list.length) { holder.appendChild(el('div.sc-pop-empty', null, 'No devices found. Browse /dev instead.')); return; }
        var seen = {};
        list.forEach(function (d) {
          if (!seen[d.group]) {
            seen[d.group] = 1;
            holder.appendChild(el('div.sc-pop-group', null, (GROUPS[d.group] || GROUPS.other)[0]));
          }
          var on = d.path === current;
          holder.appendChild(el('button.sc-opt' + (on ? '.is-on' : ''), {
            type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false', 'data-sc-opt': '1',
            onclick: function () { p.close(); onPick(d.path); }
          }, U.icon((GROUPS[d.group] || GROUPS.other)[1], 'sc-opt-ico'),
            el('span.sc-opt-text', null, el('span.sc-opt-name', null, d.name), el('span.sc-opt-path', null, d.path)),
            on ? U.icon('check', 'sc-opt-check') : null));
        });
        p.place();
      })
      .catch(function () { U.clear(holder).appendChild(el('div.sc-pop-empty', null, 'The device list could not be read. Browse /dev instead.')); });
    return p;
  };

  /* ---- capabilities ------------------------------------------------------- */

  D.capabilities = function (anchor, extra, onChange) {
    var q = '', showAll = false;
    var search = el('input', { type: 'search', placeholder: 'Search all ' + M.CAPS.length + ' capabilities', 'aria-label': 'Search capabilities', autocomplete: 'off', spellcheck: 'false' });
    var list = el('div.sc-pop-scroll', { role: 'group', 'aria-label': 'Capabilities' });
    var summary = el('code');
    var done = el('button.sc-btn.sc-btn-sm', { type: 'button' }, 'Done');
    var p = D.popover(anchor, [el('label.sc-pop-search', null, U.icon('search'), search), list, el('div.sc-pop-foot', null, summary, done)],
      { label: 'Capabilities', minWidth: 460, focus: search });
    done.addEventListener('click', function () { p.close(); anchor.focus(); });
    search.addEventListener('input', function () { q = search.value.trim().toUpperCase(); draw(); });

    function on(c) {
      if (c.dflt) return extra.drop.indexOf(c.name) < 0;
      return extra.add.indexOf(c.name) >= 0;
    }
    function toggle(c) {
      var was = on(c);
      extra.add = extra.add.filter(function (n) { return n !== c.name; });
      extra.drop = extra.drop.filter(function (n) { return n !== c.name; });
      if (c.dflt) { if (was) extra.drop.push(c.name); }
      else if (!was) extra.add.push(c.name);
      extra.dirty = true;
      onChange();
      draw();
    }
    function row(c) {
      var checked = on(c);
      return el('button.sc-opt' + (checked ? '.is-on' : ''), { type: 'button', role: 'checkbox', 'aria-checked': checked ? 'true' : 'false', 'data-sc-opt': '1', onclick: function () { toggle(c); } },
        el('span.sc-box' + (checked ? '.is-on' : ''), { 'aria-hidden': 'true' }, checked ? U.icon('check') : null),
        el('span.sc-opt-text', null, el('span.sc-opt-name.is-mono', null, c.name), el('span.sc-opt-desc', null, c.desc)));
    }
    function draw() {
      var focusName = document.activeElement && list.contains(document.activeElement) ? document.activeElement.querySelector('.sc-opt-name') : null;
      focusName = focusName && focusName.textContent;
      U.clear(list);
      var match = function (c) { return !q || c.name.indexOf(q.replace(/^CAP_/, '')) >= 0 || c.desc.toUpperCase().indexOf(q) >= 0; };
      var extraCaps = M.CAPS.filter(function (c) { return !c.dflt && !c.common; });
      var groups = q ? [['Matching', M.CAPS.filter(match)]] : [
        ['Often needed', M.CAPS.filter(function (c) { return c.common; })],
        ['More', showAll ? extraCaps : extraCaps.filter(on)],
        ['Docker grants these already', showAll ? M.CAPS.filter(function (c) { return c.dflt; }) : M.CAPS.filter(function (c) { return c.dflt && (!on(c) || ['NET_RAW', 'MKNOD'].indexOf(c.name) >= 0 || extra.add.indexOf(c.name) >= 0); })]
      ];
      groups.forEach(function (g, i) {
        if (!g[1].length) return;
        if (i && list.firstChild) list.appendChild(el('div.sc-pop-divider', { role: 'separator' }));
        list.appendChild(el('div.sc-pop-group', null, g[0]));
        g[1].forEach(function (c) { list.appendChild(row(c)); });
      });
      if (!q && !showAll) list.appendChild(el('button.sc-more', { type: 'button', style: { margin: '6px 14px 10px' }, onclick: function () { showAll = true; draw(); } }, 'Show all ' + M.CAPS.length));
      if (q && !list.firstChild) list.appendChild(el('div.sc-pop-empty', null, 'No capability matches.'));
      var s = extra.add.map(function (c) { return '--cap-add=' + c; }).concat(extra.drop.map(function (c) { return '--cap-drop=' + c; })).join(' ');
      summary.textContent = s ? 'Saved as ' + s : 'Nothing added: Docker\'s defaults only';
      if (focusName) Array.prototype.some.call(list.querySelectorAll('.sc-opt'), function (b) {
        if (b.querySelector('.sc-opt-name').textContent === focusName) { b.focus(); return true; }
        return false;
      });
      p.place();
    }
    draw();
    return p;
  };

  /* ---- templates (Add container) ------------------------------------------ */

  D.templates = function (anchor, data, onPick, onDelete) {
    var search = el('input', { type: 'search', placeholder: 'Search ' + (data.user.length + data.dflt.length) + ' templates', 'aria-label': 'Search templates', autocomplete: 'off', spellcheck: 'false' });
    var list = el('div.sc-pop-scroll', { role: 'listbox', 'aria-label': 'Templates' });
    var p = D.popover(anchor, [el('label.sc-pop-search', null, U.icon('search'), search), list], { label: 'Templates', minWidth: 440, focus: search });
    function row(t, canDelete) {
      var on = t.value === data.selected;
      return el('div.sc-tpl-row' + (on ? '.is-on' : ''), null,
        el('button.sc-tpl-pick', { type: 'button', role: 'option', 'aria-selected': on ? 'true' : 'false', 'data-sc-opt': '1', onclick: function () { p.close(); onPick(t); } },
          el('span.sc-tpl-tile.sc-tint-' + U.tint(t.name), { 'aria-hidden': 'true' }, t.name.charAt(0).toUpperCase()),
          el('span.sc-opt-text', null, el('span.sc-opt-name', null, t.name))),
        canDelete ? el('button.sc-iconbtn', { type: 'button', 'aria-label': 'Delete the ' + t.name + ' template', onclick: function () { p.close(); onDelete(t); } }, U.icon('trash')) : null);
    }
    function draw() {
      var q = search.value.trim().toLowerCase();
      var f = function (t) { return !q || t.name.toLowerCase().indexOf(q) >= 0; };
      U.clear(list);
      if (!q) list.appendChild(el('div.sc-tpl-row', null, el('button.sc-tpl-pick', { type: 'button', 'data-sc-opt': '1', onclick: function () { p.close(); onPick(null); } },
        el('span.sc-tpl-tile', { 'aria-hidden': 'true', style: { border: '1px dashed var(--border-control)', color: 'var(--text-muted)' } }, U.icon('plus', 'sc-ico-sm')),
        el('span.sc-opt-text', null, el('span.sc-opt-name', null, 'Blank container'), el('span.sc-opt-desc', null, 'Fill in everything yourself.')))));
      [['Your templates', data.user, true], ['Default templates', data.dflt, false]].forEach(function (g) {
        var items = g[1].filter(f);
        if (!items.length) return;
        list.appendChild(el('div.sc-pop-group', null, g[0], el('span.sc-pop-count', null, String(items.length))));
        items.forEach(function (t) { list.appendChild(row(t, g[2])); });
      });
      if (q && !list.firstChild) list.appendChild(el('div.sc-pop-empty', null, 'No template matches.'));
      p.place();
    }
    search.addEventListener('input', draw);
    draw();
    return p;
  };

  /* ---- an entry: path, port, variable, label or device -------------------- */

  function input(value, o) {
    o = o || {};
    return el('input.sc-input' + (o.mono ? '.is-mono' : ''), { type: o.type || 'text', value: value || '', placeholder: o.placeholder || '', inputmode: o.numeric ? 'numeric' : null, autocomplete: 'off', spellcheck: 'false', id: o.id || U.uid('f'), 'aria-describedby': o.describedby || null });
  }

  function labelled(text, control, help) {
    var helpNode = help ? el('span.sc-help', { id: U.uid('h') }, help) : null;
    if (helpNode) control.setAttribute('aria-describedby', helpNode.id);
    return el('div.sc-f', null, el('label.sc-f-label', { 'for': control.id }, text), control, helpNode);
  }

  function seg(label, options, value, onPick) {
    var id = U.uid('seg');
    var g = el('div.sc-seg', { role: 'group', 'aria-labelledby': id });
    function draw() {
      U.clear(g);
      options.forEach(function (o) {
        g.appendChild(el('button.sc-seg-btn', { type: 'button', 'aria-pressed': o[0] === value ? 'true' : 'false', onclick: function () { value = o[0]; onPick(value); draw(); } }, o[1]));
      });
    }
    draw();
    return el('div.sc-f', null, el('span.sc-f-label', { id: id }, label), g);
  }

  function withLabel(node, text) { node.removeAttribute('aria-labelledby'); node.setAttribute('aria-label', text); return node; }

  function switchLine(title, text, on, onToggle) {
    var id = U.uid('sw');
    var sw = el('button.sc-switch', { type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-labelledby': id, onclick: function () {
      on = !on; sw.setAttribute('aria-checked', on ? 'true' : 'false'); onToggle(on);
    } });
    return el('div.sc-opt-line', null, el('span.sc-opt-line-text', null, el('b', { id: id }, title), text ? el('span', null, text) : null), sw);
  }

  function errorFor(node) {
    var e = el('span.sc-error', { role: 'alert', hidden: true });
    node.appendChild(e);
    return e;
  }

  /* o: { model, item (null to add), type, onSave(item), onRemove() } */
  D.item = function (o) {
    var m = o.model, type = o.type, isNew = !o.item;
    var it = M.item(o.item || { Type: type, Display: 'always', Required: 'false', Mask: 'false', Mode: type === 'Path' ? 'rw' : type === 'Port' ? 'tcp' : '' });
    var noun = TYPES[type];
    var mapped = M.portsMapped(m.network), lockTarget = type === 'Port' && !isNew && !m.authoring && !!o.item.Target && mapped;
    var fields = [], checks = [];

    var name = input(it.Name, { placeholder: M.defaultName(m, type) });
    fields.push(labelled('Name', name, 'Shown on the page. Left empty, it is called ' + M.defaultName(m, type) + '.'));

    var value, target, dflt, modeVal = it.Mode, maskOn = it.Mask === 'true';

    if (type === 'Path') {
      value = input(it.Value, { mono: true, placeholder: '/mnt/user/appdata/' + (m.name || 'name') });
      target = input(it.Target, { mono: true, placeholder: '/config' });
      var browse = el('button.sc-iconbtn.is-boxed', { type: 'button', 'aria-label': 'Browse folders', 'aria-expanded': 'false',
        onclick: function () { D.browse(browse, value.value, function (p) { value.value = p; value.dispatchEvent(new Event('input')); }, { home: '/mnt/user/', alignTo: browse.parentNode }); } }, U.icon('folder'));
      var access = /^ro/.test(it.Mode) ? 'ro' : 'rw', share = /shared/.test(it.Mode) ? 'shared' : /slave/.test(it.Mode) ? 'slave' : 'private';
      var setMode = function () { modeVal = access + (share === 'private' ? '' : ',' + share); };
      fields.push(el('div.sc-mapwell', null,
        el('div.sc-f', null, el('label.sc-f-label', { 'for': value.id }, 'On the server'), el('div.sc-line', null, value, browse)),
        labelled('In the container', target),
        el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '12px 20px' } },
          seg('Access', [['rw', 'Read/write'], ['ro', 'Read only']], access, function (v) { access = v; setMode(); }),
          seg('Sharing of later mounts', [['private', 'Private'], ['slave', 'Slave'], ['shared', 'Shared']], share, function (v) { share = v; setMode(); })),
        el('span.sc-help', null, 'Slave or Shared lets the container see drives mounted later, such as Unassigned Devices.')));
      checks.push(function () { return /^\//.test(target.value.trim()) ? null : [target, 'The container path starts with /, such as /config.']; });
      checks.push(function () { return value.value.trim() ? null : [value, 'Choose a folder on the server.']; });
    }

    if (type === 'Port') {
      value = input(it.Value, { mono: true, numeric: true, placeholder: '8080' });
      target = input(it.Target, { mono: true, numeric: true, placeholder: '80' });
      target.disabled = lockTarget;
      var status = el('span.sc-ok', { 'aria-live': 'polite' });
      var proto = (it.Mode || 'tcp').toLowerCase() === 'udp' ? 'udp' : 'tcp';
      var showStatus = function () {
        var v = value.value.trim();
        U.clear(status);
        status.className = 'sc-ok';
        if (!/^\d+$/.test(v) || m.network === 'none') return;
        if (!mapped && m.network !== 'host') {
          status.appendChild(U.icon('info', 'sc-ico-sm'));
          status.appendChild(document.createTextNode('On ' + m.network + ' the container answers on its own address; nothing is mapped on the server.'));
          return;
        }
        var who = M.portUser(v, m.name);
        status.appendChild(U.icon(who ? 'warn' : 'check', 'sc-ico-sm'));
        if (who) status.className = 'sc-ok is-warn';
        status.appendChild(document.createTextNode(who ? 'Port ' + v + ' is already used by ' + who + '.' : 'Free: no other container uses port ' + v + ' on the server.'));
      };
      value.addEventListener('input', showStatus);
      var grid = mapped
        ? el('div.sc-mapgrid', null,
            el('div.sc-f', null, el('label.sc-f-label', { 'for': value.id }, 'On the server'), value),
            el('span.sc-maparrow', { 'aria-hidden': 'true' }, U.icon('arrow')),
            el('div.sc-f', null, el('label.sc-f-label', { 'for': target.id }, 'In the container'), target),
            seg('Protocol', [['tcp', 'TCP'], ['udp', 'UDP']], proto, function (v) { modeVal = v; showStatus(); }))
        : el('div.sc-mapgrid', { style: { gridTemplateColumns: 'minmax(0, 1fr) auto' } },
            el('div.sc-f', null, el('label.sc-f-label', { 'for': value.id }, 'Port'), value),
            seg('Protocol', [['tcp', 'TCP'], ['udp', 'UDP']], proto, function (v) { modeVal = v; }));
      modeVal = proto;
      fields.push(el('div.sc-mapwell', null, grid, lockTarget ? el('span.sc-help', null, 'The container port is set by the template.') : null, status));
      showStatus();
      checks.push(function () { var v = +value.value.trim(); return /^\d+$/.test(value.value.trim()) && v > 0 && v < 65536 ? null : [value, 'A port is a number from 1 to 65535.']; });
      if (mapped) checks.push(function () { var v = +target.value.trim(); return /^\d+$/.test(target.value.trim()) && v > 0 && v < 65536 ? null : [target, 'A port is a number from 1 to 65535.']; });
    }

    if (type === 'Variable' || type === 'Label') {
      target = input(it.Target, { mono: true, placeholder: type === 'Variable' ? 'TZ' : 'com.example.key' });
      dflt = input(it.Default, { mono: true, placeholder: 'None' });
      value = input(it.Value, { mono: true, type: maskOn ? 'password' : 'text' });
      if (type === 'Variable') {
        fields.push(el('div.sc-f-row', null, labelled('Key', target), labelled('Default value', dflt)));
        var eye = el('button.sc-iconbtn.is-boxed', { type: 'button', 'aria-label': 'Show the value', hidden: !maskOn, onclick: function () {
          var shown = value.type === 'text';
          value.type = shown ? 'password' : 'text';
          eye.setAttribute('aria-label', shown ? 'Show the value' : 'Hide the value');
          U.clear(eye).appendChild(U.icon(shown ? 'eye' : 'eyeoff'));
        } }, U.icon('eye'));
        fields.push(el('div.sc-f', null, el('label.sc-f-label', { 'for': value.id }, 'Value'), el('div.sc-line', null, value, eye),
          el('span.sc-help', null, 'For a list to pick from, give the default value as choices separated by |, such as debug|info|warning.')));
        fields.push(switchLine('Hide the value', 'For passwords and keys: dots on the page.', maskOn, function (on) {
          maskOn = on; value.type = on ? 'password' : 'text'; eye.hidden = !on;
        }));
        checks.push(function () { return /^[^\s=]+$/.test(target.value.trim()) ? null : [target, 'A key has no spaces or =.']; });
      } else {
        fields.push(labelled('Key', target));
        fields.push(el('div.sc-f-row', null, labelled('Value', value), labelled('Default value', dflt)));
        checks.push(function () { return /^\S+$/.test(target.value.trim()) ? null : [target, 'A label key has no spaces.']; });
      }
    }

    if (type === 'Device') {
      value = input(it.Value, { mono: true, placeholder: '/dev/dri' });
      var pick = el('button.sc-iconbtn.is-boxed', { type: 'button', 'aria-label': 'Choose a device', 'aria-expanded': 'false',
        onclick: function () { D.devices(pick, value.value.trim(), function (p) { value.value = p; }, { alignTo: pick.parentNode }); } }, U.icon('chevron'));
      fields.push(el('div.sc-f', null, el('label.sc-f-label', { 'for': value.id }, 'Device'), el('div.sc-line', null, value, pick)));
      checks.push(function () { return /^\/dev\//.test(value.value.trim()) ? null : [value, 'A device path starts with /dev/.']; });
    }

    var desc = el('textarea.sc-textarea', { rows: 2, id: U.uid('d') });
    desc.value = it.Description;
    fields.push(el('div.sc-f', null, el('label.sc-f-label', { 'for': desc.id }, 'Description'), desc));

    /* Template options: what Unraid's dialog calls Display, Required and Default. */
    var display = /^advanced/.test(it.Display) ? 'advanced' : 'always', buttonsShown = !/-hide$/.test(it.Display), required = it.Required === 'true';
    if (it.Display === 'hidden') display = 'hidden';
    var optDefault = (type === 'Path' || type === 'Port') ? input(it.Default, { mono: true, placeholder: 'None' }) : null;
    var opts = el('div.sc-opts', { hidden: true },
      display === 'hidden' ? null : el('div.sc-opt-line', null, el('span.sc-opt-line-text', null, el('b', null, 'Show in'), el('span', null, 'Which view lists it on the page.')),
        withLabel(seg('', [['always', 'Both views'], ['advanced', 'Advanced only']], display, function (v) { display = v; }).lastChild, 'Show in')),
      switchLine('Required', 'Apply needs a value first.', required, function (on) { required = on; }),
      display === 'hidden' ? null : switchLine('Edit and Remove buttons', 'Off hides them in Basic view.', buttonsShown, function (on) { buttonsShown = on; }),
      optDefault ? labelled('Default value', optDefault) : null);
    var disc = el('button.sc-disc', { type: 'button', 'aria-expanded': 'false', onclick: function () {
      opts.hidden = !opts.hidden; disc.setAttribute('aria-expanded', opts.hidden ? 'false' : 'true');
    } }, U.icon('chevron'), 'Template options', el('span.sc-disc-hint', null, 'view, required, buttons'));
    fields.push(disc, opts);

    var errorBox = el('div.sc-note.is-warn', { hidden: true, role: 'alert' });
    fields.push(errorBox);

    function save() {
      Array.prototype.forEach.call(d.body.querySelectorAll('.is-bad'), function (n) { n.classList.remove('is-bad'); });
      var problems = checks.map(function (c) { return c(); }).filter(Boolean);
      if (required && !value.value.trim()) problems.push([value, 'Required: give it a value.']);
      if (problems.length) {
        problems.forEach(function (p) { p[0].classList.add('is-bad'); });
        U.clear(errorBox).appendChild(U.icon('warn'));
        errorBox.appendChild(el('span', null, problems.map(function (p) { return p[1]; }).join(' ')));
        errorBox.hidden = false;
        problems[0][0].focus();
        return;
      }
      var out = M.item(it);
      out.id = it.id;
      out.Name = name.value.trim() || M.defaultName(m, type);
      out.Value = value.value.trim();
      if (type === 'Device') out.Target = out.Value;
      else if (type === 'Port' && !mapped && !target.value.trim()) out.Target = out.Value;
      else out.Target = target.value.trim();
      if (dflt) out.Default = dflt.value.trim();
      if (optDefault) out.Default = optDefault.value.trim();
      out.Mode = modeVal || '';
      out.Mask = type === 'Variable' ? (maskOn ? 'true' : 'false') : it.Mask;
      out.Description = desc.value.trim();
      out.Required = required ? 'true' : 'false';
      out.Display = display === 'hidden' ? 'hidden' : display + (buttonsShown ? '' : '-hide');
      d.close();
      o.onSave(out);
    }

    var foot = [];
    if (!isNew) foot.push(D.button('Remove', { danger: true, push: true, onClick: function () { d.close(); o.onRemove(); } }));
    foot.push(D.button('Cancel', { onClick: function () { d.close(); } }));
    foot.push(D.button(isNew ? 'Add ' + noun : 'Save', { primary: true, onClick: save }));
    var d = D.dialog({ title: (isNew ? 'Add ' : 'Edit ') + noun, sub: m.name || null, body: fields, foot: foot, onEnter: save });
    return d;
  };
})(window.SimpleContainers = window.SimpleContainers || {});
