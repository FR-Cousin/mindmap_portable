'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { KEY, LIBRARY_KEY, mapKey, makePage, sharedStorage, lockManager, settle } = require('./helpers/app-harness.cjs');

function graph(title = 'Carte d’origine') {
  return { version: 1, title,
    nodes: [
      { id: 'a', x: 10, y: 20, width: 250, text: 'Départ', richText: [{ text: 'Départ', bold: true }],
        image: 'data:image/png;base64,AAAA', color: '#eaf0ff', collapsed: true,
        eventTitle: 'Période', eventAt: '2026-11-30T08:00', eventEndAt: '2026-12-01T18:00', eventKind: 'period' },
      { id: 'b', x: 400, y: 70, width: 210, text: 'Arrivée' }
    ],
    edges: [{ id: 'ab', source: 'a', target: 'b', label: 'Suite' }],
    view: { x: 33, y: 44, scale: .75 }, timelineZoom: 2, timelineZoomMode: 'fit', timelinePeriodsExpanded: true,
    updatedAt: '2026-11-30T10:00:00.000Z'
  };
}

const plain = value => JSON.parse(JSON.stringify(value));
const manifest = storage => JSON.parse(storage.getItem(LIBRARY_KEY));
function allElements(element) { return [element, ...element.children.flatMap(allElements)]; }
function listText(page) { return allElements(page.document.getElementById('libraryList')).map(element => element.textContent || '').join('\n'); }
function editTitle(page, title) { page.api.setMapTitle(title); page.api.finishTitleEdit(); }

test('A legacy map is listed without writes and keeps its exact stored bytes when a second map is created', async () => {
  const raw = JSON.stringify(graph(), null, 2), storage = sharedStorage(raw);
  const page = makePage(storage); await page.start();
  assert.equal(page.api.activeMapId, 'legacy');
  page.api.openLibrary();
  assert.equal(page.document.getElementById('libraryDialog').open, true);
  assert.match(listText(page), /Carte d’origine/);
  assert.equal(storage.writes.length, 0);
  page.document.getElementById('libraryDialog').close();
  page.api.resetMap();
  assert.notEqual(page.api.activeMapId, 'legacy');
  assert.equal(storage.getItem(KEY), raw);
  assert.deepEqual(manifest(storage).ids, ['legacy', page.api.activeMapId]);
  await page.close();
});

test('Independent saves survive switching and reload reopens the most recently selected map', async () => {
  const storage = sharedStorage(JSON.stringify(graph())), page = makePage(storage); await page.start();
  editTitle(page, 'Première carte modifiée');
  page.api.resetMap(); const secondId = page.api.activeMapId;
  editTitle(page, 'Deuxième carte');
  page.api.openLibraryMap('legacy');
  assert.equal(page.api.state.title, 'Première carte modifiée');
  assert.equal(page.api.state.nodes.length, 2);
  const firstRaw = storage.getItem(KEY);
  page.api.openLibraryMap(secondId);
  assert.equal(page.api.state.title, 'Deuxième carte');
  assert.equal(page.api.state.nodes.length, 0);
  assert.equal(storage.getItem(KEY), firstRaw);
  assert.equal(manifest(storage).activeId, secondId);
  await page.close();
  const reloaded = makePage(storage); await reloaded.start();
  assert.equal(reloaded.api.activeMapId, secondId);
  assert.equal(reloaded.api.state.title, 'Deuxième carte');
  reloaded.api.openLibraryMap('legacy');
  assert.equal(reloaded.api.state.title, 'Première carte modifiée');
  await reloaded.close();
});

test('A normal edit writes only the current map and does not rewrite other cards or the manifest', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  page.api.resetMap(); const secondId = page.api.activeMapId;
  page.storage.writes.length = 0;
  editTitle(page, 'Un seul document modifié'); page.flushTimers();
  assert.deepEqual(page.storage.writes.map(([key]) => key), [mapKey(secondId)]);
  assert.equal(JSON.parse(page.storage.getItem(KEY)).title, 'Carte d’origine');
  await page.close();
});

