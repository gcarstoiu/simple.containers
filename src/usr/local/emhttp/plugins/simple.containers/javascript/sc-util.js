/* simple.containers - shared helpers: DOM building, icons, small text tools.
 * Copyright (C) 2026  gcarstoiu
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2, as published
 * by the Free Software Foundation.
 */
(function (SC) {
  'use strict';

  var U = SC.U = {};

  /* Set as attributes even where the element has a property of the name:
   * the property would take a string 'false' as true, or is read-only. */
  var ATTR_ONLY = { list: 1, form: 1, spellcheck: 1, autocomplete: 1, autocapitalize: 1, role: 1, inputmode: 1 };

  /* el('div.a.b', {attrs, on*: handler}, children...) - children may be
   * strings, nodes, arrays or null. Attributes set as properties when the
   * element has them (value, checked, disabled), otherwise as attributes. */
  U.el = function (spec, attrs) {
    var m = /^([a-z0-9-]+)?((?:\.[A-Za-z0-9_-]+)*)$/.exec(spec) || [];
    var node = document.createElement(m[1] || 'div');
    if (m[2]) node.className = m[2].slice(1).split('.').join(' ');
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs && (attrs.nodeType || typeof attrs !== 'object' || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on' && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'class') node.className += (node.className ? ' ' : '') + v;
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (p) { node.style.setProperty(p, v[p]); });
      else if (k === 'text') node.textContent = v;
      else if (k in node && !ATTR_ONLY[k] && typeof node[k] !== 'function' && k.indexOf('-') < 0) node[k] = v;
      else node.setAttribute(k, v === true ? '' : v);
    });
    U.append(node, kids);
    return node;
  };

  U.append = function (node, kids) {
    (kids || []).forEach(function add(k) {
      if (k === null || k === undefined || k === false) return;
      if (Array.isArray(k)) return k.forEach(add);
      node.appendChild(k.nodeType ? k : document.createTextNode(String(k)));
    });
    return node;
  };

  U.clear = function (node) { while (node.firstChild) node.removeChild(node.firstChild); return node; };

  U.uid = (function () { var n = 0; return function (p) { n += 1; return (p || 'sc') + '-' + n; }; })();

  /* ---- icons: 24-unit stroke paths, drawn with currentColor ---- */
  var PATHS = {
    house: 'M3.5 10.5L12 3.5l8.5 7|M5.5 9.8v9.2a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.8|M9.8 20.5v-5.2h4.4v5.2',
    globe: 'C12 12 8.5|M3.5 12h17|M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5z',
    help: 'C12 12 8.5|M9.7 9.6a2.4 2.4 0 0 1 4.6 1c0 1.6-2.3 2.1-2.3 3.6|M12 17.2v.1',
    doc: 'M6.5 3.5h7.5l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z|M13.5 3.5V8.5h5M8.5 12.5h7M8.5 16h5',
    plus: 'M12 5v14M5 12h14',
    pencil: 'M15.4 4.6l4 4L8.6 19.4H4.6v-4z|M13 7l4 4',
    trash: 'M4.5 7h15|M9.5 7V4.5h5V7|M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-12.5',
    folder: 'M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z',
    chevron: 'M6.5 9.5l5.5 5.5 5.5-5.5',
    right: 'M9.5 6.5l5.5 5.5-5.5 5.5',
    up: 'M12 19V5M6 11l6-6 6 6',
    arrow: 'M5 12h14M13.5 6.5L19 12l-5.5 5.5',
    x: 'M7 7l10 10M17 7L7 17',
    check: 'M5 12.5l4.5 4.5L19 7.5',
    search: 'C11 11 6.5|M16 16l4.5 4.5',
    network: 'R9 3.5 6 5|R3.5 15.5 6 5|R14.5 15.5 6 5|M12 8.5v3.5M6.5 15.5V12h11v3.5',
    server: 'R4 4.5 16 6|R4 13.5 16 6|M7.5 7.5h.1M7.5 16.5h.1',
    box: 'M12 3.5l8 4.5v8l-8 4.5-8-4.5V8z|M4 8l8 4.5L20 8M12 12.5v8',
    none: 'C12 12 8.5|M6 18L18 6',
    lock: 'R5 10.5 14 10|M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5',
    usb: 'M9 3.5h6v5H9z|M7.5 8.5h9v6.5a4.5 4.5 0 0 1-9 0z|M12 19.5v1',
    gpu: 'R3.5 6.5 17 11|M7 17.5v2M17 17.5v2M8 10.5h3v3H8z',
    chip: 'R7 7 10 10|M10 7V4M14 7V4M10 20v-3M14 20v-3M7 10H4M7 14H4M20 10h-3M20 14h-3',
    info: 'C12 12 8.5|M12 11v5.5|M12 7.8v.1',
    warn: 'M12 4l9 16H3z|M12 10v4.5|M12 17.4v.1',
    eye: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z|C12 12 3',
    eyeoff: 'M3.5 3.5l17 17|M10.2 6a9.7 9.7 0 0 1 1.8-.2c6 0 9.5 6.2 9.5 6.2a16 16 0 0 1-2.7 3.4|M6.4 7.3C3.9 9 2.5 12 2.5 12s3.5 6.2 9.5 6.2c1.6 0 3-.4 4.2-1',
    out: 'M8.5 15.5l7-7|M10 8.5h5.5V14',
    shield: 'M12 3.5l7 2.5v5.5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z',
    tag: 'M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9z|C8 8 1.2',
    sliders: 'M5 6h8M17 6h2M5 12h2M11 12h8M5 18h10M19 18h0|C15 6 2|C9 12 2|C17 18 2'
  };

  U.icon = function (name, cls) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'sc-ico' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    (PATHS[name] || '').split('|').forEach(function (d) {
      var n;
      if (d[0] === 'C') {
        var c = d.slice(1).split(' ');
        n = document.createElementNS(ns, 'circle');
        n.setAttribute('cx', c[0]); n.setAttribute('cy', c[1]); n.setAttribute('r', c[2]);
      } else if (d[0] === 'R') {
        var r = d.slice(1).split(' ');
        n = document.createElementNS(ns, 'rect');
        n.setAttribute('x', r[0]); n.setAttribute('y', r[1]); n.setAttribute('width', r[2]); n.setAttribute('height', r[3]); n.setAttribute('rx', '1.5');
      } else {
        n = document.createElementNS(ns, 'path');
        n.setAttribute('d', d);
      }
      svg.appendChild(n);
    });
    return svg;
  };

  /* ---- text ---- */
  U.httpUrl = function (s) {
    s = String(s || '').trim();
    return /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(s) ? s : '';
  };

  U.host = function (url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  };

  /* Template text (Overview, Requires) arrives with Unraid's own markup
   * convention, [b]..[/b] style brackets for tags, and is rendered by
   * Unraid with marked(). The same here, then reduced to a short list of
   * harmless tags and http(s) links, since template text comes from the
   * internet. */
  U.richText = function (text) {
    var src = String(text || '').replace(/\[/g, '<').replace(/\]/g, '>');
    var html = (window.marked ? window.marked(src) : src.replace(/\n/g, '<br>'));
    var doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
    var ALLOWED = { P: 1, BR: 1, A: 1, B: 1, STRONG: 1, I: 1, EM: 1, CODE: 1, UL: 1, OL: 1, LI: 1, SPAN: 1, PRE: 1 };
    function clean(node) {
      var out = document.createDocumentFragment();
      Array.prototype.forEach.call(node.childNodes, function (c) {
        if (c.nodeType === 3) { out.appendChild(document.createTextNode(c.textContent)); return; }
        if (c.nodeType !== 1) return;
        if (!ALLOWED[c.tagName]) { out.appendChild(clean(c)); return; }
        var n = document.createElement(c.tagName === 'B' ? 'strong' : c.tagName === 'I' ? 'em' : c.tagName.toLowerCase());
        if (c.tagName === 'A') {
          var href = U.httpUrl(c.getAttribute('href'));
          if (!href) { out.appendChild(clean(c)); return; }
          n.href = href; n.target = '_blank'; n.rel = 'noopener noreferrer';
        }
        n.appendChild(clean(c));
        out.appendChild(n);
      });
      return out;
    }
    var wrap = document.createElement('div');
    wrap.appendChild(clean(doc.body.firstChild));
    return wrap;
  };

  /* Split a docker argument string into tokens, keeping quoted parts whole,
   * and remember where each token sits so the rest can be put back as typed. */
  U.tokens = function (s) {
    var out = [], re = /(?:[^\s"']+|"[^"]*"|'[^']*')+/g, m;
    s = String(s || '');
    while ((m = re.exec(s))) out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
    return out;
  };

  U.tint = function (name) {
    var tints = ['teal', 'blue', 'violet', 'amber', 'green', 'rose', 'orange', 'slate'];
    var h = 0;
    String(name || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return tints[h % tints.length];
  };

  U.plural = function (n, one, many) { return n + ' ' + (n === 1 ? one : many); };

  U.list = function (items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  };

  U.store = {
    get: function (k) { try { return localStorage.getItem('simple.containers:' + k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem('simple.containers:' + k, v); } catch (e) {} }
  };
})(window.SimpleContainers = window.SimpleContainers || {});
