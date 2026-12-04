'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makePage, sharedStorage, KEY, mapKey } = require('./helpers/app-harness.cjs');

function graph() {
  return { version: 1, title: 'Carte originale',
    nodes: [{ id: 'a', x: 0, y: 0, width: 210, text: 'Alpha', richText: [{ text: 'Alpha', bold: true }] },
      { id: 'b', x: 400, y: 0, width: 210, text: 'Bravo' }],
    edges: [{ id: 'ab', source: 'a', target: 'b', label: 'Dépend de' }],
    view: { x: 10, y: 20, scale: 1 }, timelineZoom: 2, timelineZoomMode: 'fit', timelinePeriodsExpanded: true };
}

test('Switching after an import restores each map title, timeline settings and exported file name', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const incoming = { ...graph(), title: 'Carte importée', timelinePeriodsExpanded: false, timelineZoom: 1 };
  page.api.importJsonFile({ size: 1000 }); page.readers[0].complete(JSON.stringify(incoming));
  const importedId = page.api.activeMapId;
  page.api.openLibraryMap('legacy');
  assert.equal(page.api.state.title, 'Carte originale');
  assert.equal(page.api.state.timelineZoom, 2);
  assert.equal(page.api.state.timelinePeriodsExpanded, true);
  page.api.exportJson(); assert.equal(page.downloads.at(-1).filename, 'Carte-originale.mindmap.json');
  page.api.openLibraryMap(importedId); assert.equal(page.api.state.title, 'Carte importée');
  assert.equal(page.api.state.timelinePeriodsExpanded, false);
  page.flushTimers(); assert.equal(JSON.parse(page.storage.getItem(mapKey(importedId))).title, 'Carte importée');
  assert.equal(JSON.parse(page.storage.getItem(KEY)).title, 'Carte originale');
  await page.close();
});

test('History isolates mutable nodes, rich-text runs, edges and view in both directions', () => {
  const { api } = makePage(); api.state = graph(); const snap = api.snapshot();
  api.state.nodes[0].richText[0].bold = false; api.state.nodes[0].x = 123;
  api.state.edges[0].label = 'Changed'; api.state.view.x = 999;
  assert.equal(snap.nodes[0].richText[0].bold, true); assert.equal(snap.nodes[0].x, 0);
  assert.equal(snap.edges[0].label, 'Dépend de'); assert.equal(snap.view.x, 10);
  api.restoreSnapshot(snap); api.state.nodes[0].richText[0].text = 'Another change';
  api.state.edges[0].target = 'missing'; api.state.view.scale = 2;
  assert.equal(snap.nodes[0].richText[0].text, 'Alpha'); assert.equal(snap.edges[0].target, 'b');
  assert.equal(snap.view.scale, 1);
});

test('Image edits remain undoable and creating another map preserves the images and metadata', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start(); const { api } = page;
  const imageA = 'data:image/png;base64,' + 'A'.repeat(512 * 1024);
  const imageB = 'data:image/png;base64,' + 'B'.repeat(512 * 1024);
  api.state.nodes[0].image = imageA; api.pushHistory(); api.state.nodes[0].image = imageB;
  api.select('a'); api.removeImage(); api.undo(); assert.equal(api.state.nodes[0].image, imageB);
  api.undo(); assert.equal(api.state.nodes[0].image, imageA);
  api.redo(); assert.equal(api.state.nodes[0].image, imageB);
  api.resetMap(); assert.equal(api.state.nodes.length, 0);
  api.undo(); assert.equal(api.state.nodes.length, 0);
  api.openLibraryMap('legacy'); assert.equal(api.state.nodes[0].image, imageB); assert.equal(api.state.title, 'Carte originale');
  assert.equal(api.state.timelinePeriodsExpanded, true);
  await page.close();
});

test('History stays bounded at 80 steps and a new edit discards the redo branch', () => {
  const { api } = makePage(); api.state = graph();
  for (let i = 1; i <= 85; i++) { api.pushHistory(); api.state.nodes[0].x = i; }
  assert.equal(api.historyLength, 80);
  for (let i = 0; i < 80; i++) api.undo();
  assert.equal(api.state.nodes[0].x, 5); api.undo(); assert.equal(api.state.nodes[0].x, 5);
  api.pushHistory(); api.state.nodes[0].x = 200; api.redo(); assert.equal(api.state.nodes[0].x, 200);
});

function drawingPage() {
  const page = makePage(undefined, undefined, { realEdges: true }); page.api.state = graph();
  page.api.renderEdges(); return page;
}

test('Repeated movement requests draw once per animation frame with final geometry and reuse SVG elements', () => {
  const page = drawingPage(); const layer = page.document.getElementById('edgesSvg');
  const group = layer.children[0], path = group.children[1], originalPath = path.attributes.get('d');
  const initial = page.api.edgeDraws;
  for (let i = 1; i <= 20; i++) { page.api.state.nodes[0].y = i * 5; page.api.requestEdgesRender(); }
  assert.equal(page.frames.size, 1); assert.equal(page.api.edgeDraws, initial);
  page.flushFrames(); assert.equal(page.api.edgeDraws, initial + 1);
  assert.equal(layer.children[0], group); assert.equal(group.children[1], path);
  assert.notEqual(path.attributes.get('d'), originalPath); assert.equal(page.frames.size, 0);
});

test('A synchronous redraw flushes a pending frame; removing and restoring edges leaves no stale SVG', () => {
  const page = drawingPage(); const layer = page.document.getElementById('edgesSvg');
  const original = page.api.snapshot(); page.api.requestEdgesRender();
  page.api.state.edges = []; page.api.renderEdges();
  assert.equal(page.frames.size, 0); assert.equal(layer.children.length, 0);
  const count = page.api.edgeDraws; page.flushFrames(); assert.equal(page.api.edgeDraws, count);
  page.api.state = original; page.api.renderEdges(); assert.equal(layer.children.length, 1);
  assert.equal(layer.children[0].dataset.edgeId, 'ab');
});

test('Finishing a pan immediately paints its final links and cancels the pending animation frame', () => {
  const page = drawingPage(); const original = page.document.getElementById('edgesSvg').children[0].children[1].attributes.get('d');
  page.api.beginCanvasPan({ pointerId: 1, clientX: 0, clientY: 0 });
  page.api.onPointerMove({ pointerId: 1, clientX: 120, clientY: 80 });
  assert.equal(page.frames.size, 1);
  page.api.onPointerUp({ pointerId: 1, clientX: 120, clientY: 80, type: 'pointerup', button: 0 });
  assert.equal(page.frames.size, 0);
  const path = page.document.getElementById('edgesSvg').children[0].children[1];
  assert.notEqual(path.attributes.get('d'), original);
  assert.equal(page.api.state.view.x, 130); assert.equal(page.api.state.view.y, 100);
});