test('Duplicate retains content, images, links, formatting and view while subsequent edits stay independent', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const original = plain(page.api.state), originalRaw = page.storage.getItem(KEY);
  page.api.duplicateLibraryMap(); const copiedId = page.api.activeMapId;
  assert.notEqual(copiedId, 'legacy');
  assert.notEqual(page.api.state.title, original.title);
  assert.ok(page.api.state.title.includes(original.title));
  for (const field of ['nodes', 'edges', 'view', 'timelineZoom', 'timelineZoomMode', 'timelinePeriodsExpanded']) {
    assert.deepEqual(plain(page.api.state[field]), original[field], field);
  }
  page.api.state.nodes[0].richText[0].bold = false;
  page.api.state.nodes[0].image = 'data:image/png;base64,BBBB';
  page.api.state.edges[0].label = 'Lien modifié';
  page.api.state.view.x = 999;
  page.api.scheduleSave();
  page.api.openLibraryMap('legacy');
  assert.equal(page.storage.getItem(KEY), originalRaw);
  assert.equal(page.api.state.nodes[0].richText[0].bold, true);
  assert.equal(page.api.state.nodes[0].image, original.nodes[0].image);
  assert.equal(page.api.state.edges[0].label, 'Suite');
  assert.equal(page.api.state.view.x, 33);
  page.api.openLibraryMap(copiedId);
  assert.equal(page.api.state.nodes[0].richText[0].bold, false);
  assert.equal(page.api.state.edges[0].label, 'Lien modifié');
  await page.close();
});

test('Duplicating an inactive card uses that card and preserves pending edits on the current card', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  page.api.resetMap(); const secondId = page.api.activeMapId;
  editTitle(page, 'Travail en cours');
  page.api.duplicateLibraryMap('legacy'); const copiedId = page.api.activeMapId;
  assert.notEqual(copiedId, secondId);
  assert.equal(page.api.state.nodes.length, 2);
  assert.equal(page.api.state.edges[0].label, 'Suite');
  assert.equal(JSON.parse(page.storage.getItem(mapKey(secondId))).title, 'Travail en cours');
  assert.equal(manifest(page.storage).ids.length, 3);
  await page.close();
});

test('Renaming is reflected in the library, keeps its date visible and treats HTML-like titles as text', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const title = '<img src=x onerror=alert(1)> & Été';
  editTitle(page, title); page.flushTimers();
  page.api.openLibrary();
  const entries = allElements(page.document.getElementById('libraryList'));
  assert.ok(entries.some(element => element.textContent === title));
  assert.ok(entries.every(element => !element.innerHTML));
  assert.match(listText(page), /\d/);
  assert.equal(JSON.parse(page.storage.getItem(KEY)).title, title);
  await page.close();
});

test('Undo and redo never bring another card into the active card after create or switch', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  editTitle(page, 'Ancienne carte renommée');
  page.api.resetMap(); const secondId = page.api.activeMapId;
  assert.equal(page.api.historyLength, 0);
  page.api.undo(); page.api.redo(); assert.equal(page.api.activeMapId, secondId);
  assert.equal(page.api.state.nodes.length, 0);
  editTitle(page, 'Deuxième'); page.api.undo();
  assert.equal(page.api.state.title, 'Ma carte mentale');
  page.api.openLibraryMap('legacy');
  assert.equal(page.api.historyLength, 0);
  page.api.redo(); page.api.undo();
  assert.equal(page.api.state.title, 'Ancienne carte renommée');
  assert.equal(page.api.state.nodes.length, 2);
  await page.close();
});

test('A failed save blocks leaving a dirty card and does not create an empty replacement', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const oldRaw = page.storage.getItem(KEY);
  editTitle(page, 'Modification à préserver');
  page.storage.failWrites = true;
  page.api.resetMap();
  assert.equal(page.api.activeMapId, 'legacy');
  assert.equal(page.api.state.title, 'Modification à préserver');
  assert.equal(page.api.dirty, true);
  assert.equal(page.storage.getItem(KEY), oldRaw);
  assert.equal(page.storage.getItem(LIBRARY_KEY), null);
  page.api.importJsonFile({ size: 100 }); page.readers[0].complete(JSON.stringify(graph('Import')));
  assert.equal(page.api.state.title, 'Modification à préserver');
  page.storage.failWrites = false; page.api.saveLocal();
  assert.equal(JSON.parse(page.storage.getItem(KEY)).title, 'Modification à préserver');
  await page.close();
});

