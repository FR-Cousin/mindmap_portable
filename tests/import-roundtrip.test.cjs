'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { KEY, mapKey, makePage, sharedStorage } = require('./helpers/app-harness.cjs');

function map(nodeCount, edgeCount = 0) {
  const nodes = Array.from({ length: nodeCount }, (_, i) => ({
    id: 'node-' + i, x: (i % 50) * 260, y: Math.floor(i / 50) * 100, width: 210,
    text: 'Idée ' + i, color: '#eaf0ff'
  }));
  nodes[0] = { ...nodes[0], text: 'Départ 😀', richText: [{ text: 'Départ 😀', bold: true }],
    eventTitle: 'Période', eventAt: '2026-11-30T08:00', eventEndAt: '2026-12-01T18:00', eventKind: 'period',
    image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==' };
  const edges = [];
  for (let i = 0; i < nodeCount && edges.length < edgeCount; i++) {
    for (let j = i + 1; j < nodeCount && edges.length < edgeCount; j++) {
      edges.push({ id: 'edge-' + edges.length, source: nodes[i].id, target: nodes[j].id, label: 'Lien ' + edges.length });
    }
  }
  assert.equal(edges.length, edgeCount);
  return { version: 1, title: 'Grande carte', nodes, edges, view: { x: 3, y: 4, scale: .5 },
    timelineZoom: 2, timelineZoomMode: 'fit', timelinePeriodsExpanded: true };
}

// Missing style flags and explicit false values represent the same formatting.
const contents = data => JSON.stringify({ ...data, updatedAt: undefined,
  nodes: data.nodes.map(node => ({ ...node, richText: node.richText?.map(run => ({ ...run,
    bold: Boolean(run.bold), italic: Boolean(run.italic), underline: Boolean(run.underline),
    strike: Boolean(run.strike), highlight: Boolean(run.highlight) })) })) });

async function exportMap(data) {
  const source = makePage(); source.api.state = source.api.sanitizeImported(data);
  source.api.exportJson();
  const blob = source.downloads[0].blob;
  return { blob, text: await blob.text(), expected: contents(source.api.state) };
}

for (const [nodes, edges, confirmations] of [[2000, 0, 0], [2001, 0, 1], [143, 10000, 0], [143, 10001, 1], [2001, 10001, 1]]) {
  test(`A real JSON export with ${nodes} nodes / ${edges} edges reopens intact with ${confirmations} warning(s)`, async () => {
    const exported = await exportMap(map(nodes, edges));
    const target = makePage(); await target.start(); const prompts = [];
    target.window.confirm = message => { prompts.push(message); return true; };
    target.api.importJsonFile({ size: exported.blob.size }); target.readers[0].complete(exported.text);
    assert.equal(prompts.length, confirmations);
    assert.ok(contents(target.api.state) === exported.expected, 'All exported content and metadata must survive import');
    assert.equal(target.api.historyLength, 0);
    assert.match(target.messages.at(-1), /ajoutée à Mes cartes/);
    target.api.undo(); assert.ok(contents(target.api.state) === exported.expected);
    const importedId = target.api.activeMapId;
    target.api.openLibraryMap('legacy'); assert.equal(target.api.state.nodes.length, 0);
    target.api.openLibraryMap(importedId); assert.ok(contents(target.api.state) === exported.expected);
    await target.close();
  });
}

test('An exported JSON larger than 32 MiB reopens without truncating its text or rich text', async () => {
  const data = map(1);
  const longText = 'Texte long ' + 'a'.repeat(17 * 1024 * 1024);
  data.nodes[0].text = longText; data.nodes[0].richText = [{ text: longText, bold: true }];
  const exported = await exportMap(data);
  assert.ok(exported.blob.size > 32 * 1024 * 1024);
  const target = makePage(); await target.start(); let confirmations = 0;
  target.window.confirm = () => { confirmations++; assert.equal(target.readers.length, 0); return true; };
  target.api.importJsonFile({ size: exported.blob.size }); target.readers[0].complete(exported.text);
  assert.equal(confirmations, 1);
  assert.ok(contents(target.api.state) === exported.expected, 'Large exported text and styling remain complete');
  await target.close();
});

test('Accepting the file-size warning also covers high graph counts, including versionless legacy maps', async () => {
  const target = makePage(); await target.start(); const data = map(2001, 10001); delete data.version;
  let confirmations = 0; target.window.confirm = () => { confirmations++; return true; };
  target.api.importJsonFile({ size: 32 * 1024 * 1024 + 1 }); target.readers[0].complete(JSON.stringify(data));
  assert.equal(confirmations, 1);
  assert.equal(target.api.state.nodes.length, 2001); assert.equal(target.api.state.edges.length, 10001);
  await target.close();
});

test('Exactly 32 MiB does not trigger a size warning', async () => {
  const target = makePage(); await target.start(); target.window.confirm = () => { throw Error('Unexpected warning at the threshold'); };
  target.api.importJsonFile({ size: 32 * 1024 * 1024 }); target.readers[0].complete(JSON.stringify(map(1)));
  assert.equal(target.api.state.nodes.length, 1);
  await target.close();
});

test('Declining a large graph preserves storage, undo and redo, and allows the same file to be retried', async () => {
  const raw = JSON.stringify(map(1)); const target = makePage(sharedStorage(raw)); await target.start();
  target.api.pushHistory(); target.api.state.title = 'Modification'; target.api.undo(); target.flushTimers();
  const before = contents(target.api.state), stored = target.storage.getItem(KEY), history = target.api.historyLength;
  target.window.confirm = () => false;
  const file = await exportMap(map(2001));
  target.document.getElementById('importInput').value = 'carte.mindmap.json';
  target.api.importJsonFile({ size: file.blob.size }); target.readers[0].complete(file.text); target.flushTimers();
  assert.equal(contents(target.api.state), before); assert.equal(target.storage.getItem(KEY), stored);
  assert.equal(target.api.historyLength, history); assert.equal(target.document.getElementById('importInput').value, '');
  target.api.redo(); assert.equal(target.api.state.title, 'Modification');
  target.window.confirm = () => true;
  target.api.importJsonFile({ size: file.blob.size }); target.readers[1].complete(file.text); target.flushTimers();
  assert.equal(JSON.parse(target.storage.getItem(mapKey(target.api.activeMapId))).nodes.length, 2001);
  assert.equal(JSON.parse(target.storage.getItem(KEY)).nodes.length, 1);
  await target.close();
});

test('Large malformed graphs are still rejected; accepting a size warning never bypasses validation', () => {
  const invalid = map(2001); invalid.nodes[2000].id = invalid.nodes[0].id;
  for (const size of [100000, 32 * 1024 * 1024 + 1]) {
    const target = makePage(); const before = target.api.state; let confirmations = 0;
    target.window.confirm = () => { confirmations++; return true; };
    target.api.importJsonFile({ size }); target.readers[0].complete(JSON.stringify(invalid));
    assert.equal(target.api.state, before); assert.equal(target.api.historyLength, 0);
    assert.equal(confirmations, size > 32 * 1024 * 1024 ? 1 : 0);
    assert.match(target.messages.at(-1), /dupliqué.*carte actuelle est conservée/);
  }
});

test('Corrupt JSON remains rejected after accepting a large-file warning', () => {
  const target = makePage(); const before = target.api.state;
  target.api.importJsonFile({ size: 32 * 1024 * 1024 + 1 }); target.readers[0].complete('{broken');
  assert.equal(target.api.state, before); assert.equal(target.api.historyLength, 0);
  assert.match(target.messages.at(-1), /JSON valide.*carte actuelle est conservée/);
});
