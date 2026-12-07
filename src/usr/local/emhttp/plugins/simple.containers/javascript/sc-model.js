/* simple.containers - the page's data: read from Unraid's page, written back
 * into Unraid's own form on Apply.
 * Copyright (C) 2026  gcarstoiu
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License version 2, as published
 * by the Free Software Foundation.
 *
 * Unraid's form stays the thing that is saved. Its field names are what
 * postToXML() (dynamix.docker.manager/include/Helpers.php) reads, which is
 * a far steadier contract than the page's markup, so writing back keeps to
 * them: the named contXxx fields, the CPU boxes prepareConfig() reads, and
 * one set of confXxx[] hidden inputs per entry.
 */
(function (SC) {
  'use strict';

  var U = SC.U, M = SC.Model = {};

  /* ---- capabilities ---------------------------------------------------- */

  /* All 41 Linux capabilities, with what each allows in a line. */
  M.CAPS = [
    ['NET_ADMIN', 'Change network settings, routes and the firewall. VPNs need it.', 1],
    ['SYS_ADMIN', 'Mount file systems and much more. Close to privileged.', 1],
    ['SYS_MODULE', 'Load kernel modules, such as WireGuard on older kernels.', 1],
    ['SYS_NICE', 'Raise process priority and choose which CPUs threads use.', 1],
    ['SYS_PTRACE', 'Inspect other processes, for debuggers and monitoring.', 1],
    ['IPC_LOCK', 'Keep memory from being swapped out.', 1],
    ['SYS_RAWIO', 'Direct access to I/O ports and raw devices.', 1],
    ['SYS_TIME', 'Set the server\'s clock.', 1],
    ['DAC_READ_SEARCH', 'Read any file and list any folder, whatever its permissions.', 0],
    ['NET_BROADCAST', 'Broadcast, and listen to multicast.', 0],
    ['LINUX_IMMUTABLE', 'Set the immutable and append-only file flags.', 0],
    ['IPC_OWNER', 'Skip permission checks on shared memory.', 0],
    ['SYS_PACCT', 'Turn process accounting on or off.', 0],
    ['SYS_BOOT', 'Restart the server.', 0],
    ['SYS_RESOURCE', 'Go over resource limits.', 0],
    ['SYS_TTY_CONFIG', 'Configure terminals.', 0],
    ['LEASE', 'Take leases on files.', 0],
    ['AUDIT_CONTROL', 'Configure kernel auditing.', 0],
    ['AUDIT_READ', 'Read the kernel audit log.', 0],
    ['MAC_OVERRIDE', 'Override mandatory access control.', 0],
    ['MAC_ADMIN', 'Configure mandatory access control.', 0],
    ['SYSLOG', 'Use the kernel log.', 0],
    ['WAKE_ALARM', 'Set alarms that wake the system.', 0],
    ['BLOCK_SUSPEND', 'Stop the system from suspending.', 0],
    ['PERFMON', 'Use performance monitoring.', 0],
    ['BPF', 'Load BPF programs.', 0],
    ['CHECKPOINT_RESTORE', 'Checkpoint and restore processes.', 0],
    /* Docker grants these unless dropped. */
    ['NET_RAW', 'Raw network packets, such as ping and network scans.', 2],
    ['MKNOD', 'Create device files.', 2],
    ['NET_BIND_SERVICE', 'Use ports below 1024.', 2],
    ['CHOWN', 'Change who owns a file.', 2],
    ['DAC_OVERRIDE', 'Skip file read, write and run permission checks.', 2],
    ['FOWNER', 'Act as the owner of any file.', 2],
    ['FSETID', 'Keep set-user-ID bits when changing a file.', 2],
    ['KILL', 'Send signals to any process.', 2],
    ['SETGID', 'Change group IDs.', 2],
    ['SETUID', 'Change user IDs.', 2],
    ['SETPCAP', 'Change process capabilities.', 2],
    ['SETFCAP', 'Set file capabilities.', 2],
    ['SYS_CHROOT', 'Change the root folder of a process.', 2],
    ['AUDIT_WRITE', 'Write to the kernel audit log.', 2]
  ].map(function (c) { return { name: c[0], desc: c[1], common: c[2] === 1, dflt: c[2] === 2 }; });

  M.capInfo = function (name) {
    for (var i = 0; i < M.CAPS.length; i++) if (M.CAPS[i].name === name) return M.CAPS[i];
    return null;
  };

  function capName(v) { return String(v || '').replace(/^["']|["']$/g, '').toUpperCase().replace(/^CAP_/, ''); }

  /* --cap-add/--cap-drop out of the extra parameters; the rest kept as typed. */
  M.parseExtra = function (s) {
    s = String(s || '');
    var toks = U.tokens(s), add = [], drop = [], cut = [];
    for (var i = 0; i < toks.length; i++) {
      var m = /^--cap-(add|drop)(?:=(.*))?$/.exec(toks[i].text);
      if (!m) continue;
      var start = toks[i].start, end = toks[i].end, value = m[2];
      if (value === undefined) {
        if (!toks[i + 1]) continue;
        value = toks[i + 1].text; end = toks[i + 1].end; i += 1;
      }
      var list = m[1] === 'add' ? add : drop;
      value.split(',').map(capName).filter(Boolean).forEach(function (c) { if (list.indexOf(c) < 0) list.push(c); });
      cut.push([start, end]);
    }
    var rest = '', at = 0;
    cut.forEach(function (r) { rest += s.slice(at, r[0]); at = r[1]; });
    rest += s.slice(at);
    return { add: add, drop: drop, rest: rest.replace(/\s+/g, ' ').trim(), original: s };
  };

  M.extraString = function (x) {
    if (!x.dirty) return x.original;
    var parts = [];
    if (x.rest.trim()) parts.push(x.rest.trim());
    x.add.forEach(function (c) { parts.push('--cap-add=' + c); });
    x.drop.forEach(function (c) { parts.push('--cap-drop=' + c); });
    return parts.join(' ');
  };

  /* ---- what Unraid put on the page -------------------------------------- */

  M.form = function () { return document.querySelector('#canvas form'); };

  function field(name) {
    var f = M.form();
    return f ? f.querySelector('[name="' + name + '"]') : null;
  }
  M.field = field;

  function val(name) { var e = field(name); return e ? e.value : ''; }

  M.has = function (name) { return !!field(name); };

  /* Network types, with what each means, from Unraid's own <select>. */
  M.networks = function () {
    var sel = field('contNetwork'), drivers = window.drivers || {}, subnets = window.subnet || {};
    if (!sel) return [];
    return Array.prototype.map.call(sel.options, function (o) {
      var v = o.value, text = o.textContent.trim(), n = { value: v, name: v, tag: '', desc: '', group: 'standard', icon: 'network' };
      var custom = /^Custom\s*:\s*(.*)$/i.exec(text);
      var label = custom ? custom[1].split(/\s+--\s+/) : [text];
      var note = label[1] || '', drv = drivers[v] || '', sn = subnets[v] || '';
      if (v === 'bridge') { n.name = 'Bridge'; n.desc = 'Docker\'s private network, reached through ports on the server.'; }
      else if (v === 'host') { n.name = 'Host'; n.icon = 'server'; n.desc = 'Shares the server\'s network. Its ports must be free there.'; }
      else if (v === 'container') { n.name = 'Container'; n.icon = 'box'; n.desc = 'Uses another container\'s network, such as a VPN container.'; }
      else if (v === 'none') { n.name = 'None'; n.icon = 'none'; n.desc = 'No network at all.'; }
      else {
        n.group = 'custom';
        var vlan = /\.(\d+)$/.exec(v);
        if (/^wg\d+$/.test(v)) { n.tag = 'WireGuard'; n.icon = 'lock'; }
        else if (/^wlan/.test(v)) n.tag = 'Wireless';
        else if (vlan) n.tag = 'VLAN ' + vlan[1];
        else n.tag = drv === 'bridge' ? 'Docker network' : 'Custom';
        if (drv === 'macvlan' || drv === 'ipvlan') n.desc = 'Its own address on your LAN' + (sn ? ', ' + sn : '') + '.';
        else if (drv === 'bridge') n.desc = 'Reaches other containers on it by name' + (sn ? ', ' + sn : '') + '.';
        else n.desc = sn ? 'Subnet ' + sn + '.' : '';
        if (note) n.desc = note + '. ' + n.desc;
      }
      n.driver = drv; n.subnet = sn;
      return n;
    });
  };

  M.network = function (value) {
    var all = M.networks();
    for (var i = 0; i < all.length; i++) if (all[i].value === value) return all[i];
    return null;
  };

  /* Ports reach the container through the server only on Docker's own
   * networks; a custom network gives it an address of its own, and host
   * networking has nothing to map. Unraid's dialog asks the same question. */
  M.portsMapped = function (network) {
    var d = (window.drivers || {})[network];
    return d === 'bridge';
  };

  /* Containers that can lend their network (Unraid's netCONT list). */
  M.containers = function () {
    var sel = field('netCONT');
    return sel ? Array.prototype.map.call(sel.options, function (o) { return o.value; }).filter(Boolean) : [];
  };

  /* Physical cores and their threads, from Unraid's CPU pinning boxes: a
   * "CPU:" row then an "HT:" row per block of 16, siblings in the same place. */
  M.cpuTopology = function () {
    var boxes = document.querySelectorAll('#canvas input[id^="box"]');
    if (!boxes.length) return [];
    var holder = boxes[0].closest('span') || boxes[0].parentNode.parentNode, blocks = [], cur = null, row = null;
    Array.prototype.forEach.call(holder.childNodes, function (n) {
      if (n.nodeName === 'HR' || !cur) { cur = { cpu: [], ht: [] }; blocks.push(cur); row = cur.cpu; if (n.nodeName === 'HR') return; }
      if (n.nodeType === 1 && n.classList.contains('cpu')) { row = /HT/i.test(n.textContent) ? cur.ht : cur.cpu; return; }
      if (n.nodeType === 1 && n.tagName === 'LABEL' && /^cpu\d+$/.test(n.id)) row.push(n.id.slice(3));
    });
    var cores = [];
    blocks.forEach(function (b) {
      b.cpu.forEach(function (t, i) { cores.push({ threads: b.ht[i] !== undefined ? [t, b.ht[i]] : [t] }); });
    });
    cores.forEach(function (c, i) { c.index = i; });
    return cores;
  };

  /* Ports other containers already take on the server, from Unraid's
   * Allocations list ("<span>mode</span><span>ip</span><span>ports</span>"). */
  M.allocations = function () {
    return (window.Allocations || []).map(function (a) {
      var spans = [], re = /<span>(.*?)<\/span>/g, m;
      while ((m = re.exec(a.Port || ''))) spans.push(m[1]);
      return { name: a.Name, mode: spans[0] || '', ip: spans[1] || '', ports: (spans[2] || '').split(/\s*,\s*/).filter(function (p) { return /^\d+$/.test(p); }) };
    });
  };

  M.serverIP = function () {
    var a = M.allocations();
    for (var i = 0; i < a.length; i++) if (a[i].mode === 'bridge' || a[i].mode === 'host') return a[i].ip;
    return '';
  };

  /* Who else uses this port on the server's address, if anyone. */
  M.portUser = function (port, self) {
    var ip = M.serverIP(), hit = null;
    M.allocations().forEach(function (a) {
      if (hit || a.name === self) return;
      if ((a.ip === ip || a.ip === '0.0.0.0') && a.ports.indexOf(String(port)) >= 0) hit = a.name;
    });
    return hit;
  };

  /* Templates for Add container, from Unraid's template <select>. */
  M.templates = function () {
    var sel = document.getElementById('TemplateSelect'), out = { user: [], dflt: [], selected: '' };
    if (!sel) return null;
    Array.prototype.forEach.call(sel.querySelectorAll('option'), function (o) {
      if (!o.value || o.disabled) return;
      var group = /^user:/.test(o.value) ? out.user : out.dflt;
      group.push({ value: o.value, name: o.textContent.trim(), path: o.value.replace(/^[a-z]+:/, '') });
      if (o.selected) out.selected = o.value;
    });
    return out;
  };

  /* Unraid's template authoring mode shows the Categories row. */
  M.authoring = function () {
    var cat = document.getElementById('catSelect');
    var row = cat && cat.closest('div');
    return !!(row && !row.classList.contains('noshow'));
  };

  /* ---- read --------------------------------------------------------------- */

  M.read = function () {
    var S = window.Settings || {};
    var net = val('contNetwork') || 'bridge';
    var priv = field('contPrivileged');
    var extraNets = field('contExtraNetworks[]');
    var m = {
      isAdd: SC.config.page === 'AddContainer',
      authoring: M.authoring(),
      name: val('contName'),
      repository: val('contRepository'),
      registry: val('contRegistry'),
      icon: val('contIcon'),
      webui: val('contWebUI'),
      shell: val('contShell') || 'sh',
      privileged: !!(priv && priv.checked),
      overview: val('contOverview'),
      requires: val('contRequires'),
      support: val('contSupport'),
      project: val('contProject'),
      readme: val('contReadMe'),
      network: net,
      netCont: val('netCONT'),
      myIP: val('contMyIP'),
      myMAC: val('contMyMAC'),
      extraNetworks: extraNets ? Array.prototype.filter.call(extraNets.options, function (o) { return o.selected; }).map(function (o) { return o.value; }) : [],
      memory: val('contMemory'),
      extra: M.parseExtra(val('contExtraParams')),
      postArgs: val('contPostArgs'),
      cpus: [],
      items: []
    };
    if (Array.isArray(S.Network) && S.Network[1]) m.netCont = S.Network[1];
    Array.prototype.forEach.call(document.querySelectorAll('#canvas input[id^="box"]'), function (b) {
      if (b.checked) m.cpus.push(b.id.slice(3));
    });
    (S.Config || []).forEach(function (c) {
      m.items.push(M.item(c));
    });
    return m;
  };

  M.item = function (c) {
    c = c || {};
    var it = {
      id: U.uid('item'),
      Type: c.Type || 'Variable', Name: c.Name || '', Target: c.Target || '', Default: c.Default || '',
      Mode: c.Mode || '', Description: c.Description || '', Display: c.Display || 'always',
      Required: c.Required || 'false', Mask: c.Mask || 'false', Value: c.Value === undefined ? '' : String(c.Value)
    };
    if (it.Type === 'Device') it.Target = it.Value;
    return it;
  };

  /* Display: always | always-hide | advanced | advanced-hide | hidden */
  M.advancedOnly = function (it) { return /^advanced/.test(it.Display); };
  M.buttonsHidden = function (it) { return /-hide$/.test(it.Display); };
  M.hiddenItem = function (it) { return it.Display === 'hidden'; };
  M.choices = function (it) {
    return it.Type === 'Variable' && String(it.Default).indexOf('|') >= 0 ? String(it.Default).split('|') : null;
  };

  /* Unraid's name for an entry left unnamed (makeName in CreateDocker.php). */
  M.defaultName = function (m, type) {
    var n = m.items.filter(function (i) { return i.Type === type; }).length + 1;
    return 'Host ' + type.replace('Variable', 'Key') + ' ' + n;
  };

  M.snapshot = function (m) {
    return JSON.stringify([m.name, m.repository, m.registry, m.icon, m.webui, m.shell, m.privileged, m.overview, m.requires,
      m.support, m.project, m.readme, m.network, m.netCont, m.myIP, m.myMAC, m.extraNetworks, m.memory,
      M.extraString(m.extra), m.postArgs, m.cpus.slice().sort(), m.items.map(function (i) {
        return [i.Type, i.Name, i.Target, i.Default, i.Mode, i.Description, i.Display, i.Required, i.Mask, i.Value];
      }), SC.Page && SC.Page.tailscaleState ? SC.Page.tailscaleState() : '']);
  };

  /* ---- write -------------------------------------------------------------- */

  function set(name, value) {
    var e = field(name);
    if (!e) return;
    if (e.tagName === 'SELECT' && value && !Array.prototype.some.call(e.options, function (o) { return o.value === value; })) {
      e.appendChild(new Option(value, value));
    }
    e.value = value;
  }

  function hidden(name, value) {
    var i = document.createElement('input');
    i.type = 'hidden'; i.name = name; i.value = value;
    return i;
  }

  M.write = function (m) {
    set('contName', m.name.trim());
    set('contRepository', m.repository.trim());
    set('contRegistry', m.registry.trim());
    set('contIcon', m.icon.trim());
    set('contWebUI', m.webui.trim());
    set('contShell', m.shell);
    var priv = field('contPrivileged');
    if (priv) priv.checked = !!m.privileged;
    set('contOverview', m.overview);
    set('contRequires', m.requires);
    if (m.authoring) { set('contSupport', m.support); set('contProject', m.project); set('contReadMe', m.readme); }
    set('contNetwork', m.network);
    set('netCONT', m.network === 'container' ? m.netCont : '');
    set('contMyIP', m.myIP.trim());
    set('contMyMAC', m.myMAC.trim());
    var extraNets = field('contExtraNetworks[]');
    if (extraNets) Array.prototype.forEach.call(extraNets.options, function (o) { o.selected = m.extraNetworks.indexOf(o.value) >= 0; });
    set('contMemory', m.memory.trim());
    set('contExtraParams', M.extraString(m.extra));
    set('contPostArgs', m.postArgs);

    /* prepareConfig() builds contCPUset from these boxes on submit. */
    Array.prototype.forEach.call(document.querySelectorAll('#canvas input[id^="box"]'), function (b) {
      b.checked = m.cpus.indexOf(b.id.slice(3)) >= 0;
    });

    /* One set of confXxx[] per entry, in place of the ones Unraid drew, and
     * in the same two places: entries shown only in Advanced view after the
     * rest, which is the order Unraid posts and saves them in. */
    var loc = document.getElementById('configLocation');
    var adv = document.getElementById('configLocationAdvanced') || loc;
    if (adv) U.clear(adv);
    if (loc) {
      U.clear(loc);
      m.items.forEach(function (it) {
        var d = document.createElement('div');
        d.className = 'sc-conf';
        var target = it.Type === 'Device' ? it.Value : it.Target;
        [['confName[]', it.Name], ['confTarget[]', target], ['confDefault[]', it.Default], ['confMode[]', it.Mode],
         ['confDescription[]', it.Description], ['confType[]', it.Type], ['confDisplay[]', it.Display],
         ['confRequired[]', it.Required], ['confMask[]', it.Mask], ['confValue[]', it.Value]].forEach(function (p) {
          d.appendChild(hidden(p[0], p[1]));
        });
        (M.advancedOnly(it) ? adv : loc).appendChild(d);
      });
    }
  };
})(window.SimpleContainers = window.SimpleContainers || {});