test('An imported card exceeding storage remains exportable and a retry finishes its library save', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const raw = page.storage.getItem(KEY), originalSet = page.storage.setItem;
  let denyNewCard = true;
  page.storage.setItem = function(key, value) {
    if (denyNewCard && key.startsWith(KEY + ':map:')) throw Error('Quota exceeded');
    return originalSet.call(this, key, value);
  };
  page.api.importJsonFile({ size: 100 }); page.readers[0].complete(JSON.stringify(graph('Grosse carte importée')));
  const importedId = page.api.activeMapId;
  assert.notEqual(importedId, 'legacy');
  assert.equal(page.api.state.title, 'Grosse carte importée');
  assert.equal(page.api.dirty, true);
  assert.equal(page.api.problem, 'write');
  assert.equal(page.storage.getItem(KEY), raw);
  page.api.exportJson();
  assert.equal(JSON.parse(await page.downloads.at(-1).blob.text()).title, 'Grosse carte importée');
  denyNewCard = false; page.api.saveLocal();
  assert.equal(page.api.dirty, false);
  assert.equal(manifest(page.storage).activeId, importedId);
  assert.equal(JSON.parse(page.storage.getItem(mapKey(importedId))).title, 'Grosse carte importée');
  await page.close();
});

test('A manifest write failure keeps old cards intact and retries without a false storage conflict', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const oldRaw = page.storage.getItem(KEY), originalSet = page.storage.setItem;
  let denyManifest = true;
  page.storage.setItem = function(key, value) {
    if (denyManifest && key === LIBRARY_KEY && JSON.parse(value).activeId !== 'legacy') throw Error('Quota exceeded');
    return originalSet.call(this, key, value);
  };
  page.api.resetMap(); const newId = page.api.activeMapId;
  assert.notEqual(newId, 'legacy');
  assert.equal(page.api.dirty, true);
  assert.equal(page.api.problem, 'write');
  assert.equal(page.storage.getItem(KEY), oldRaw);
  assert.deepEqual(manifest(page.storage), { version: 1, activeId: 'legacy', ids: ['legacy'] });
  assert.equal(JSON.parse(page.storage.getItem(mapKey(newId))).nodes.length, 0);
  denyManifest = false; page.api.saveLocal();
  assert.equal(page.api.dirty, false);
  assert.equal(page.api.problem, '');
  assert.deepEqual(manifest(page.storage).ids, ['legacy', newId]);
  assert.equal(manifest(page.storage).activeId, newId);
  await page.close();
});

test('Failure to register the original legacy map refuses creation and can be retried safely', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const oldRaw = page.storage.getItem(KEY), originalSet = page.storage.setItem;
  let denyManifest = true;
  page.storage.setItem = function(key, value) {
    if (denyManifest && key === LIBRARY_KEY) throw Error('Quota exceeded');
    return originalSet.call(this, key, value);
  };
  page.api.resetMap();
  assert.equal(page.api.activeMapId, 'legacy');
  assert.equal(page.api.state.title, 'Carte d’origine');
  assert.equal(page.storage.getItem(KEY), oldRaw);
  assert.equal(page.storage.getItem(LIBRARY_KEY), null);
  denyManifest = false; page.api.resetMap();
  assert.notEqual(page.api.activeMapId, 'legacy');
  assert.deepEqual(manifest(page.storage).ids, ['legacy', page.api.activeMapId]);
  page.api.openLibraryMap('legacy');
  assert.equal(page.api.state.title, 'Carte d’origine');
  await page.close();
});

test('Failure to persist the selected card keeps the currently displayed card and allows retry', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  page.api.resetMap(); const currentId = page.api.activeMapId;
  const oldIndex = page.storage.getItem(LIBRARY_KEY), originalSet = page.storage.setItem;
  let denyManifest = true;
  page.storage.setItem = function(key, value) {
    if (denyManifest && key === LIBRARY_KEY) throw Error('Quota exceeded');
    return originalSet.call(this, key, value);
  };
  assert.equal(page.api.openLibraryMap('legacy'), false);
  assert.equal(page.api.activeMapId, currentId);
  assert.equal(page.api.state.nodes.length, 0);
  assert.equal(page.storage.getItem(LIBRARY_KEY), oldIndex);
  denyManifest = false;
  assert.equal(page.api.openLibraryMap('legacy'), true);
  assert.equal(page.api.state.title, 'Carte d’origine');
  assert.equal(manifest(page.storage).activeId, 'legacy');
  await page.close();
});

