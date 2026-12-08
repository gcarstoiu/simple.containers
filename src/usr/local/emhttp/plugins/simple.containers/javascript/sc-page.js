/* simple.containers - the page: header, section index, sections, Apply.
 * Copyright (C) 2026  gcarstoiu
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2, as published
 * by the Free Software Foundation.
 *
 * Draws the page from SC.Model's data, keeps the data as it is edited, and
 * on Apply writes it into Unraid's own (hidden) form and submits that, so
 * Unraid's code saves the template and creates the container.
 */
(function (SC) {
  'use strict';

  var U = SC.U, M = SC.Model, D = SC.D, el = U.el;
  var P = SC.Page = {};

  var SECTIONS = [
    { key: 'container', title: 'Container', sub: 'What runs, and how it shows on the Docker page.' },
    { key: 'overview', title: 'Overview', sub: 'What the app does, from its template.' },
    { key: 'requires', title: 'Requirements', sub: 'What the app needs before it runs, from its template.',
      when: function () { return model.authoring || !!String(model.requires || '').trim(); } },
    { key: 'network', title: 'Network', sub: 'How the container reaches your LAN.' },
    { key: 'paths', title: 'Paths', sub: 'Folders on the server the container can see.', type: 'Path', noun: 'path', many: 'paths' },
    { key: 'ports', title: 'Ports', sub: 'How other devices reach the container.', type: 'Port', noun: 'port', many: 'ports' },
    { key: 'variables', title: 'Variables', sub: 'Settings handed to the app when it starts.', type: 'Variable', noun: 'variable', many: 'variables' },
    { key: 'devices', title: 'Devices', sub: 'Hardware handed to the container.', type: 'Device', noun: 'device', many: 'devices' },
    { key: 'labels', title: 'Labels', sub: 'Notes on the container that other tools read.', type: 'Label', noun: 'label', many: 'labels' },
    { key: 'resources', title: 'Resources and security', sub: 'What the container may use, and what it is allowed to do.' }
  ];
  function section(key) { for (var i = 0; i < SECTIONS.length; i++) if (SECTIONS[i].key === key || SECTIONS[i].type === key) return SECTIONS[i]; return null; }
  function shown() { return SECTIONS.filter(function (s) { return !s.when || s.when(); }); }

  var model, initial, root, cards = {}, links = {}, view, current = 'container', tsBox = null, tsCheck = null, submitting = false;
  var titleNode, noteNode, errors = {};

  /* ---- boot ------------------------------------------------------------- */

  function boot() {
    var html = document.documentElement;
    if (!html.classList.contains('sc-takeover')) { offerReturn(); return; }
    var form = M.form();
    if (!form) { html.classList.remove('sc-takeover'); return; }
    try {
      view = U.store.get('view') === 'basic' ? 'basic' : 'advanced';
      model = M.read();
      root = el('div.sc-root.unapi', { id: 'sc-root', 'data-theme': SC.config.theme });
      form.insertBefore(root, form.firstChild);
      unclip(root);
      adoptTailscale(form);
      initial = M.snapshot(model);
      hideUnraidViewSwitch();
      render();
      root.addEventListener('keydown', function (e) {
        /* Enter in a field must not submit Unraid's form behind it. */
        if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault();
      });
      window.addEventListener('beforeunload', function (e) {
        if (!submitting && dirty()) { e.preventDefault(); e.returnValue = ''; return ''; }
      });
      fitBars();
      window.addEventListener('resize', fitBars);
    } catch (err) {
      if (root) root.remove();
      html.classList.remove('sc-takeover');
      if (window.console) console.error('simple.containers could not draw the page; showing Unraid\'s', err);
    }
  }

  /* Unraid's page was asked for: offer the way back in its title bar. */
  function offerReturn() {
    var right = document.querySelector('#displaybox .content > div.title .right');
    if (!right || !M.form()) return;
    right.insertBefore(el('button.sc-return', { type: 'button', onclick: function () {
      U.store.set('classic', 'false');
      location.reload();
    } }, 'Simple view'), right.firstChild);
  }

  function hideUnraidViewSwitch() {
    Array.prototype.forEach.call(document.querySelectorAll('.advancedview'), function (n) {
      var s = n.closest('span.status');
      if (s && !s.closest('#sc-root')) s.style.display = 'none';
    });
  }

  /* Unraid's .content scrolls sideways (overflow-x: auto), which makes it the
   * box the index and the Apply bar stick to, so they never stick. On this
   * page alone, wrappers that scroll are made to clip instead. */
  function unclip(node) {
    for (var n = node.parentElement; n && n !== document.body; n = n.parentElement) {
      var cs = getComputedStyle(n);
      if (/auto|scroll|hidden/.test(cs.overflowX)) n.style.setProperty('overflow-x', 'clip', 'important');
      if (/auto|scroll/.test(cs.overflowY)) n.style.setProperty('overflow-y', 'visible', 'important');
      else if (cs.overflowY === 'hidden') n.style.setProperty('overflow-y', 'clip', 'important');
    }
  }

  /* Room for Unraid's own bars: the menu that sticks to the top on wide
   * screens (not the sidebar of the side-menu themes) and the fixed footer. */
  function fitBars() {
    var f = document.getElementById('footer'), m = document.getElementById('menu');
    var foot = f && getComputedStyle(f).position === 'fixed' ? f.offsetHeight : 0;
    var top = 0;
    if (m) {
      var cs = getComputedStyle(m), r = m.getBoundingClientRect();
      if (/sticky|fixed/.test(cs.position) && r.width > window.innerWidth / 2) top = r.height;
    }
    root.style.setProperty('--foot-gap', foot + 'px');
    root.style.setProperty('--top-gap', Math.round(top) + 'px');
    /* What the browser scrolls to (a section, a field getting focus) lands
     * clear of the bars that stay on screen: menu, index row, Apply bar. */
    var idx = root.querySelector('.sc-index'), bar = root.querySelector('.sc-foot');
    var row = idx && getComputedStyle(idx).flexDirection === 'row' ? idx.offsetHeight : 0;
    document.documentElement.style.scrollPaddingTop = Math.round(top + row + 12) + 'px';
    document.documentElement.style.scrollPaddingBottom = Math.round(foot + (bar ? bar.offsetHeight : 0) + 12) + 'px';
  }

  /* Unraid's Tailscale rows are many and depend on what its server side
   * found; they are moved into the Network section as they are, still
   * inside Unraid's form, and Unraid's own showTailscale() runs them. */
  function adoptTailscale(form) {
    tsCheck = document.getElementById('contTailscale');
    if (!tsCheck) return;
    tsBox = el('div.sc-ts');
    /* A copy: moving rows out of form.children while walking it skips some. */
    Array.prototype.slice.call(form.children).forEach(function (d) {
      if (d === root || !/(^|\s)TS/.test(d.className || '')) return;
      if (/TSNetwork(Not)?Allowed/.test(d.className)) return;
      tsBox.appendChild(d);
    });
  }

  P.tailscaleState = function () { return tsCheck ? (tsCheck.checked ? 'on' : 'off') : ''; };

  function dirty() { return M.snapshot(model) !== initial; }

  /* ---- drawing ------------------------------------------------------------ */

  function render() {
    U.clear(root);
    cards = {}; links = {};
    var list = shown();
    if (!list.some(function (s) { return s.key === current; })) current = 'container';
    var main = el('div.sc-main');
    list.forEach(function (s) { cards[s.key] = card(s); main.appendChild(cards[s.key]); });
    root.appendChild(el('div.sc-wrap', null, head(), el('div.sc-body', null, index(), main)));
    root.appendChild(foot());
    setActive(current);
    changed();
  }

  function refresh(key) {
    var s = section(key);
    var old = cards[s.key], fresh = card(s);
    old.parentNode.replaceChild(fresh, old);
    cards[s.key] = fresh;
    counts();
    changed();
  }

  function head() {
    var tile = el('div.sc-tile.sc-tint-' + U.tint(model.name), { 'aria-hidden': 'true' }, (model.name || '+').charAt(0).toUpperCase());
    if (!model.isAdd && model.name) {
      var img = new Image();
      img.alt = '';
      img.onload = function () { tile.className = 'sc-tile sc-tile-img'; U.clear(tile).appendChild(img); };
      img.src = SC.config.icons + encodeURIComponent(model.name) + '-icon.png';
    }
    titleNode = el('h1.sc-title', null, model.name || 'New container');
    var chips = [['project', 'Project page', 'globe'], ['support', 'Support', 'help'], ['readme', 'Read me', 'doc']].map(function (l) {
      var url = U.httpUrl(model[l[0]]);
      return url ? el('a.sc-linkchip', { href: url, target: '_blank', rel: 'noopener noreferrer', title: url }, U.icon(l[2], 'sc-ico-sm'), l[1]) : null;
    }).filter(Boolean);
    var seg = el('div.sc-seg', { role: 'group', 'aria-label': 'View' },
      ['basic', 'advanced'].map(function (v) {
        return el('button.sc-seg-btn', { type: 'button', 'aria-pressed': view === v ? 'true' : 'false', onclick: function () { setView(v); } }, v === 'basic' ? 'Basic' : 'Advanced');
      }));
    var classic = el('button.sc-btn.sc-btn-ghost.sc-btn-sm', { type: 'button', title: 'Show Unraid\'s own page instead', onclick: function () {
      U.store.set('classic', 'true');
      location.reload();
    } }, 'Unraid\'s page');
    return el('header.sc-head', null,
      el('div.sc-id', null, tile, el('div.sc-id-text', null,
        el('div.sc-eyebrow', null, 'Docker › ' + (model.isAdd ? 'Add container' : 'Update container')),
        titleNode,
        model.repository ? el('div.sc-sub', null, model.repository) : null)),
      el('div.sc-head-tools', null, chips, chips.length ? el('span.sc-sep', { 'aria-hidden': 'true' }) : null, seg, classic));
  }

  function setView(v) {
    view = v;
    U.store.set('view', v);
    var y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  /* The index is a list of tabs: the page shows one section at a time. */
  function index() {
    var nav = el('nav.sc-index', { 'aria-label': 'Sections', role: 'tablist' });
    shown().forEach(function (s) {
      // localURL: Unraid's click handler warns about any link not starting with
      // "/" as a third-party site unless it carries this class.
      links[s.key] = el('a.sc-index-link.localURL', { href: '#sc-' + s.key, id: 'sc-tab-' + s.key, role: 'tab', 'aria-controls': 'sc-' + s.key,
        onclick: function (e) { e.preventDefault(); show(s.key); },
        onkeydown: function (e) { tabKeys(e, s.key); } },
        el('span.sc-index-name', null, s.key === 'resources' ? 'Resources' : s.title),
        el('span.sc-index-bad', { 'aria-hidden': 'true' }), el('span.sc-vh'),
        s.type ? el('span.sc-index-n') : null);
      nav.appendChild(links[s.key]);
    });
    window.setTimeout(counts, 0);
    return nav;
  }

  function show(key) {
    if (!cards[key]) return;
    current = key;
    Object.keys(cards).forEach(function (k) { cards[k].hidden = k !== key; });
    setActive(key);
    /* Scrolled down past the section's top: bring it back under the bars. */
    var pad = parseFloat(document.documentElement.style.scrollPaddingTop) || 0;
    if (cards[key].getBoundingClientRect().top < pad) cards[key].scrollIntoView({ block: 'start' });
  }

  function tabKeys(e, key) {
    var keys = Object.keys(links), i = keys.indexOf(key), next = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = keys[(i + 1) % keys.length];
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = keys[(i - 1 + keys.length) % keys.length];
    else if (e.key === 'Home') next = keys[0];
    else if (e.key === 'End') next = keys[keys.length - 1];
    else if (e.key === ' ') next = key;
    if (!next) return;
    e.preventDefault();
    show(next);
    links[next].focus();
  }

  /* A section with a field to fix is marked in the index. */
  function markBad() {
    Object.keys(cards).forEach(function (k) {
      if (!links[k]) return;
      var bad = !!cards[k].querySelector('.sc-error:not([hidden])');
      links[k].classList.toggle('has-bad', bad);
      links[k].querySelector('.sc-vh').textContent = bad ? ', needs fixing' : '';
    });
  }

  function counts() {
    SECTIONS.forEach(function (s) {
      if (!s.type || !links[s.key]) return;
      var n = model.items.filter(function (i) { return i.Type === s.type && !M.hiddenItem(i); }).length;
      links[s.key].querySelector('.sc-index-n').textContent = n ? String(n) : '';
    });
  }

  function setActive(key) {
    Object.keys(links).forEach(function (k) {
      var on = k === key;
      links[k].classList.toggle('is-on', on);
      links[k].setAttribute('aria-selected', on ? 'true' : 'false');
      links[k].tabIndex = on ? 0 : -1;
    });
    /* On a phone the index is a row that scrolls sideways: keep the current
     * section's link in it. Only the row moves, never the page. */
    var a = links[key], nav = a && a.parentNode;
    if (!nav || nav.scrollWidth <= nav.clientWidth) return;
    var left = a.offsetLeft - nav.offsetLeft, right = left + a.offsetWidth;
    if (left < nav.scrollLeft + 8) nav.scrollLeft = Math.max(0, left - 8);
    else if (right > nav.scrollLeft + nav.clientWidth - 8) nav.scrollLeft = right - nav.clientWidth + 8;
  }

  function card(s) {
    var c = el('section.sc-card', { id: 'sc-' + s.key, role: 'tabpanel', 'aria-labelledby': 'sc-h-' + s.key, hidden: s.key !== current },
      el('div.sc-card-head', null,
        el('div', null, el('h2.sc-card-title', { id: 'sc-h-' + s.key }, s.title), el('p.sc-card-sub', null, s.sub)),
        s.type ? el('button.sc-btn', { type: 'button', onclick: function () { addItem(s.type); } }, U.icon('plus', 'sc-ico-sm'), 'Add ' + s.noun) : null));
    var rows = s.type ? itemRows(s) : BUILD[s.key]();
    rows.forEach(function (r) { if (r) c.appendChild(r); });
    return c;
  }

  /* ---- rows --------------------------------------------------------------- */

  function row(label, field, o) {
    o = o || {};
    var lab = el(o.forId ? 'label.sc-label' : 'span.sc-label', { 'for': o.forId || null, id: o.labelId || null }, label, o.tags && o.tags.length ? el('span.sc-tags', null, o.tags) : null);
    return el('div.sc-row', { id: o.id || null }, lab, el('div.sc-field', null, field));
  }

  function help(text) { return text ? el('p.sc-help', null, text) : null; }

  function errorNode(key) {
    var n = el('p.sc-error', { id: 'sc-err-' + key, role: 'alert', hidden: !errors[key] }, errors[key] || '');
    return n;
  }

  function textInput(key, o) {
    o = o || {};
    var id = 'sc-f-' + key;
    var i = el('input.sc-input' + (o.mono ? '.is-mono' : '') + (o.short ? '.is-short' : ''), {
      type: 'text', id: id, value: model[key] || '', placeholder: o.placeholder || '', autocomplete: 'off', spellcheck: 'false',
      'aria-describedby': 'sc-err-' + key,
      oninput: function () { model[key] = i.value; if (errors[key]) check(key); if (o.onInput) o.onInput(i.value); changed(); },
      onblur: function () { check(key); }
    });
    if (errors[key]) i.classList.add('is-bad');
    return i;
  }

  function textRow(key, label, o) {
    o = o || {};
    var i = textInput(key, o);
    return row(label, [o.before ? el('div.sc-line', null, o.before, i) : i, errorNode(key), help(o.help)], { forId: i.id });
  }

  function switchButton(on, labelId, onToggle) {
    var sw = el('button.sc-switch', { type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-labelledby': labelId });
    var state = el('span.sc-switch-state', null, on ? 'On' : 'Off');
    sw.addEventListener('click', function () {
      if (sw.disabled) return;
      on = !on;
      sw.setAttribute('aria-checked', on ? 'true' : 'false');
      state.textContent = on ? 'On' : 'Off';
      onToggle(on);
    });
    return el('div.sc-switch-line', null, sw, state);
  }

  function selectButton(o) {
    return el('button.sc-select', { type: 'button', id: o.id || null, 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-labelledby': o.labelledby || null, onclick: o.onclick },
      o.icon ? U.icon(o.icon) : null,
      el('span.sc-select-name', null, o.name),
      o.tag ? el('span.sc-select-tag', null, o.tag) : null,
      el('span.sc-select-desc', null, o.desc || ''),
      U.icon('chevron', 'sc-chev'));
  }

  /* Overview and Requirements: the template's text in full, a section each. */
  function proseSection(key, label, empty) {
    var editing = false;
    var box = el('div.sc-prose-sec');
    function draw() {
      U.clear(box);
      if (editing) {
        var ta = el('textarea.sc-textarea', { rows: 10, 'aria-label': label, oninput: function () { model[key] = ta.value; changed(); } });
        ta.value = model[key] || '';
        box.appendChild(ta);
        box.appendChild(el('div.sc-prose-tools', null, el('button.sc-more', { type: 'button', onclick: function () { editing = false; draw(); } }, 'Done editing')));
        window.setTimeout(function () { ta.focus(); }, 0);
        return;
      }
      var text = String(model[key] || '').trim();
      var prose = text ? U.richText(text) : el('div', null, empty);
      prose.className = 'sc-prose' + (text ? '' : ' is-empty');
      box.appendChild(prose);
      if (view === 'advanced') box.appendChild(el('div.sc-prose-tools', null, el('button.sc-more', { type: 'button', onclick: function () { editing = true; draw(); } }, 'Edit text')));
    }
    draw();
    return [box];
  }

  var BUILD = {};

  BUILD.container = function () {
    var rows = [];
    var tpl = model.isAdd ? M.templates() : null;
    if (tpl) {
      var all = tpl.user.concat(tpl.dflt), cur = null;
      all.forEach(function (t) { if (t.value === tpl.selected) cur = t; });
      var b = selectButton({ id: 'sc-f-template', name: cur ? cur.name : 'Choose a template', tag: cur ? (/^user:/.test(cur.value) ? 'Your template' : 'Default template') : '',
        desc: cur ? '' : 'Or fill in the page yourself', onclick: function () { D.templates(b, tpl, pickTemplate, deleteTemplate); } });
      rows.push(row('Template', [b, help('Fills in the page. Search your templates by name.')], { forId: 'sc-f-template' }));
    }
    rows.push(textRow('name', 'Name', { help: 'Letters, digits, dots, dashes and underscores.', onInput: function (v) { titleNode.textContent = v || 'New container'; } }));
    rows.push(textRow('repository', 'Repository', { mono: true, placeholder: 'lscr.io/linuxserver/app', help: 'The image to run. Add :tag to pin a version.' }));
    if (view === 'advanced') {
      rows.push(textRow('registry', 'Registry URL', { mono: true, placeholder: 'https://hub.docker.com/r/…' }));
      var preview = el('span.sc-preview', { 'aria-hidden': 'true' });
      var drawPreview = function () {
        U.clear(preview);
        var url = U.httpUrl(model.icon) || (/^\/[^\s]*$/.test(model.icon) ? model.icon : '');
        if (!url) { preview.appendChild(U.icon('box')); return; }
        var img = new Image();
        img.alt = '';
        img.onerror = function () { U.clear(preview).appendChild(U.icon('box')); };
        img.src = url;
        preview.appendChild(img);
      };
      drawPreview();
      rows.push(textRow('icon', 'Icon URL', { mono: true, before: preview, placeholder: 'https://…/icon.png', onInput: drawPreview }));
      rows.push(textRow('webui', 'WebUI', { mono: true, placeholder: 'http://[IP]:[PORT:8080]/', help: '[IP] and [PORT:8080] are filled in from the Network and Ports sections.' }));
    }
    var shellId = U.uid('l');
    rows.push(row('Console shell', el('div.sc-line', null, el('div.sc-seg', { role: 'group', 'aria-labelledby': shellId },
      ['sh', 'bash'].map(function (v) {
        return el('button.sc-seg-btn', { type: 'button', 'aria-pressed': model.shell === v ? 'true' : 'false', onclick: function (e) {
          model.shell = v;
          Array.prototype.forEach.call(e.currentTarget.parentNode.children, function (b) { b.setAttribute('aria-pressed', b.textContent === v ? 'true' : 'false'); });
          changed();
        } }, v);
      }))), { labelId: shellId }));
    if (model.authoring) {
      rows.push(textRow('support', 'Support thread', { mono: true, placeholder: 'https://…' }));
      rows.push(textRow('project', 'Project page', { mono: true, placeholder: 'https://…' }));
      rows.push(textRow('readme', 'Read me', { mono: true, placeholder: 'https://…' }));
    }
    return rows;
  };

  BUILD.overview = function () { return proseSection('overview', 'Overview', 'No overview.'); };
  BUILD.requires = function () { return proseSection('requires', 'Requirements', 'None listed.'); };

  function isCustom(net) { return ['bridge', 'host', 'none', 'container'].indexOf(net) < 0; }

  BUILD.network = function () {
    var rows = [], net = M.network(model.network) || { name: model.network, desc: '', icon: 'network' };
    var nb = selectButton({ id: 'sc-f-network', icon: net.icon, name: net.name, tag: net.tag, desc: net.desc, onclick: function () {
      var all = M.networks();
      var item = function (n) { return { value: n.value, name: n.name, tag: n.tag, desc: n.desc, icon: n.icon }; };
      D.list(nb, [
        { group: 'Standard', items: all.filter(function (n) { return n.group === 'standard'; }).map(item) },
        { group: 'Custom networks', items: all.filter(function (n) { return n.group === 'custom'; }).map(item) }
      ], model.network, setNetwork, { label: 'Network type', minWidth: 420 });
    } });
    rows.push(row('Network type', nb, { forId: 'sc-f-network' }));

    if (model.network === 'container') {
      var cts = M.containers();
      var cb = selectButton({ id: 'sc-f-netcont', icon: 'box', name: model.netCont || 'Choose a container', desc: model.netCont ? 'Shares its network' : '', onclick: function () {
        D.list(cb, [{ items: cts.map(function (c) { return { value: c, name: c, icon: 'box' }; }) }], model.netCont, function (v) { model.netCont = v; refresh('network'); }, { label: 'Container network' });
      } });
      rows.push(row('Container network', [cb, errorNode('netCont'), help('The container whose network this one uses, such as a VPN container.')], { forId: 'sc-f-netcont' }));
    }
    if (isCustom(model.network)) {
      rows.push(textRow('myIP', 'Fixed IP address', { mono: true, placeholder: 'Automatic', help: 'Optional. Empty lets Docker pick one' + (net.subnet ? ' from ' + net.subnet : '') + '.' }));
    }
    if (M.has('contMyMAC') && (isCustom(model.network) || model.network === 'bridge')) {
      rows.push(textRow('myMAC', 'Fixed MAC address', { mono: true, placeholder: 'Automatic', help: 'Optional. Empty lets Docker make one up.' }));
    }
    if (M.has('contExtraNetworks[]')) rows.push(extraNetworksRow());
    if (tsCheck) rows.push(tailscaleRow());
    return rows;
  };

  function setNetwork(v) {
    model.network = v;
    if (!isCustom(v)) model.myIP = '';
    if (['host', 'none', 'container'].indexOf(v) >= 0) model.myMAC = '';
    if (v !== 'container') model.netCont = '';
    model.extraNetworks = model.extraNetworks.filter(function (n) { return n !== v; });
    if (tsCheck && /^(host|container)$/.test(v) && tsCheck.checked) {
      tsCheck.checked = false;
      if (window.showTailscale) window.showTailscale(tsCheck);
    }
    refresh('network');
    refresh('ports');
  }

  function extraNetworksRow() {
    var id = U.uid('l');
    var holder = el('div.sc-chips', { role: 'group', 'aria-labelledby': id });
    function draw() {
      U.clear(holder);
      model.extraNetworks.forEach(function (n) {
        holder.appendChild(el('span.sc-chip', null, n, el('button.sc-chip-x', { type: 'button', 'aria-label': 'Remove ' + n, onclick: function () {
          model.extraNetworks = model.extraNetworks.filter(function (x) { return x !== n; }); draw(); changed();
        } }, U.icon('x', 'sc-ico-sm'))));
      });
      var add = el('button.sc-chip-add', { type: 'button', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', onclick: function () {
        var options = M.networks().filter(function (n) { return n.group === 'custom' && n.value !== model.network && model.extraNetworks.indexOf(n.value) < 0; });
        D.list(add, [{ items: options.map(function (n) { return { value: n.value, name: n.name, tag: n.tag, desc: n.desc, icon: n.icon }; }) }], null, function (v) {
          model.extraNetworks.push(v); draw(); changed();
        }, { label: 'Add a network' });
      } }, U.icon('plus', 'sc-ico-sm'), 'Add network');
      holder.appendChild(add);
    }
    draw();
    return row('More networks', [holder, help('Joined after the container starts, as well as the network above.')], { labelId: id });
  }

  function tailscaleRow() {
    var id = U.uid('l');
    var allowed = !/^(host|container)$/.test(model.network);
    var line = switchButton(tsCheck.checked && allowed, id, function (on) {
      tsCheck.checked = on;
      if (window.showTailscale) window.showTailscale(tsCheck);
      tsBox.hidden = !on;
      changed();
    });
    if (!allowed) line.querySelector('.sc-switch').disabled = true;
    tsBox.hidden = !(tsCheck.checked && allowed);
    return row('Tailscale', [line, help(allowed ? 'Installs Tailscale in the container and adds it to your tailnet.' : 'Works with bridge and custom networks only.'), tsBox], { labelId: id });
  }

  /* Entries: paths, ports, variables, devices, labels. */
  function itemRows(s) {
    var all = model.items.filter(function (i) { return i.Type === s.type && !M.hiddenItem(i); });
    var shown = all.filter(function (i) { return view === 'advanced' || !M.advancedOnly(i); });
    var rows = shown.map(itemRow);
    var held = all.length - shown.length;
    if (!all.length) rows.push(el('div.sc-empty', null, 'No ' + s.many + ' yet.'));
    else if (held) rows.push(el('div.sc-empty', null, U.plural(held, 'more ' + s.noun, 'more ' + s.many) + ' in Advanced view.'));
    return rows;
  }

  function itemRow(it) {
    var id = 'sc-v-' + it.id, tags = [];
    if (it.Type === 'Path') tags.push(el('span.sc-tag', null, it.Target + ' · ' + (/^ro/.test(it.Mode) ? 'read only' : 'read/write')));
    if (it.Type === 'Port' && M.portsMapped(model.network)) tags.push(el('span.sc-tag', null, it.Target + '/' + (it.Mode || 'tcp')));
    if (it.Type === 'Port' && !M.portsMapped(model.network)) tags.push(el('span.sc-tag', null, (it.Mode || 'tcp').toUpperCase()));
    if ((it.Type === 'Variable' || it.Type === 'Label') && it.Target !== it.Name) tags.push(el('span.sc-tag', null, it.Target));
    if (it.Required === 'true') tags.push(el('span.sc-tag.is-req', null, 'Required'));

    var line = el('div.sc-line');
    var status = it.Type === 'Port' ? el('p.sc-help', { 'aria-live': 'polite' }) : null;
    var choices = M.choices(it);
    var input;
    if (choices) {
      if (choices.indexOf(it.Value) < 0 && it.Value) choices = [it.Value].concat(choices);
      input = selectButton({ id: id, labelledby: id + '-l', name: it.Value || 'Choose', desc: '', onclick: function () {
        D.list(input, [{ items: choices.map(function (c) { return { value: c, name: c, mono: true }; }) }], it.Value, function (v) {
          it.Value = v; input.querySelector('.sc-select-name').textContent = v; changed();
        }, { label: it.Name, minWidth: 260 });
      } });
      input.style.height = '40px';
      line.appendChild(input);
    } else {
      input = el('input.sc-input.is-mono' + (it.Type === 'Port' ? '.is-short' : ''), {
        type: it.Mask === 'true' ? 'password' : 'text', id: id, value: it.Value, autocomplete: it.Mask === 'true' ? 'new-password' : 'off', spellcheck: 'false',
        inputmode: it.Type === 'Port' ? 'numeric' : null, 'aria-describedby': 'sc-err-' + it.id,
        oninput: function () { it.Value = input.value; if (errors[it.id]) checkItem(it); if (status) portStatus(it, status); changed(); },
        onblur: function () { checkItem(it); }
      });
      if (errors[it.id]) input.classList.add('is-bad');
      line.appendChild(input);
      if (it.Type === 'Port') line.appendChild(el('span.sc-help.sc-grow', null, M.portsMapped(model.network) || model.network === 'host' ? 'on the server' : 'in the container'));
      if (it.Mask === 'true') {
        var eye = el('button.sc-iconbtn', { type: 'button', 'aria-label': 'Show ' + it.Name, onclick: function () {
          var shown = input.type === 'text';
          input.type = shown ? 'password' : 'text';
          eye.setAttribute('aria-label', (shown ? 'Show ' : 'Hide ') + it.Name);
          U.clear(eye).appendChild(U.icon(shown ? 'eye' : 'eyeoff'));
        } }, U.icon('eye'));
        line.appendChild(eye);
      }
    }
    if (it.Type === 'Path') {
      var browse = el('button.sc-iconbtn.is-boxed', { type: 'button', 'aria-label': 'Browse folders for ' + it.Name, 'aria-expanded': 'false', onclick: function () {
        D.browse(browse, it.Value, function (p) { it.Value = p; input.value = p; checkItem(it); changed(); }, { home: '/mnt/user/', alignTo: line });
      } }, U.icon('folder'));
      line.appendChild(browse);
    }
    if (it.Type === 'Device') {
      var pick = el('button.sc-iconbtn.is-boxed', { type: 'button', 'aria-label': 'Choose a device for ' + it.Name, 'aria-expanded': 'false', onclick: function () {
        D.devices(pick, it.Value, function (p) { it.Value = p; it.Target = p; input.value = p; checkItem(it); changed(); }, { alignTo: line });
      } }, U.icon('chevron'));
      line.appendChild(pick);
    }
    if (view === 'advanced' || !M.buttonsHidden(it)) {
      line.appendChild(el('button.sc-iconbtn', { type: 'button', 'aria-label': 'Edit ' + it.Name, onclick: function () { editItem(it); } }, U.icon('pencil')));
      line.appendChild(el('button.sc-iconbtn', { type: 'button', 'aria-label': 'Remove ' + it.Name, onclick: function () { removeItem(it); } }, U.icon('trash')));
    }

    var field = [line, el('p.sc-error', { id: 'sc-err-' + it.id, role: 'alert', hidden: !errors[it.id] }, errors[it.id] || '')];
    if (status) { portStatus(it, status); field.push(status); }
    if (it.Description) {
      var d = el('p.sc-help.is-clamped', null, it.Description);
      var more = el('button.sc-more', { type: 'button', hidden: true, onclick: function () {
        var c = d.classList.toggle('is-clamped');
        more.textContent = c ? 'More' : 'Less';
      } }, 'More');
      window.requestAnimationFrame(function () { more.hidden = d.scrollHeight <= d.clientHeight + 2; });
      field.push(d, more);
    }
    return row(it.Name, field, { forId: choices ? null : id, labelId: choices ? id + '-l' : null, tags: tags, id: 'sc-row-' + it.id });
  }

  function portStatus(it, node) {
    U.clear(node);
    node.className = 'sc-help';
    var v = String(it.Value || '').trim();
    if (!/^\d+$/.test(v)) return;
    if (model.network === 'none') { node.textContent = 'No network: this port does nothing.'; return; }
    if (!M.portsMapped(model.network) && model.network !== 'host') {
      node.textContent = 'On ' + model.network + ' the container answers on its own address' + (model.myIP ? ', ' + model.myIP + ':' + v : '') + '.';
      return;
    }
    var who = M.portUser(v, model.name);
    if (who) { node.className = 'sc-ok is-warn'; node.appendChild(U.icon('warn', 'sc-ico-sm')); node.appendChild(document.createTextNode('Port ' + v + ' is already used by ' + who + ' on the server.')); }
    else if (model.network === 'host') node.textContent = 'Host networking: the app uses this port on the server directly.';
  }

  function addItem(type) {
    D.item({ model: model, item: null, type: type, onSave: function (it) {
      model.items.push(it);
      refresh(type);
      focusRow(it);
    } });
  }

  function editItem(it) {
    D.item({ model: model, item: it, type: it.Type,
      onSave: function (n) {
        model.items = model.items.map(function (x) { return x.id === it.id ? n : x; });
        delete errors[it.id];
        refresh(it.Type);
        focusRow(n);
      },
      onRemove: function () { removeItem(it); } });
  }

  function removeItem(it) {
    model.items = model.items.filter(function (x) { return x.id !== it.id; });
    delete errors[it.id];
    refresh(it.Type);
    var s = section(it.Type);
    var btn = cards[s.key].querySelector('.sc-card-head .sc-btn');
    if (btn) btn.focus();
  }

  function focusRow(it) {
    var r = document.getElementById('sc-row-' + it.id);
    if (!r) return;
    r.scrollIntoView({ block: 'nearest' });
    var f = r.querySelector('input, .sc-select');
    if (f) f.focus();
  }

  BUILD.resources = function () {
    var rows = [], pid = U.uid('l');
    var privNote = model.privileged ? el('div.sc-note.is-warn', null, U.icon('warn'), el('span', null, 'The container can reach every device and the kernel.')) : null;
    rows.push(row('Privileged', [switchButton(model.privileged, pid, function (on) { model.privileged = on; refresh('resources'); }),
      privNote || help('Full access to every device and the kernel. Add only the capabilities the app needs instead, unless its docs ask for this.')], { labelId: pid }));
    if (view === 'advanced') {
      rows.push(capsRow());
      var cpu = cpuRow();
      if (cpu) rows.push(cpu);
      if (M.has('contMemory')) rows.push(textRow('memory', 'Memory limit', { mono: true, short: true, placeholder: 'No limit', help: 'Such as 512m or 2g. Empty: no limit.' }));
      var ex = el('input.sc-input.is-mono', { type: 'text', id: 'sc-f-extra', value: model.extra.rest, placeholder: 'None', autocomplete: 'off', spellcheck: 'false',
        oninput: function () { model.extra.rest = ex.value; model.extra.dirty = true; changed(); } });
      rows.push(row('Extra parameters', [ex, help('Anything else for docker run. Capabilities are kept above, not here.')], { forId: 'sc-f-extra' }));
      rows.push(textRow('postArgs', 'Post arguments', { mono: true, placeholder: 'None', help: 'Passed to the app itself, after the image name.' }));
    }
    return rows;
  };

  function capsRow() {
    var id = U.uid('l');
    var holder = el('div.sc-chips', { role: 'group', 'aria-labelledby': id });
    var x = model.extra;
    /* One Add button for the row's life: the list stays anchored to it while
     * picks redraw the chips, and tapping it again closes the list. */
    var add = el('button.sc-chip-add', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': 'Add capability', onclick: function () {
      D.capabilities(add, x, function () { draw(); changed(); });
    } }, U.icon('plus', 'sc-ico-sm'), 'Add capability');
    function draw() {
      var focus = document.activeElement && holder.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
      U.clear(holder);
      x.add.forEach(function (c) {
        holder.appendChild(el('span.sc-chip', { title: (M.capInfo(c) || {}).desc || '' }, c, el('button.sc-chip-x', { type: 'button', 'aria-label': 'Remove ' + c, onclick: function () {
          x.add = x.add.filter(function (n) { return n !== c; }); x.dirty = true; draw(); changed();
        } }, U.icon('x', 'sc-ico-sm'))));
      });
      x.drop.forEach(function (c) {
        holder.appendChild(el('span.sc-chip.is-drop', { title: 'Dropped: ' + ((M.capInfo(c) || {}).desc || '') }, 'without ' + c, el('button.sc-chip-x', { type: 'button', 'aria-label': 'Allow ' + c + ' again', onclick: function () {
          x.drop = x.drop.filter(function (n) { return n !== c; }); x.dirty = true; draw(); changed();
        } }, U.icon('x', 'sc-ico-sm'))));
      });
      holder.appendChild(add);
      if (focus) { var f = holder.querySelector('[aria-label="' + focus + '"]'); if (f) f.focus(); else add.focus(); }
    }
    draw();
    return row('Capabilities', [holder, model.privileged ? help('Privileged already allows all of these.') : help('Single permissions on top of Docker\'s defaults. Saved as --cap-add in the extra parameters.')], { labelId: id });
  }

  function cpuRow() {
    var topo = M.cpuTopology();
    if (!topo.length) return null;
    var id = U.uid('l');
    var field = el('div.sc-field');
    var total = topo.reduce(function (n, c) { return n + c.threads.length; }, 0);
    function toggle(threads) {
      return function (e) {
        var label = e.currentTarget.getAttribute('aria-label');
        var all = threads.every(function (t) { return model.cpus.indexOf(t) >= 0; });
        model.cpus = model.cpus.filter(function (t) { return threads.indexOf(t) < 0; });
        if (!all) model.cpus = model.cpus.concat(threads);
        draw();
        var again = field.querySelector('[aria-label="' + label + '"]');
        if (again) again.focus();
        changed();
      };
    }
    function draw() {
      U.clear(field);
      var picked = model.cpus;
      var used = topo.filter(function (c) { return c.threads.some(function (t) { return picked.indexOf(t) >= 0; }); }).map(function (c) { return String(c.index); });
      field.appendChild(el('div.sc-cpu-head', null,
        el('span.sc-cpu-sum', { 'aria-live': 'polite' }, el('b', null, picked.length ? 'Pinned to ' + picked.length + ' of ' + total + ' threads' : 'No pinning'),
          picked.length ? ' · ' + (used.length > 1 ? 'cores ' : 'core ') + U.list(used) : ' · may use all ' + total + ' threads'),
        picked.length ? el('button.sc-btn.sc-btn-ghost.sc-btn-sm', { type: 'button', onclick: function () { model.cpus = []; draw(); changed(); } }, 'Use all CPUs') : null));
      field.appendChild(el('div.sc-cpu-grid', { role: 'group', 'aria-labelledby': id }, topo.map(function (c) {
        var on = c.threads.some(function (t) { return picked.indexOf(t) >= 0; });
        return el('div.sc-core' + (on ? '.is-on' : ''), null,
          c.threads.length > 1 ? el('button.sc-core-name', { type: 'button', 'aria-label': 'Both threads of core ' + c.index, onclick: toggle(c.threads) }, 'Core ' + c.index) : el('span.sc-core-name', null, 'Core ' + c.index),
          el('div.sc-threads', null, c.threads.map(function (t) {
            return el('button.sc-thread', { type: 'button', 'aria-pressed': picked.indexOf(t) >= 0 ? 'true' : 'false', 'aria-label': 'Thread ' + t, onclick: toggle([t]) }, t);
          })));
      })));
      field.appendChild(help(topo[0].threads.length > 1 ? 'Each core runs two threads. Pick a core\'s name for both; none picked lets the container use every CPU.' : 'None picked lets the container use every CPU.'));
    }
    draw();
    return el('div.sc-row', null, el('span.sc-label', { id: id }, 'CPU pinning'), field);
  }

  /* ---- footer, checks, Apply ---------------------------------------------- */

  function foot() {
    noteNode = el('p.sc-foot-note', { 'aria-live': 'polite' });
    var buttons = [];
    if (model.authoring) buttons.push(el('button.sc-btn.sc-btn-lg', { type: 'button', onclick: function () { apply(true); } }, 'Save template'));
    buttons.push(el('button.sc-btn.sc-btn-lg', { type: 'button', onclick: leave }, 'Done'));
    buttons.push(el('button.sc-btn.sc-btn-primary.sc-btn-lg', { type: 'button', id: 'sc-apply', onclick: function () { apply(false); } }, 'Apply'));
    return el('div.sc-foot', null, el('div.sc-foot-in', null, noteNode, buttons));
  }

  function changed() {
    if (!noteNode) return;
    markBad();
    var n = Object.keys(errors).length;
    window.formHasUnsavedChanges = dirty();
    U.clear(noteNode);
    if (n) { noteNode.appendChild(el('b', { style: { color: 'var(--danger-fg)' } }, U.plural(n, 'field needs', 'fields need') + ' fixing')); noteNode.appendChild(document.createTextNode(' before Apply.')); return; }
    if (dirty()) { noteNode.appendChild(el('b', null, 'Not applied yet. ')); }
    noteNode.appendChild(document.createTextNode(model.isAdd ? 'Apply creates the container with these settings.' : 'Apply recreates the container with these settings. Data in its paths is kept.'));
  }

  var CHECKS = {
    name: function (v) { return !v.trim() ? 'Give the container a name.' : /^[a-zA-Z0-9][a-zA-Z0-9_.-]+$/.test(v.trim()) ? '' : 'Use letters, digits, dots, dashes and underscores, starting with a letter or digit, at least two.'; },
    repository: function (v) { return !v.trim() ? 'Give the image to run.' : /\s/.test(v.trim()) ? 'An image name has no spaces.' : ''; },
    myMAC: function (v) { return !v.trim() || /^(([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}|[0-9A-Fa-f]{12})$/.test(v.trim()) ? '' : 'A MAC address looks like 02:42:ac:11:00:02.'; },
    memory: function (v) { return !v.trim() || /^[0-9]+[bkmgBKMG]?$/.test(v.trim()) ? '' : 'A number, optionally followed by b, k, m or g, such as 512m.'; },
    myIP: function (v) { return !v.trim() || /^[0-9.]+$|:/.test(v.trim()) ? '' : 'An IP address looks like 10.0.0.40.'; }
  };

  function showError(key, msg, inputId) {
    if (msg) errors[key] = msg; else delete errors[key];
    var n = document.getElementById('sc-err-' + key);
    if (n) { n.textContent = msg || ''; n.hidden = !msg; }
    var i = document.getElementById(inputId || 'sc-f-' + key);
    if (i) i.classList.toggle('is-bad', !!msg);
    changed();
  }

  function check(key) {
    if (!CHECKS[key]) return '';
    var msg = CHECKS[key](String(model[key] || ''));
    showError(key, msg);
    return msg;
  }

  function checkItem(it) {
    var v = String(it.Value || '').trim(), msg = '';
    if (it.Required === 'true' && !v) msg = 'Required: give it a value.';
    else if (it.Type === 'Port' && v && !(/^\d+$/.test(v) && +v > 0 && +v < 65536)) msg = 'A port is a number from 1 to 65535.';
    else if (it.Type === 'Device' && v && !/^\/dev\//.test(v)) msg = 'A device path starts with /dev/.';
    showError(it.id, msg, 'sc-v-' + it.id);
    return msg;
  }

  function validate() {
    var bad = [];
    ['name', 'repository', 'myMAC', 'memory', 'myIP'].forEach(function (k) { if (check(k)) bad.push('sc-f-' + k); });
    if (model.network === 'container' && !model.netCont) { showError('netCont', 'Choose the container whose network to use.', 'sc-f-netcont'); bad.push('sc-f-netcont'); }
    else showError('netCont', '', 'sc-f-netcont');
    model.items.forEach(function (it) {
      if (checkItem(it)) {
        if (view === 'basic' && M.advancedOnly(it)) setView('advanced');
        bad.push('sc-v-' + it.id);
      }
    });
    return bad;
  }

  function apply(dry) {
    var bad = validate();
    if (bad.length) {
      var first = document.getElementById(bad[0]);
      var sec = first && first.closest('.sc-card');
      if (sec) show(sec.id.slice(3));
      if (first) { first.scrollIntoView({ block: 'center' }); first.focus(); }
      return;
    }
    var form = M.form();
    M.write(model);
    var dryInput = form.querySelector('input[name="dryRun"][type="hidden"]');
    if (dry && !dryInput) form.appendChild(el('input', { type: 'hidden', name: 'dryRun', value: 'true' }));
    if (!dry && dryInput) dryInput.remove();
    submitting = true;
    window.formHasUnsavedChanges = false;
    if (form.requestSubmit) form.requestSubmit(); else if (!form.onsubmit || form.onsubmit() !== false) form.submit();
    /* A field of Unraid's own that the browser refuses (a pattern this page
     * does not know) stops the submit without a word, since the field is
     * hidden. Say which one. */
    window.setTimeout(function () {
      if (form.checkValidity()) return;
      submitting = false;
      var badField = form.querySelector(':invalid');
      noteNode.textContent = 'Unraid did not accept ' + (badField && badField.name ? badField.name : 'a field') + '. Check its value in the sections.';
    }, 400);
  }

  function leave() {
    if (!dirty()) { window.done(); return; }
    D.confirm({ title: 'Leave without applying?', text: 'Your changes to ' + (model.name || 'this container') + ' are not saved.', ok: 'Leave', danger: true })
      .then(function (yes) { if (yes) { submitting = true; window.done(); } });
  }

  /* Add container: pick or delete a template the way Unraid's own controls do. */
  function pickTemplate(t) {
    var go = function () {
      submitting = true;
      if (!t) { location.href = location.pathname; return; }
      var f = document.getElementById('formTemplate');
      document.getElementById('xmlTemplate').value = t.value;
      f.submit();
    };
    if (!dirty()) return go();
    D.confirm({ title: 'Load ' + (t ? t.name : 'a blank page') + '?', text: 'What you changed on this page is replaced.', ok: 'Load' }).then(function (y) { if (y) go(); });
  }

  function deleteTemplate(t) {
    D.confirm({ title: 'Delete the ' + t.name + ' template?', text: 'The template file is removed from the flash drive. A container made from it keeps running.', ok: 'Delete', danger: true })
      .then(function (y) {
        if (!y) return;
        submitting = true;
        document.getElementById('rmTemplate').value = t.path;
        document.getElementById('formTemplate1').submit();
      });
  }

  /* After Unraid's own ready handlers, which fill its form from the template. */
  if (window.jQuery) window.jQuery(function () { window.setTimeout(boot, 0); });
  else document.addEventListener('DOMContentLoaded', function () { window.setTimeout(boot, 0); });
})(window.SimpleContainers = window.SimpleContainers || {});
