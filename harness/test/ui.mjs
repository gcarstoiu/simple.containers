/* simple.containers - UI tests against the local harness.
 *
 * Drives the plugin on Unraid's real Add/Update Container page (rendered by
 * the harness) with real clicks and keys, and checks what Apply hands to
 * Unraid's own save code: the template XML and the docker command.
 *
 *   ./harness/test/run.sh            everything, on every Unraid version
 *   ./harness/test/run.sh filter     only tests whose name contains "filter"
 *
 * NOT part of the plugin package. Never shipped.
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.HARNESS_URL || 'http://localhost:8090';
const CDP = process.env.CDP_URL || 'http://localhost:9223';
const TAG = process.env.UNRAID_TAG || '7.3.2';
const ONLY = process.argv[2] || '';
const SHOTS = join(HERE, 'shots', TAG);
mkdirSync(SHOTS, { recursive: true });

const TPL = '/app/harness/state/templates-user';
const HA = `/Docker/UpdateContainer?xmlTemplate=edit:${TPL}/my-home-assistant.xml`;
const JF = `/Docker/UpdateContainer?xmlTemplate=edit:${TPL}/my-jellyfin.xml`;
const MQ = `/Docker/UpdateContainer?xmlTemplate=edit:${TPL}/my-mosquitto.xml`;
const ADD = '/Docker/AddContainer';

let browser, page, errors = [];

function ok(cond, detail) { if (!cond) throw new Error(detail || 'assertion failed'); }
const settle = (ms = 250) => new Promise((r) => setTimeout(r, ms));
/* Whole page, or only the window when a dialog or list is open over it. */
const shot = (name, full = true) => page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: full });
const text = (sel) => page.$eval(sel, (n) => n.textContent.trim()).catch(() => null);
const count = (sel) => page.$$eval(sel, (n) => n.length);
const visible = (sel) => page.$eval(sel, (n) => !!(n.offsetWidth || n.offsetHeight || n.getClientRects().length)).catch(() => false);

async function reset() {
  await page.goto(`${BASE}/_reset`);
}

async function open(path, o = {}) {
  await page.goto(`${BASE}/_reset`);
  await page.evaluate((classic, v) => {
    try { localStorage.clear(); if (classic) localStorage.setItem('simple.containers:classic', 'true'); if (v) localStorage.setItem('simple.containers:view', v); } catch (e) {}
  }, !!o.classic, o.view || '');
  await page.goto(BASE + path + (o.theme ? (path.includes('?') ? '&' : '?') + 'theme=' + o.theme : ''), { waitUntil: 'networkidle0' });
  if (!o.classic) await page.waitForSelector('#sc-root .sc-card', { timeout: 8000 });
  await settle(150);
}

async function last() {
  const r = await page.evaluate(async (b) => (await fetch(b + '/_last')).json(), BASE);
  return r;
}

async function applyAndWait(sel = '#sc-apply') {
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 8000 }), page.click(sel)]);
  return last();
}

/* A click as a person makes it: first the element is scrolled to the middle
 * of the window, clear of the bars that stay on screen (Unraid's menu, the
 * index, the Apply bar), which puppeteer's own scrolling does not avoid. */
async function tap(sel) {
  await page.$eval(sel, (n) => n.scrollIntoView({ block: 'center', inline: 'nearest' }));
  await page.click(sel);
}

/* Open a section from the index, which works as tabs. */
async function tab(key) {
  await tap(`.sc-index-link[href="#sc-${key}"]`);
  await page.waitForFunction((k) => document.getElementById('sc-' + k) && !document.getElementById('sc-' + k).hidden, {}, key);
}

/* The page's own button for a section's "Add ..." */
async function clickAdd(section) {
  await tab(section);
  await tap(`#sc-${section} .sc-card-head .sc-btn`);
  await page.waitForSelector('.sc-dialog');
  await settle();
}

async function fill(sel, value) {
  await page.$eval(sel, (n) => { n.value = ''; });
  await page.type(sel, value);
}

/* A dialog field by its label text. */
async function dialogInput(label) {
  return page.evaluateHandle((l) => {
    const lab = [...document.querySelectorAll('.sc-dialog .sc-f-label')].find((n) => n.textContent.trim() === l);
    return lab && document.getElementById(lab.getAttribute('for'));
  }, label);
}

