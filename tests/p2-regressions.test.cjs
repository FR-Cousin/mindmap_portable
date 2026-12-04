'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Worker } = require('node:worker_threads');
const { KEY, mapKey, makePage, sharedStorage, settle } = require('./helpers/app-harness.cjs');

function graph() {
  return { version: 1, nodes: [
    { id: 'a', x: 0, y: 0, width: 210, text: 'Alpha' },
    { id: 'b', x: 300, y: 0, width: 210, text: 'Bravo' }
  ], edges: [] };
}

test('Schema rejects foreign JSON, unsupported versions and ambiguous or invalid graph data', () => {
  const { api } = makePage();
  const invalid = [null, [], {}, { invoice: 123 }, { ...graph(), version: 2 },
    { ...graph(), nodes: [null] }, { ...graph(), nodes: [[]] },
    { ...graph(), nodes: [{ id: '' }] }, { ...graph(), nodes: [{ id: 'a' }, { id: 'a' }] },
    { ...graph(), nodes: [{ id: 'a', x: 'invalid' }] },
    { ...graph(), nodes: [{ id: 'a', text: 'A', richText: [{ text: 'B' }] }] },
    { ...graph(), edges: [null] }, { ...graph(), edges: [{ id: '', source: 'a', target: 'b' }] },
    { ...graph(), edges: [{ id: 'e', source: 'a', target: 'missing' }] },
    { ...graph(), edges: [{ id: 'e', source: 'a', target: 'a' }] },
    { ...graph(), edges: [{ id: 'e', source: 'a', target: 'b' }, { id: 'e2', source: 'b', target: 'a' }] },
    { ...graph(), edges: [{ id: 'e', source: 'a', target: 'b' }, { id: 'e', source: 'b', target: 'a' }] }];
  for (const value of invalid) assert.throws(() => api.sanitizeImported(value), { name: 'Error' });
});

test('Legacy maps without a version preserve their graph and receive optional defaults', () => {
  const { api } = makePage();
  const legacy = { nodes: [{ id: 'old', text: 'Ancienne carte' }], edges: [] };
  const safe = api.sanitizeImported(legacy);
  assert.equal(safe.version, 1);
  assert.equal(safe.nodes[0].id, 'old');
  assert.equal(safe.nodes[0].text, 'Ancienne carte');
  assert.equal(safe.nodes[0].width, 210);
  assert.equal(legacy.nodes[0].width, undefined);
});

test('Rejected imports leave the displayed state, undo history and persisted save untouched', async () => {
  const raw = JSON.stringify(graph());
  const page = makePage(sharedStorage(raw)); await page.start();
  const original = page.api.state;
  for (const text of ['{broken', '{}', '[]', '{"version":9,"nodes":[],"edges":[]}']) {
    page.api.importJsonFile({ size: text.length }); page.readers.at(-1).complete(text);
    page.flushTimers();
    assert.equal(page.api.state, original);
    assert.equal(page.api.historyLength, 0);
    assert.equal(page.storage.getItem(KEY), raw);
    assert.match(page.messages.at(-1), /carte actuelle est conservée/);
  }
  await page.close();
});

test('Declining a large import preserves the current map and can avoid reading the file', () => {
  const page = makePage(); page.api.state = graph(); const original = page.api.state;
  page.window.confirm = () => false;
  page.api.importJsonFile({ size: 32 * 1024 * 1024 + 1 });
  assert.equal(page.readers.length, 0);
  const data = { nodes: Array.from({ length: 2001 }, (_, i) => ({ id: String(i) })), edges: [] };
  page.api.importJsonFile({ size: 100 }); page.readers.at(-1).complete(JSON.stringify(data));
  assert.equal(page.api.state, original);
  assert.equal(page.api.historyLength, 0);
  assert.match(page.messages.at(-1), /Ouverture annulée.*carte actuelle est conservée/);
});

test('A file read failure preserves the map and allows retrying the same file', () => {
  const page = makePage(); page.api.state = graph(); const original = page.api.state;
  const input = page.document.getElementById('importInput'); input.value = 'carte.mindmap.json';
  page.api.importJsonFile({ size: 100 }); page.readers[0].onerror();
  assert.equal(page.api.state, original); assert.equal(page.api.historyLength, 0);
  assert.equal(input.value, ''); assert.match(page.messages.at(-1), /Impossible de lire/);
});

test('Valid import is persisted as another map while its predecessor remains available', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const imported = { version: 1, nodes: [{ id: 'new', text: 'Import accepté' }], edges: [] };
  page.api.importJsonFile({ size: 100 }); page.readers[0].complete(JSON.stringify(imported)); page.flushTimers();
  const importedId = page.api.activeMapId;
  assert.notEqual(importedId, 'legacy');
  assert.equal(JSON.parse(page.storage.getItem(mapKey(importedId))).nodes[0].id, 'new');
  assert.equal(JSON.parse(page.storage.getItem(KEY)).nodes[0].id, 'a');
  page.api.undo(); page.flushTimers();
  assert.equal(page.api.state.nodes[0].id, 'new');
  page.api.openLibraryMap('legacy');
  assert.equal(page.api.state.nodes[0].id, 'a');
  assert.equal(JSON.parse(page.storage.getItem(KEY)).nodes[0].id, 'a');
  await page.close();
});

