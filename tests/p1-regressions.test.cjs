'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { KEY, PREFIX, LIBRARY_KEY, mapKey, makePage, sharedStorage, lockManager, settle } = require('./helpers/app-harness.cjs');

function map(text = 'Version initiale', runs) {
  return { version: 1, title: 'Essai', nodes: [{ id: 'n1', x: 0, y: 0, width: 210, text,
    richText: runs || [{ text, bold: true }] }], edges: [], view: { x: 0, y: 0, scale: 1 } };
}
function edit(page, text) {
  page.api.state.nodes[0].text = text;
  page.api.state.nodes[0].richText = [{ text, bold: true }];
  page.api.scheduleSave();
}
function unload(page) {
  const event = { prevented: false, preventDefault() { this.prevented = true; } };
  page.window.dispatch('beforeunload', event);
  return event;
}

test('Long text and more than 10,000 styled runs survive save, reload and JSON export/import', async () => {
  const runs = Array.from({ length: 12001 }, (_, i) => ({ text: i % 2 ? 'é' : '🚀', bold: i % 2 === 0, italic: i % 2 !== 0 }));
  const text = runs.map(run => run.text).join('');
  const storage = sharedStorage(JSON.stringify(map(text, runs)));
  const page = makePage(storage); await page.start();
  assert.equal(page.api.state.nodes[0].text, text);
  assert.equal(page.api.state.nodes[0].richText.length, runs.length);
  page.api.scheduleSave(); page.flushTimers();
  page.api.exportJson();
  const exported = JSON.parse(await page.downloads[0].blob.text());
  const imported = page.api.sanitizeImported(exported);
  assert.equal(imported.nodes[0].text, text);
  assert.equal(imported.nodes[0].richText[12000].bold, true);
  assert.equal(imported.nodes[0].richText[11999].italic, true);
  await page.close();
  const reloaded = makePage(storage); await reloaded.start();
  assert.equal(reloaded.api.state.nodes[0].text, text);
  assert.equal(reloaded.api.state.nodes[0].richText.length, runs.length);
  await reloaded.close();
});

test('Opening and closing an unchanged page performs no write', async () => {
  for (const raw of [null, JSON.stringify(map())]) {
    const page = makePage(sharedStorage(raw)); await page.start();
    assert.equal(unload(page).prevented, false);
    await page.close(); assert.equal(page.storage.writes.length, 0);
  }
});

test('Only one concurrent tab can save; the second cannot overwrite newer work on close', async () => {
  const storage = sharedStorage(JSON.stringify(map())), locks = lockManager();
  const first = makePage(storage, locks), second = makePage(storage, locks);
  await Promise.all([first.start(), second.start()]);
  assert.equal(first.api.ownsLock, true);
  assert.equal(second.api.ownsLock, false);
  assert.equal(second.api.problem, 'locked');
  edit(first, 'Travail récent'); first.flushTimers();
  edit(second, 'Ancienne copie modifiée'); second.flushTimers();
  assert.equal(unload(second).prevented, true);
  assert.equal(JSON.parse(storage.getItem(KEY)).nodes[0].text, 'Travail récent');
  second.api.exportJson();
  assert.equal(unload(second).prevented, false);
  assert.equal(JSON.parse(await second.downloads[0].blob.text()).nodes[0].text, 'Ancienne copie modifiée');
  await second.close(); await first.close();
  const reloaded = makePage(storage, locks); await reloaded.start();
  assert.equal(reloaded.api.ownsLock, true);
  assert.equal(reloaded.api.state.nodes[0].text, 'Travail récent');
  await reloaded.close();
});

test('An external write is detected even before its storage event arrives', async () => {
  const page = makePage(sharedStorage(JSON.stringify(map()))); await page.start();
  edit(page, 'Modification locale');
  const newer = JSON.stringify(map('Sauvegarde externe'));
  page.storage.values.set(KEY, newer);
  page.flushTimers();
  assert.equal(page.api.problem, 'conflict');
  assert.equal(unload(page).prevented, true);
  assert.equal(page.storage.getItem(KEY), newer);
  await page.close();
});

test('Storage notifications and storage clearing suspend autosave', async () => {
  const page = makePage(sharedStorage(JSON.stringify(map()))); await page.start();
  page.storage.values.delete(KEY);
  page.window.dispatch('storage', { key: null });
  assert.equal(page.api.problem, 'conflict');
  edit(page, 'Ne pas ressusciter la copie'); page.flushTimers();
  assert.equal(page.storage.getItem(KEY), null);
  await page.close();
});

test('Invalid local data remains byte-for-byte intact through edits, reset and close', async () => {
  for (const raw of ['{ broken', '', '{}', '{"nodes":[null],"edges":[]}']) {
    const page = makePage(sharedStorage(raw)); await page.start();
    assert.equal(page.api.problem, 'load');
    page.api.state = map('Carte temporaire'); page.api.scheduleSave(); page.flushTimers();
    page.api.resetMap(); unload(page);
    assert.equal(page.storage.getItem(KEY), raw);
    page.api.downloadRecoveryCopy();
    assert.equal(await page.downloads[0].blob.text(), raw);
    await page.close(); assert.equal(page.storage.writes.length, 0);
  }
});