test('Another tab cannot mutate the library, replace a card, or discard its unsaved edits', async () => {
  const storage = sharedStorage(JSON.stringify(graph())), locks = lockManager();
  const owner = makePage(storage, locks); await owner.start(); owner.api.resetMap();
  const secondId = owner.api.activeMapId, observer = makePage(storage, locks); await observer.start();
  const writes = storage.writes.length, storedManifest = storage.getItem(LIBRARY_KEY);
  assert.equal(observer.api.problem, 'locked');
  editTitle(observer, 'Changement sans verrou');
  observer.api.openLibraryMap('legacy'); observer.api.duplicateLibraryMap(); observer.api.resetMap();
  assert.equal(observer.api.activeMapId, secondId);
  assert.equal(observer.api.state.title, 'Changement sans verrou');
  assert.equal(observer.api.dirty, true);
  assert.equal(storage.writes.length, writes);
  assert.equal(storage.getItem(LIBRARY_KEY), storedManifest);
  await observer.close(); await owner.close();
});

test('An external manifest change is detected before save even without its storage event', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start(); page.api.resetMap();
  const currentId = page.api.activeMapId, raw = page.storage.getItem(mapKey(currentId));
  const external = JSON.stringify({ ...manifest(page.storage), activeId: 'legacy' });
  page.storage.values.set(LIBRARY_KEY, external);
  editTitle(page, 'Changement en conflit'); page.flushTimers();
  assert.equal(page.api.problem, 'conflict');
  assert.equal(page.api.dirty, true);
  assert.equal(page.storage.getItem(LIBRARY_KEY), external);
  assert.equal(page.storage.getItem(mapKey(currentId)), raw);
  await page.close();
});

test('A storage event for the active card or library clearing suspends writes', async () => {
  for (const clear of [false, true]) {
    const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start(); page.api.resetMap();
    const key = mapKey(page.api.activeMapId);
    if (clear) page.storage.values.delete(LIBRARY_KEY);
    else page.storage.values.set(key, JSON.stringify(graph('Autre version')));
    page.window.dispatch('storage', { key: clear ? null : key });
    assert.equal(page.api.problem, 'conflict');
    await page.close();
  }
});

test('A corrupt manifest is preserved exactly and remains downloadable without writes', async () => {
  for (const raw of ['{broken', '{}', JSON.stringify({ version: 9, activeId: 'legacy', ids: ['legacy'] }),
    JSON.stringify({ version: 1, activeId: 'legacy', ids: ['legacy', 'legacy'] }),
    JSON.stringify({ version: 1, activeId: '__proto__', ids: ['__proto__'] })]) {
    const storage = sharedStorage(JSON.stringify(graph())); storage.values.set(LIBRARY_KEY, raw);
    const page = makePage(storage); await page.start();
    assert.equal(page.api.problem, 'library');
    editTitle(page, 'Carte temporaire'); page.flushTimers(); page.api.resetMap();
    assert.equal(storage.getItem(LIBRARY_KEY), raw);
    assert.equal(storage.writes.length, 0);
    page.api.downloadRecoveryCopy();
    assert.equal(await page.downloads.at(-1).blob.text(), raw);
    page.api.exportJson();
    assert.equal(page.api.openLibraryMap('map_other'), false);
    page.api.resetMap();
    assert.equal(page.api.problem, 'library');
    assert.equal(storage.getItem(LIBRARY_KEY), raw);
    assert.equal(storage.writes.length, 0);
    await page.close();
  }
});