test('Deleting the connection source cancels linking and cannot create an orphan', () => {
  const page = makePage(); page.api.state = graph();
  page.api.select('a'); page.api.startConnectMode(); page.api.deleteSelection();
  assert.equal(page.api.connectMode, false);
  page.api.handleConnectClick('b');
  assert.equal(page.api.state.edges.length, 0);
  assert.equal(page.api.state.nodes.length, 1);
});

test('Connection creation validates both endpoints even when deletion bypasses the selection command', () => {
  const page = makePage(); page.api.state = graph();
  page.api.select('a'); page.api.startConnectMode(); page.api.state.nodes.shift();
  page.api.handleConnectClick('b'); assert.equal(page.api.state.edges.length, 0);
  page.api.select('b'); page.api.startConnectMode(); page.api.handleConnectClick('missing');
  assert.equal(page.api.state.edges.length, 0); assert.equal(page.api.connectMode, false);
  page.api.state = graph(); page.api.select('a'); page.api.startConnectMode(); page.api.handleConnectClick('b');
  assert.equal(page.api.state.edges.length, 1);
});

const imageFile = { type: 'image/png', size: 12 };
function imagePage() {
  const page = makePage(); page.api.state = graph(); const pending = [];
  page.api.setCompressor(() => new Promise(resolve => pending.push(resolve)));
  return { ...page, pending };
}

test('Image target is captured before FileReader completes, regardless of the current selection', async () => {
  const page = imagePage(); page.api.select('a'); page.api.readImageFile(imageFile);
  page.api.select('b'); page.readers[0].complete('input'); page.pending[0]('data:image/png;base64,A'); await settle();
  assert.equal(page.api.state.nodes[0].image, 'data:image/png;base64,A');
  assert.equal(page.api.state.nodes[1].image, undefined);
});

test('Latest image request wins even when compressions finish out of order', async () => {
  const page = imagePage(); page.api.select('a');
  page.api.readImageFile(imageFile); page.readers[0].complete('first');
  page.api.readImageFile(imageFile); page.readers[1].complete('second');
  page.pending[1]('new-image'); await settle(); page.pending[0]('old-image'); await settle();
  assert.equal(page.api.state.nodes[0].image, 'new-image');
  assert.equal(page.api.historyLength, 1);
});

test('Replacing a map or deleting its node discards an in-flight image without a new history entry', async () => {
  for (const replace of [true, false]) {
    const page = imagePage(); page.api.select('a'); page.api.readImageFile(imageFile); page.readers[0].complete('input');
    if (replace) page.api.state = graph(); else page.api.deleteSelection();
    const historyLength = page.api.historyLength;
    page.pending[0]('obsolete-image'); await settle();
    assert.ok(page.api.state.nodes.every(node => !node.image));
    assert.equal(page.api.historyLength, historyLength);
  }
});

test('Removing an image also cancels its pending replacement', async () => {
  const page = imagePage(); page.api.state.nodes[0].image = 'existing'; page.api.select('a');
  page.api.readImageFile(imageFile); page.readers[0].complete('input'); page.api.removeImage();
  page.pending[0]('replacement'); await settle(); assert.equal(page.api.state.nodes[0].image, '');
});

test('PNG graphemes keep emoji, combining accents, flags and joined families intact across styles', () => {
  const { api } = makePage();
  const text = 'A😀e\u0301🇫🇷👨‍👩‍👧‍👦';
  const node = { text, richText: [{ text: 'A\ud83d', bold: true }, { text: '\ude00' + text.slice(3), italic: true }] };
  const graphemes = api.richTextGraphemes(node);
  assert.deepEqual(Array.from(graphemes, run => run.text), ['A', '😀', 'é', '🇫🇷', '👨‍👩‍👧‍👦']);
  assert.equal(graphemes[1].bold, true);
  assert.equal(api.richCharacters(node).length, text.length, 'Editor offsets remain UTF-16');
});

test('PNG draws whole styled fragments and never splits a grapheme at a line break', () => {
  const { api } = makePage();
  const calls = [];
  const ctx = { measureText(text) { assert.ok(text.isWellFormed()); return { width: text.length * 7 }; },
    fillText(text, x, y) { assert.ok(text.isWellFormed()); calls.push({ text, x, y }); }, fillRect() {} };
  const text = 'office 😀 é 🇫🇷 👨‍👩‍👧‍👦';
  api.drawRichText(ctx, { text, richText: [{ text, bold: true }] }, 0, 0, 1000);
  assert.equal(calls.length, 1); assert.equal(calls[0].text, text);
  calls.length = 0;
  api.drawRichText(ctx, { text: '😀🇫🇷👨‍👩‍👧‍👦' }, 0, 0, 1);
  assert.deepEqual(calls.map(c => c.text), ['😀', '🇫🇷', '👨‍👩‍👧‍👦']);
  assert.ok(calls[2].y > calls[1].y);
});