async function typeIn(label, value) {
  const h = await dialogInput(label);
  ok(h && (await h.evaluate((n) => !!n)), `no dialog field "${label}"`);
  await h.evaluate((n) => { n.value = ''; });
  await h.type(value);
}

async function clickText(sel, t) {
  const ok2 = await page.evaluate((s, x) => {
    const n = [...document.querySelectorAll(s)].find((e) => e.textContent.trim() === x);
    if (n) n.click();
    return !!n;
  }, sel, t);
  ok(ok2, `nothing matching ${sel} "${t}"`);
  await settle();
}

const strip = (xml) => (xml || '').replace(/<DateInstalled>.*?<\/DateInstalled>/, '');
const cfgs = (xml) => [...(xml || '').matchAll(/<Config ([^>]*)>([^<]*)<\/Config>/g)].map((m) => {
  const a = {}; for (const x of m[1].matchAll(/(\w+)="([^"]*)"/g)) a[x[1]] = x[2]; a.value = m[2]; return a;
});
const tag = (xml, t) => ((xml || '').match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [, ''])[1];

/* ------------------------------------------------------------------ */
const TESTS = [

  ['takes over Unraid\'s page and reads the template', async () => {
    await open(HA);
    ok(!(await visible('#canvas form > dl')), 'Unraid\'s form should be hidden');
    ok(await text('.sc-title') === 'home-assistant', 'title');
    const n = await page.$$eval('.sc-index-link', (l) => l.map((a) => a.textContent.trim()));
    ok(n.join('|') === 'Container|Overview|Network|Paths1|Ports1|Variables3|Devices1|Labels1|Resources', 'index: ' + n.join('|'));
    ok(await visible('#sc-container') && !(await visible('#sc-network')) && !(await visible('#sc-resources')), 'only Container shown');
    ok(await page.$eval('#sc-tab-container', (n) => n.getAttribute('aria-selected')) === 'true', 'Container tab selected');
    ok(await text('.sc-chip') === 'NET_ADMIN', 'capability chip');
    ok((await text('.sc-cpu-sum')).startsWith('Pinned to 4 of 16 threads'), 'cpu summary');
    ok((await text('#sc-f-network .sc-select-name')) === 'br0', 'network');
    ok(await page.$eval('#sc-f-extra', (n) => n.value) === '--hostname=homeassistant', 'extra params without caps');
    await shot('01-update');
  }],

  ['Apply with no changes saves what Unraid\'s own page saves', async () => {
    for (const path of [HA, JF, MQ]) {
      await open(path, { classic: true });
      const stock = await applyAndWait('#canvas form input[type=submit]');
      await open(path);
      const ours = await applyAndWait();
      ok(stock && ours, 'both applies recorded');
      ok(strip(ours.xml) === strip(stock.xml), `XML differs for ${path}:\n--- Unraid\n${strip(stock.xml)}\n--- plugin\n${strip(ours.xml)}`);
      ok(ours.cmd === stock.cmd, `command differs:\n${stock.cmd}\n${ours.cmd}`);
    }
  }],

  ['edits reach Unraid\'s save', async () => {
    await open(HA);
    // a variable value
    await tab('variables');
    await fill('#sc-variables input.sc-input', '1000');
    // pin core 0 as well (both threads)
    await tab('resources');
    await page.click('[aria-label="Both threads of core 0"]');
    // capabilities: drop NET_ADMIN, add SYS_NICE through the picker
    await page.click('[aria-label="Remove NET_ADMIN"]');
    await page.click('[aria-label="Add capability"]');
    await page.waitForSelector('.sc-pop');
    await clickText('.sc-pop .sc-opt-name', 'SYS_NICE');
    await page.keyboard.press('Escape');
    // network: bridge
    await tab('network');
    await page.click('#sc-f-network');
    await page.waitForSelector('.sc-pop');
    await clickText('.sc-pop .sc-opt-name', 'Bridge');
    ok(!(await page.$('#sc-f-myIP')), 'no fixed IP on bridge');
    const r = await applyAndWait();
    ok(tag(r.xml, 'Network') === 'bridge', 'network ' + tag(r.xml, 'Network'));
    ok(tag(r.xml, 'MyIP') === '', 'MyIP cleared');
    ok(tag(r.xml, 'ExtraParams') === '--hostname=homeassistant --cap-add=SYS_NICE', 'extra: ' + tag(r.xml, 'ExtraParams'));
    ok(tag(r.xml, 'CPUset') === '0,2,3,8,10,11', 'cpuset: ' + tag(r.xml, 'CPUset'));
    const puid = cfgs(r.xml).find((c) => c.Target === 'PUID');
    ok(puid && puid.value === '1000', 'PUID value');
    ok(cfgs(r.xml).length === 7, 'still 7 entries');
  }],

  ['adds a port through its dialog, and warns of a port in use', async () => {
    await open(JF);
    await clickAdd('ports');
    await typeIn('Name', 'Broker');
    await typeIn('On the server', '1883');
    await typeIn('In the container', '1883');
    await settle();
    const warn = await text('.sc-dialog .sc-ok');
    ok(/already used by mosquitto/.test(warn || ''), 'conflict warning: ' + warn);
    await shot('02-add-port-conflict', false);
    await typeIn('On the server', '1884');
    await settle();
    ok(/Free/.test(await text('.sc-dialog .sc-ok') || ''), 'free after change');
    await clickText('.sc-dialog .sc-seg-btn', 'UDP');
    await clickText('.sc-dialog-foot .sc-btn', 'Add port');
    ok(await count('.sc-dialog') === 0, 'dialog closed');
    const r = await applyAndWait();
    const p = cfgs(r.xml).find((c) => c.Name === 'Broker');
    ok(p && p.Type === 'Port' && p.Target === '1883' && p.value === '1884' && p.Mode === 'udp', 'port saved: ' + JSON.stringify(p));
  }],

  ['adds a path, choosing the folder in the browser', async () => {
    await open(HA);
    await clickAdd('paths');
    await typeIn('Name', 'Media');
    await page.click('.sc-dialog [aria-label="Browse folders"]');
    await page.waitForSelector('.sc-pop .sc-tree-row');
    await clickText('.sc-pop .sc-tree-row', 'media');
    await page.waitForFunction(() => /media/.test(document.querySelector('.sc-pop .sc-pop-foot code')?.textContent || ''));
    await shot('03-folder-browser', false);
    await clickText('.sc-pop .sc-btn', 'Use this folder');
    const v = await (await dialogInput('On the server')).evaluate((n) => n.value);
    ok(v === '/mnt/user/media', 'picked ' + v);
    await typeIn('In the container', '/media');
    await clickText('.sc-dialog .sc-seg-btn', 'Read only');
    await clickText('.sc-dialog .sc-seg-btn', 'Slave');
    await clickText('.sc-dialog-foot .sc-btn', 'Add path');
    const r = await applyAndWait();
    const p = cfgs(r.xml).find((c) => c.Name === 'Media');
    ok(p && p.Target === '/media' && p.value === '/mnt/user/media' && p.Mode === 'ro,slave', 'path saved: ' + JSON.stringify(p));
    ok(/-v '\/mnt\/user\/media':'\/media':'ro,slave'/.test(r.cmd), 'docker command: ' + r.cmd);
  }],

  ['picks a device from the list', async () => {
    await open(HA);
    await tab('devices');
    await page.click('[aria-label="Choose a device for Zigbee stick"]');
    await page.waitForSelector('.sc-pop .sc-opt');
    const groups = await page.$$eval('.sc-pop .sc-pop-group', (g) => g.map((n) => n.textContent));
    ok(groups.join('|') === 'USB serial|Graphics|Other', 'groups ' + groups.join('|'));
    await shot('04-device-list', false);
    await clickText('.sc-pop .sc-opt-name', 'Render node, for video transcoding');
    const r = await applyAndWait();
    const d = cfgs(r.xml).find((c) => c.Type === 'Device');
    ok(d.value === '/dev/dri/renderD128' && d.Target === '/dev/dri/renderD128', 'device ' + JSON.stringify(d));
  }],

  ['adds a masked variable and a label', async () => {
    await open(HA);
    await clickAdd('variables');
    await typeIn('Key', 'API_TOKEN');
    await typeIn('Value', 'abc123');
    await clickText('.sc-dialog .sc-opt-line b', 'Hide the value');
    await page.click('.sc-dialog .sc-opt-line .sc-switch');
    await shot('05-add-variable', false);
    await clickText('.sc-dialog-foot .sc-btn', 'Add variable');
    const t = await page.evaluate(() => [...document.querySelectorAll('#sc-variables input.sc-input')].pop().type);
    ok(t === 'password', 'masked on the page');
    await clickAdd('labels');
    await typeIn('Key', 'traefik.enable');
    await typeIn('Value', 'true');
    await clickText('.sc-dialog-foot .sc-btn', 'Add label');
    const r = await applyAndWait();
    const v = cfgs(r.xml).find((c) => c.Target === 'API_TOKEN');
    ok(v && v.Mask === 'true' && v.value === 'abc123' && v.Name === 'Host Key 4', 'variable ' + JSON.stringify(v));
    ok(/-e 'API_TOKEN'='abc123'/.test(r.cmd), 'env in command');
    ok(/-l 'traefik.enable'='true'/.test(r.cmd), 'label in command');
  }],

  ['edits and removes an entry from its dialog', async () => {
    await open(HA);
    await tab('ports');
    await page.click('[aria-label="Edit Web interface"]');
    await page.waitForSelector('.sc-dialog');
    ok(await text('.sc-dialog-title') === 'Edit port', 'edit title');
    await typeIn('Port', '8124');
    await clickText('.sc-dialog-foot .sc-btn', 'Save');
    ok(await page.$eval('#sc-ports input.sc-input', (n) => n.value) === '8124', 'value on the page');
    await tab('labels');
    await page.click('[aria-label="Edit Folder"]');
    await page.waitForSelector('.sc-dialog');
    await clickText('.sc-dialog-foot .sc-btn', 'Remove');
    ok(/No labels yet/.test(await text('#sc-labels') || ''), 'label removed');
    const r = await applyAndWait();
    ok(!cfgs(r.xml).some((c) => c.Type === 'Label'), 'no label saved');
    ok(cfgs(r.xml).find((c) => c.Type === 'Port').value === '8124', 'port saved');
  }],

  ['Basic view hides what Unraid keeps for Advanced, and is remembered', async () => {
    await open(HA);
    await clickText('.sc-head .sc-seg-btn', 'Basic');
    ok(!(await page.$('#sc-f-registry')), 'registry hidden');
    ok(/3 more variables in Advanced view/.test(await text('#sc-variables') || ''), 'variables held back');
    ok(!(await page.$('.sc-cpu-grid')), 'cpu pinning hidden');
    await page.reload({ waitUntil: 'networkidle0' });
    await page.waitForSelector('#sc-root .sc-card');
    ok(!(await page.$('#sc-f-registry')), 'still basic after reload');
    await shot('06-basic');
  }],

  ['will not Apply a bad name, and says why', async () => {
    await open(HA);
    await fill('#sc-f-name', 'x');
    await page.click('#sc-apply');
    await settle();
    ok(/at least two/.test(await text('#sc-err-name') || ''), 'name error');
    ok(/needs fixing/.test(await text('.sc-foot-note') || ''), 'footer says so');
    ok(page.url().includes('UpdateContainer'), 'still on the page');
    ok((await last()) === null, 'nothing applied');
  }],

  ['a problem in another section is marked, and Apply opens it', async () => {
    await open(HA);
    await tab('network');
    await fill('#sc-f-myIP', 'abc');
    await tab('ports');
    ok(await page.$eval('#sc-tab-network', (n) => n.classList.contains('has-bad')), 'Network tab marked');
    ok(/needs fixing/.test(await text('#sc-tab-network') || ''), 'mark has words for screen readers');
    await page.click('#sc-apply');
    await settle();
    ok(await visible('#sc-network') && await visible('#sc-err-myIP'), 'Apply opened Network at the problem');
    ok(await page.evaluate(() => document.activeElement.id) === 'sc-f-myIP', 'focus on the field');
    await page.$eval('#sc-f-myIP', (n) => { n.value = '10.0.0.40'; n.dispatchEvent(new Event('input')); n.blur(); });
    ok(!(await page.$eval('#sc-tab-network', (n) => n.classList.contains('has-bad'))), 'mark gone when fixed');
    ok((await last()) === null, 'nothing applied');
  }],

  ['asks before leaving with changes', async () => {
    await open(HA);
    await fill('#sc-f-repository', 'lscr.io/linuxserver/homeassistant:2026.12');
    await clickText('.sc-foot .sc-btn', 'Done');
    await page.waitForSelector('.sc-dialog');
    ok(await text('.sc-dialog-title') === 'Leave without applying?', 'confirm shown');
    await page.keyboard.press('Escape');
    ok(await count('.sc-dialog') === 0, 'closed on Escape');
    ok(page.url().includes('UpdateContainer'), 'stayed');
  }],

  ['switches to Unraid\'s page and back', async () => {
    await open(HA);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), clickText('.sc-head .sc-btn', 'Unraid\'s page')]);
    ok(await visible('#canvas form input[name=contName]'), 'Unraid\'s form shown');
    ok(await count('#sc-root .sc-card') === 0, 'no plugin page');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('.sc-return')]);
    await page.waitForSelector('#sc-root .sc-card');
  }],

  ['uses another container\'s network', async () => {
    await open(MQ);
    await tab('network');
    await page.click('#sc-f-network');
    await page.waitForSelector('.sc-pop');
    await clickText('.sc-pop .sc-opt-name', 'Container');
    await page.click('#sc-apply');
    await settle();
    ok(/Choose the container/.test(await text('#sc-err-netCont') || ''), 'asks for a container');
    await page.click('#sc-f-netcont');
    await page.waitForSelector('.sc-pop');
    await clickText('.sc-pop .sc-opt-name', 'gluetun');
    const r = await applyAndWait();
    ok(tag(r.xml, 'Network') === 'container:gluetun', 'network ' + tag(r.xml, 'Network'));
  }],

  ['adds a container from a template', async () => {
    await open(ADD);
    ok(await text('.sc-title') === 'New container', 'blank page');
    await page.click('#sc-f-template');
    await page.waitForSelector('.sc-pop .sc-tpl-row');
    const names = await page.$$eval('.sc-pop .sc-tpl-pick .sc-opt-name', (n) => n.map((x) => x.textContent));
    ok(names.includes('adguard-home') && names.includes('jellyfin'), 'templates listed: ' + names.join(','));
    await shot('07-template-picker', false);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), clickText('.sc-pop .sc-tpl-pick .sc-opt-name', 'adguard-home')]);
    await page.waitForSelector('#sc-root .sc-card');
    ok(await page.$eval('#sc-f-name', (n) => n.value) === 'adguard-home', 'template loaded');
    const r = await applyAndWait();
    ok(tag(r.xml, 'Name') === 'adguard-home' && cfgs(r.xml).length === 4, 'saved');
  }],

  ['keyboard: tabs and lists open, move and close with the keys', async () => {
    await open(HA);
    // the index is a tab list: arrows move between sections
    await page.focus('#sc-tab-container');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    ok(await page.evaluate(() => document.activeElement.id) === 'sc-tab-network', 'focus on the Network tab');
    ok(await visible('#sc-network') && !(await visible('#sc-container')), 'Network shown');
    await page.focus('#sc-f-network');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.sc-pop');
    await settle();
    ok(await page.evaluate(() => document.activeElement.closest('.sc-pop') !== null), 'focus moved into the list');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Escape');
    ok(await count('.sc-pop') === 0, 'closed');
    ok(await page.evaluate(() => document.activeElement.id) === 'sc-f-network', 'focus back on the control');
    // a list inside a dialog: the first Escape closes the list, the second the dialog
    await clickAdd('paths');
    await page.click('.sc-dialog [aria-label="Browse folders"]');
    await page.waitForSelector('.sc-pop .sc-tree-row');
    await page.keyboard.press('Escape');
    ok(await count('.sc-pop') === 0 && await count('.sc-dialog') === 1, 'list closed, dialog open');
    ok(await page.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'Browse folders', 'focus on Browse');
    await page.keyboard.press('Escape');
    ok(await count('.sc-dialog') === 0, 'dialog closed');
  }],

  ['looks right on a phone and in the light theme', async () => {
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    await open(HA);
    const dir = await page.$eval('.sc-index', (n) => getComputedStyle(n).flexDirection);
    ok(dir === 'row', 'index is a row on a phone');
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(wide, 'no sideways scroll');
    await shot('08-phone');
    await clickAdd('ports');
    const sheet = await page.$eval('.sc-dialog', (n) => n.getBoundingClientRect().bottom >= window.innerHeight - 1);
    ok(sheet, 'dialog is a bottom sheet');
    await shot('09-phone-dialog', false);
    await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
    await open(HA, { theme: 'white' });
    await shot('10-light');
  }],

  ['memory limit and more networks, where Unraid has them', async () => {
    await open(HA);
    await tab('resources');
    const has = await page.evaluate(() => !!document.querySelector('#canvas form [name="contMemory"]'));
    ok(!!(await page.$('#sc-f-memory')) === has, 'memory row only with Unraid\'s field');
    if (!has) return;
    await fill('#sc-f-memory', '2gb');
    await page.click('#sc-apply');
    await settle();
    ok(/512m/.test(await text('#sc-err-memory') || ''), 'bad memory value refused');
    await fill('#sc-f-memory', '2g');
    await tab('network');
    await page.click('[aria-label="Add network"]').catch(() => clickText('#sc-network .sc-chip-add', 'Add network'));
    await page.waitForSelector('.sc-pop');
    await page.evaluate(() => [...document.querySelectorAll('.sc-pop .sc-opt')].find((o) => o.querySelector('.sc-opt-name').firstChild.textContent === 'proxynet').click());
    const r = await applyAndWait();
    ok(tag(r.xml, 'Memory') === '2g', 'memory ' + tag(r.xml, 'Memory'));
    ok(tag(r.xml, 'ExtraNetworks') === 'proxynet', 'extra networks ' + tag(r.xml, 'ExtraNetworks'));
  }],

  ['section links stay on the page; outside links keep Unraid\'s warning', async () => {
    await open(HA);
    ok(await page.evaluate(() => typeof isValidURL === 'function'), 'Unraid\'s link handler not loaded');
    const warned = () => visible('.sweet-alert');
    await page.click('.sc-index-link[href="#sc-paths"]');
    await settle(500);
    ok(!(await warned()), 'a section link raised Unraid\'s external-link warning');
    ok(await visible('#sc-paths') && !(await visible('#sc-container')), 'section link did not open Paths');
    await page.click('.sc-linkchip');
    await settle(400);
    ok(await warned(), 'an outside link lost Unraid\'s warning');
    await page.click('.sweet-alert button.cancel');
    await settle(300);
  }],

  ['Overview and Requirements are sections of their own', async () => {
    await open(JF);
    const n = await page.$$eval('.sc-index-link', (l) => l.map((a) => a.textContent.trim()));
    ok(n.slice(0, 3).join('|') === 'Container|Overview|Requirements', 'index: ' + n.join('|'));
    ok(/free software media system/.test(await text('#sc-overview .sc-prose') || ''), 'overview text');
    ok(/hardware transcoding/.test(await text('#sc-requires .sc-prose') || ''), 'requirements text');
    ok(!(await page.$('#sc-container .sc-prose')), 'no text left in Container');
    await tab('requires');
    await clickText('#sc-requires .sc-more', 'Edit text');
    await fill('#sc-requires textarea', 'Needs a GPU.');
    const r = await applyAndWait();
    ok(tag(r.xml, 'Requires') === 'Needs a GPU.', 'requirements saved: ' + tag(r.xml, 'Requires'));
    await open(HA);
    ok(!(await page.$('#sc-requires')) && !(await page.$('.sc-index-link[href="#sc-requires"]')), 'no Requirements section without text');
  }],

  ['tapping a list\'s own button closes it', async () => {
    await open(HA);
    const closedBy = async (sel, what, pick) => {
      await tap(sel);
      await page.waitForSelector('.sc-pop');
      if (pick) { await clickText('.sc-pop .sc-opt-name', pick); await settle(); }
      await page.click(sel);
      await settle();
      ok(await count('.sc-pop') === 0, what + ' list still open');
      ok(await page.$eval(sel, (b) => b.getAttribute('aria-expanded')) === 'false', what + ' button still says open');
    };
    await tab('network');
    await closedBy('#sc-f-network', 'network');
    await tab('paths');
    await closedBy('#sc-paths .sc-iconbtn.is-boxed', 'folder');
    await tab('resources');
    await closedBy('#sc-resources [aria-label="Add capability"]', 'capabilities', 'SYS_NICE');
    ok((await page.$$eval('#sc-resources .sc-chip', (c) => c.map((x) => x.textContent))).some((t) => /SYS_NICE/.test(t)), 'pick kept');
  }],

  ['index and Apply bar stay in view, below Unraid\'s menu', async () => {
    await page.setViewport({ width: 1280, height: 600, deviceScaleFactor: 1 });
    await open(HA);
    await tab('resources');
    const menu = await page.$eval('#menu', (n) => n.getBoundingClientRect().height);
    ok(menu > 0, 'harness menu has no height');
    // part way: past the index's place, short of the page end (where the
    // Apply bar is back in its own place)
    const max = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    ok(max > 300, 'page too short to scroll: ' + max);
    await page.evaluate((y) => window.scrollTo(0, y), max - 120);
    await settle(300);
    const top = await page.$eval('.sc-index', (n) => n.getBoundingClientRect().top);
    ok(Math.abs(top - (menu + 12)) <= 2, `index at ${top}, menu ${menu} high`);
    const foot = await page.$eval('.sc-foot', (n) => [n.getBoundingClientRect().bottom, window.innerHeight]);
    ok(Math.abs(foot[0] - foot[1]) <= 2, 'Apply bar at ' + foot.join(' of '));

    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
    try {
      await open(HA);
      await tab('resources');
      await page.evaluate(() => window.scrollTo(0, 600));
      await settle(400);
      const t = await page.$eval('.sc-index', (n) => n.getBoundingClientRect().top);
      ok(t >= -1 && t <= 2, 'phone index at ' + t);
      // as a thumb does it: slide the index row to the link, then tap it
      await page.$eval('.sc-index-link[href="#sc-labels"]', (a) => { a.parentNode.scrollLeft = a.offsetLeft - a.parentNode.offsetLeft - 20; });
      await page.click('.sc-index-link[href="#sc-labels"]');
      await settle(400);
      const lay = await page.evaluate(() => {
        const nav = document.querySelector('.sc-index'), a = nav.querySelector('.is-on');
        const n = nav.getBoundingClientRect(), r = a.getBoundingClientRect(), c = document.getElementById('sc-labels').getBoundingClientRect();
        return { on: a.getAttribute('href'), seen: r.left >= n.left - 1 && r.right <= n.right + 1, card: c.top, shown: c.height > 0, below: n.bottom };
      });
      ok(lay.on === '#sc-labels' && lay.seen && lay.shown, 'current link in view: ' + JSON.stringify(lay));
      ok(lay.card >= lay.below - 1 && lay.card < 844 / 2, 'section starts under the index: ' + JSON.stringify(lay));
      await shot('12-phone-sticky', false);
    } finally {
      await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
    }
  }],

  ['Tailscale: Unraid\'s own rows, saved by Unraid', async () => {
    await open(HA);
    await tab('network');
    await page.evaluate(() => [...document.querySelectorAll('#sc-network .sc-row')].find((r) => /Tailscale/.test(r.textContent)).querySelector('.sc-switch').click());
    await settle();
    ok(await visible('#sc-root input[name="TShostname"]'), 'hostname field shown');
    await fill('#sc-root input[name="TShostname"]', 'ha');
    await shot('11-tailscale', false);
    const r = await applyAndWait();
    ok(tag(r.xml, 'TailscaleEnabled') === 'true' && tag(r.xml, 'TailscaleHostname') === 'ha', 'tailscale saved');
  }]
];

/* ------------------------------------------------------------------ */
browser = await puppeteer.connect({ browserURL: CDP });
page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1 });
page.on('pageerror', (e) => errors.push(e.message));
/* Leaving a page with changes raises the browser's own warning; accept it. */
page.on('dialog', (d) => d.accept().catch(() => {}));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });

let pass = 0, fail = 0;
for (const [name, fn] of TESTS) {
  if (ONLY && !name.includes(ONLY)) continue;
  errors = [];
  try {
    await fn();
    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
    pass += 1;
    console.log(`  ok    ${name}`);
  } catch (e) {
    fail += 1;
    console.log(`  FAIL  ${name}\n        ${String(e.message).split('\n').join('\n        ')}`);
    await shot('fail-' + name.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)).catch(() => {});
  }
}
await page.close();
await browser.disconnect();
console.log(`\n  ${TAG}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