test('A damaged or missing active card does not prevent opening a healthy card without overwriting damaged data', async () => {
  for (const raw of [null, '{broken', '', JSON.stringify({ version: 1, nodes: [null], edges: [] })]) {
    const healthy = JSON.stringify(graph(), null, 2), storage = sharedStorage(healthy);
    const damagedId = 'map_broken', damagedKey = mapKey(damagedId);
    storage.values.set(LIBRARY_KEY, JSON.stringify({ version: 1, activeId: damagedId, ids: ['legacy', damagedId] }));
    if (raw !== null) storage.values.set(damagedKey, raw);
    const page = makePage(storage); await page.start();
    assert.equal(page.api.activeMapId, damagedId);
    assert.equal(page.api.problem, raw === null ? 'missing' : 'load');
    assert.equal(page.api.dirty, false);
    assert.equal(page.api.openLibraryMap('legacy'), true);
    assert.equal(page.api.activeMapId, 'legacy');
    assert.equal(page.api.state.title, 'Carte d’origine');
    assert.equal(page.api.problem, '');
    assert.equal(manifest(storage).activeId, 'legacy');
    assert.equal(storage.getItem(KEY), healthy);
    assert.equal(storage.getItem(damagedKey), raw);
    assert.ok(storage.writes.every(([key]) => key !== damagedKey));
    await page.close();
    const reloaded = makePage(storage); await reloaded.start();
    assert.equal(reloaded.api.activeMapId, 'legacy');
    assert.equal(reloaded.api.state.title, 'Carte d’origine');
    assert.equal(reloaded.api.problem, '');
    assert.equal(storage.getItem(damagedKey), raw);
    await reloaded.close();
  }
});

test('Temporary edits on a damaged active card must be exported before opening another card', async () => {
  for (const raw of [null, '{broken']) {
    const storage = sharedStorage(JSON.stringify(graph())), damagedId = 'map_broken', damagedKey = mapKey(damagedId);
    const originalIndex = JSON.stringify({ version: 1, activeId: damagedId, ids: ['legacy', damagedId] });
    storage.values.set(LIBRARY_KEY, originalIndex);
    if (raw !== null) storage.values.set(damagedKey, raw);
    const page = makePage(storage); await page.start();
    editTitle(page, 'Travail temporaire à préserver');
    assert.equal(page.api.openLibraryMap('legacy'), false);
    assert.equal(page.api.activeMapId, damagedId);
    assert.equal(page.api.state.title, 'Travail temporaire à préserver');
    assert.equal(page.api.dirty, true);
    assert.equal(storage.getItem(LIBRARY_KEY), originalIndex);
    assert.equal(storage.getItem(damagedKey), raw);
    assert.equal(storage.writes.length, 0);
    page.api.exportJson();
    assert.equal(JSON.parse(await page.downloads.at(-1).blob.text()).title, 'Travail temporaire à préserver');
    assert.equal(page.api.openLibraryMap('legacy'), true);
    assert.equal(page.api.activeMapId, 'legacy');
    assert.equal(page.api.problem, '');
    assert.equal(page.api.dirty, false);
    assert.equal(page.api.state.title, 'Carte d’origine');
    assert.equal(storage.getItem(damagedKey), raw);
    assert.ok(storage.writes.every(([key]) => key !== damagedKey));
    editTitle(page, 'Carte saine modifiée'); page.flushTimers();
    assert.equal(JSON.parse(storage.getItem(KEY)).title, 'Carte saine modifiée');
    assert.equal(storage.getItem(damagedKey), raw);
    await page.close();
  }
});

test('A missing or invalid inactive card cannot replace the displayed card or change the index', async () => {
  for (const raw of [null, '{broken', JSON.stringify({ version: 1, nodes: [null], edges: [] })]) {
    const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start(); page.api.resetMap();
    const currentId = page.api.activeMapId, current = page.api.state, index = page.storage.getItem(LIBRARY_KEY);
    if (raw === null) page.storage.values.delete(KEY); else page.storage.values.set(KEY, raw);
    assert.equal(page.api.openLibraryMap('legacy'), false);
    assert.equal(page.api.state, current);
    assert.equal(page.api.activeMapId, currentId);
    assert.equal(page.storage.getItem(LIBRARY_KEY), index);
    assert.equal(page.api.duplicateLibraryMap('legacy'), false);
    assert.equal(page.api.activeMapId, currentId);
    await page.close();
  }
});

test('An image load finishing after switching cards cannot attach itself to the new card', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  const pending = []; page.api.setCompressor(() => new Promise(resolve => pending.push(resolve)));
  page.api.select('a'); page.api.readImageFile({ type: 'image/png', size: 100 });
  page.readers[0].complete('input');
  page.api.duplicateLibraryMap(); const copiedId = page.api.activeMapId;
  pending[0]('data:image/png;base64,LATE'); await settle();
  assert.equal(page.api.activeMapId, copiedId);
  assert.equal(page.api.state.nodes[0].image, graph().nodes[0].image);
  assert.equal(page.api.historyLength, 0);
  await page.close();
});