test('Global map shortcuts are inert while a map-management or layout dialog is open', () => {
  const page = makePage(); page.api.state = graph(); page.api.select('a');
  const original = JSON.stringify(page.api.state);
  for (const id of ['newModal', 'layoutDialog', 'libraryDialog']) {
    const dialog = page.document.getElementById(id); dialog.showModal();
    for (const key of ['n', 'Delete', 'z', 'Escape', '+']) {
      page.api.onKeyDown({ key, ctrlKey: key === 'z', target: {}, preventDefault() { throw Error('Map consumed a modal key'); } });
    }
    assert.equal(JSON.stringify(page.api.state), original); dialog.close();
  }
});

test('The actual worker source runs without the DOM and returns finite, separated nodes with progress', { timeout: 10000 }, async () => {
  const page = makePage();
  const worker = new Worker(`const { parentPort } = require('node:worker_threads');
    const self = { postMessage: data => parentPort.postMessage(data) };
    ${page.api.layoutWorkerSource()}
    parentPort.on('message', data => self.onmessage({ data }));`, { eval: true });
  const nodes = Array.from({ length: 8 }, (_, i) => ({ id: String(i), x: i * 10, y: 0, width: 210 }));
  const edges = [0, 1, 2, 3, 4].map(i => ({ source: String(i), target: String(i + 1) }));
  edges.push({ source: '0', target: '3' });
  const progress = [];
  try {
    const positions = await new Promise((resolve, reject) => {
      worker.on('error', reject);
      worker.on('message', data => {
        if (data.type === 'progress') progress.push(data.percent);
        if (data.type === 'error') reject(Error(data.message));
        if (data.type === 'done') resolve(new Map(data.positions));
      });
      worker.postMessage({ nodes, edges, heights: nodes.map(node => [node.id, 72]) });
    });
    assert.equal(positions.size, nodes.length); assert.equal(progress.at(-1), 100);
    for (const [id, a] of positions) {
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y));
      for (const [other, b] of positions) if (id !== other) {
        assert.ok(a.x + 210 <= b.x || b.x + 210 <= a.x || a.y + 72 <= b.y || b.y + 72 <= a.y);
      }
    }
  } finally { await worker.terminate(); }
});

function workerPage() {
  const workers = [];
  class ControlledWorker {
    constructor(url) { this.url = url; workers.push(this); }
    postMessage(data) { this.data = data; }
    terminate() { this.terminated = true; }
    finish() { this.onmessage({ data: { type: 'done', positions: [['a', { x: 700, y: 100 }], ['b', { x: 1000, y: 100 }]] } }); }
  }
  const page = makePage(undefined, undefined, { Worker: ControlledWorker }); page.api.state = graph();
  return { ...page, workers };
}

test('Cancelling layout terminates the worker, revokes its URL and leaves graph/history unchanged', async () => {
  const page = workerPage(); const before = JSON.stringify(page.api.state);
  const running = page.api.autoArrangeMap(); await settle();
  assert.equal(page.document.getElementById('layoutDialog').open, true);
  page.api.cancelAutoArrange(); await running;
  assert.equal(JSON.stringify(page.api.state), before); assert.equal(page.api.historyLength, 0);
  assert.equal(page.workers[0].terminated, true); assert.equal(page.revoked.length, 1);
  assert.equal(page.api.job, null); assert.equal(page.document.getElementById('layoutDialog').open, false);
});

test('Successful layout creates one undo step and cleanup occurs on completion', async () => {
  const page = workerPage(); const running = page.api.autoArrangeMap(); await settle();
  page.workers[0].finish(); await running;
  assert.equal(page.api.state.nodes[0].x, 700); assert.equal(page.api.historyLength, 1);
  page.api.undo(); assert.equal(page.api.state.nodes[0].x, 0);
  assert.equal(page.workers[0].terminated, true); assert.equal(page.revoked.length, 1);
});

test('A layout result is discarded if the map changes during calculation', async () => {
  const page = workerPage(); const running = page.api.autoArrangeMap(); await settle();
  page.api.state.nodes[0].text = 'New image or other asynchronous edit'; page.api.scheduleSave();
  page.workers[0].finish(); await running;
  assert.equal(page.api.state.nodes[0].x, 0); assert.equal(page.api.historyLength, 0);
  assert.match(page.messages.at(-1), /carte a changé/);
});

test('Layout timeout and unavailable workers leave the original positions intact', async () => {
  const page = workerPage(); const running = page.api.autoArrangeMap(); await settle();
  page.flushTimers(); await running;
  assert.equal(page.api.state.nodes[0].x, 0); assert.match(page.messages.at(-1), /15 secondes/);
  const unsupported = makePage(); unsupported.api.state = graph();
  await unsupported.api.autoArrangeMap();
  assert.equal(unsupported.api.state.nodes[0].x, 0);
  assert.match(unsupported.messages.at(-1), /pas disponible/);
});