test('Explicit recovery archives the exact original before saving and remains downloadable after reload', async () => {
  const raw = '{ "recoverable": "é 🚀"';
  const storage = sharedStorage(raw), page = makePage(storage); await page.start();
  page.api.state = map('Carte récupérée');
  page.api.restartLocalSaving();
  assert.ok(storage.writes[0][0].startsWith(PREFIX));
  assert.equal(storage.writes[0][1], raw);
  assert.equal(storage.writes[1][0], KEY);
  assert.equal(JSON.parse(storage.getItem(KEY)).nodes[0].text, 'Carte récupérée');
  assert.equal(page.api.problem, '');
  await page.close();
  const reloaded = makePage(storage); await reloaded.start();
  reloaded.api.downloadRecoveryCopy();
  assert.equal(await reloaded.downloads[0].blob.text(), raw);
  await reloaded.close();
});

test('Failed or cancelled recovery never replaces the original', async () => {
  for (const cancelled of [false, true]) {
    const raw = '{broken'; const page = makePage(sharedStorage(raw)); await page.start();
    page.storage.failRecovery = !cancelled;
    page.window.confirm = () => !cancelled;
    page.api.restartLocalSaving();
    assert.equal(page.api.problem, 'load');
    assert.equal(page.storage.getItem(KEY), raw);
    assert.equal(page.storage.writes.length, 0);
    await page.close();
  }
});

test('Unavailable storage or locking never falls back to an unprotected write', async () => {
  const cases = [undefined, { request: () => Promise.reject(Error('No locks')) }];
  for (const locks of cases) {
    const page = makePage(sharedStorage(JSON.stringify(map())), null);
    // null is deliberate: the mock navigator has no lock manager.
    if (locks) {
      const denied = makePage(page.storage, locks); await denied.start();
      edit(denied, 'Export seulement'); denied.flushTimers();
      assert.equal(unload(denied).prevented, true); await denied.close();
    } else {
      await page.start(); edit(page, 'Export seulement'); page.flushTimers();
      assert.equal(unload(page).prevented, true); await page.close();
    }
    assert.equal(page.storage.writes.length, 0);
  }
  const storage = sharedStorage(); storage.failReads = true;
  const page = makePage(storage); await page.start();
  page.api.state = map(); page.api.scheduleSave(); page.flushTimers();
  assert.equal(page.api.problem, 'unavailable');
  assert.equal(storage.writes.length, 0); await page.close();
});

test('Quota failure preserves the previous save and dirty state; retry can succeed', async () => {
  const raw = JSON.stringify(map()), page = makePage(sharedStorage(raw)); await page.start();
  page.storage.failWrites = true;
  edit(page, 'Dernière saisie'); page.flushTimers();
  assert.equal(page.storage.getItem(KEY), raw);
  assert.equal(page.api.dirty, true);
  assert.equal(unload(page).prevented, true);
  page.storage.failWrites = false; page.api.saveLocal();
  assert.equal(page.api.dirty, false);
  assert.equal(JSON.parse(page.storage.getItem(KEY)).nodes[0].text, 'Dernière saisie');
  await page.close();
});

test('Closing before the debounce expires flushes the most recent edit', async () => {
  const page = makePage(sharedStorage(JSON.stringify(map()))); await page.start();
  edit(page, 'Saisie juste avant fermeture');
  assert.equal(unload(page).prevented, false);
  assert.equal(JSON.parse(page.storage.getItem(KEY)).nodes[0].text, 'Saisie juste avant fermeture');
  await page.close();
});

test('New map has an independent save and preserves the previous map in the library', async () => {
  const page = makePage(sharedStorage(JSON.stringify(map()))); await page.start();
  const original = page.storage.getItem(KEY);
  page.api.resetMap();
  const newId = page.api.activeMapId;
  assert.notEqual(newId, 'legacy');
  assert.equal(JSON.parse(page.storage.getItem(mapKey(newId))).nodes.length, 0);
  assert.equal(page.storage.getItem(KEY), original);
  assert.deepEqual(JSON.parse(page.storage.getItem(LIBRARY_KEY)).ids, ['legacy', newId]);
  page.api.undo(); page.flushTimers();
  assert.equal(page.api.state.nodes.length, 0);
  assert.equal(page.api.historyLength, 0);
  page.api.openLibraryMap('legacy');
  assert.equal(JSON.parse(page.storage.getItem(KEY)).nodes[0].text, 'Version initiale');
  assert.equal(page.api.state.nodes[0].text, 'Version initiale');
  await page.close();
});

test('A page hidden before lock acquisition cannot retain the writer lock', async () => {
  const page = makePage(sharedStorage(JSON.stringify(map())));
  page.api.loadLocal(); page.api.initializeLocalSaving();
  await page.close();
  assert.equal(page.api.ownsLock, false);
  page.window.dispatch('pageshow', { persisted: true }); await settle();
  assert.equal(page.api.ownsLock, true);
  await page.close();
});
