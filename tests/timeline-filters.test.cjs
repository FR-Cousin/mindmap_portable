'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makePage, sharedStorage, KEY } = require('./helpers/app-harness.cjs');

function graph(expanded = false) {
  const node = (id, title, date, extra = {}) => ({ id, text: `Note ${id}`, eventTitle: title,
    eventAt: date, x: 100, y: 100, width: 210, ...extra });
  return { version: 1, title: 'Chronologie', timelinePeriodsExpanded: expanded,
    nodes: [node('a', 'Début', '2026-12-01T10:00'), node('b', 'Bilan', '2026-12-20T10:00'),
      node('p', 'Préparation', '2026-12-02T10:00', { eventKind: 'period', eventEndAt: '2026-12-12T10:00' }),
      node('q', 'Livraison', '2026-12-15T10:00', { eventKind: 'period', eventEndAt: '2026-12-22T10:00' }),
      node('invalid', 'À compléter', '2026-12-03T10:00', { eventKind: 'period' }),
      node('plain', '', '')], edges: [{ id: 'ab', source: 'a', target: 'b' }], view: { x: 0, y: 0, scale: 1 } };
}
const visibleIds = page => Array.from(page.api.timelineNodes(), node => node.id);
const checkbox = page => page.document.getElementById('timelinePeriodsToggle');

test('Legacy cards preserve the collapsed/expanded period setting and exclude incomplete timeline entries', () => {
  const page = makePage(); page.api.state = page.api.sanitizeImported(graph());
  const before = JSON.stringify(page.api.state);
  assert.deepEqual(Array.from(page.api.timelineEntries(), node => node.id), ['a', 'p', 'q', 'b']);
  assert.deepEqual(visibleIds(page), ['a', 'b']);
  page.api.renderTimeline();
  assert.equal(checkbox(page).checked, false); assert.equal(checkbox(page).disabled, false);
  assert.equal(JSON.stringify(page.api.state), before); assert.equal(page.api.dirty, false);
  page.api.state = page.api.sanitizeImported(graph(true)); page.api.renderTimeline();
  assert.deepEqual(visibleIds(page), ['a', 'p', 'q', 'b']); assert.equal(checkbox(page).checked, true);
});

test('Selecting one collapsed period shows only that period and sets the group checkbox to mixed', () => {
  const page = makePage(); page.api.state = graph();
  const original = JSON.stringify(page.api.state.nodes.map(({ timelineHidden, ...node }) => node));
  page.api.setTimelineVisibility(['p'], true);
  assert.deepEqual(visibleIds(page), ['a', 'p', 'b']);
  assert.equal(checkbox(page).indeterminate, true); assert.equal(checkbox(page).checked, false);
  page.api.setTimelineVisibility(['a'], false);
  assert.deepEqual(visibleIds(page), ['p', 'b']);
  assert.equal(JSON.stringify(page.api.state.nodes.map(({ timelineHidden, ...node }) => node)), original);
  assert.equal(page.api.state.edges.length, 1);
  page.api.setTimelineVisibility(['p'], false);
  assert.equal(page.api.state.timelinePeriodsExpanded, false); assert.equal(checkbox(page).indeterminate, false);
  assert.deepEqual(visibleIds(page), ['b']);
});

test('The period checkbox controls all periods without restoring individually hidden events', () => {
  const page = makePage(); page.api.state = graph();
  page.api.setTimelineVisibility(['a'], false);
  checkbox(page).dispatch('change', { target: { checked: true } });
  assert.deepEqual(visibleIds(page), ['p', 'q', 'b']); assert.equal(checkbox(page).checked, true);
  checkbox(page).dispatch('change', { target: { checked: false } });
  assert.deepEqual(visibleIds(page), ['b']); assert.equal(checkbox(page).checked, false);
});

test('Select all and deselect all include events and periods, retain all map content and handle no-op actions', () => {
  const page = makePage(); page.api.state = graph();
  page.document.getElementById('timelineSelectAll').dispatch('click');
  assert.equal(visibleIds(page).length, 4); assert.equal(page.api.historyLength, 1);
  assert.equal(page.document.getElementById('timelineSelectAll').disabled, true);
  page.document.getElementById('timelineSelectAll').dispatch('click'); assert.equal(page.api.historyLength, 1);
  page.document.getElementById('timelineDeselectAll').dispatch('click');
  assert.deepEqual(visibleIds(page), []); assert.equal(page.api.state.nodes.length, 6);
  assert.equal(page.document.getElementById('timelineDeselectAll').disabled, true);
  assert.equal(page.document.getElementById('timelineCount').textContent, '0/4 affichés');
  const empty = page.document.getElementById('timelineTrack').children[0].children[0];
  assert.match(empty.textContent, /Aucun élément affiché/);
  page.api.setTimelineVisibility(['q'], true); assert.deepEqual(visibleIds(page), ['q']);
});

test('Visibility survives autosave, reload, JSON round-trip and independent history snapshots', async () => {
  const storage = sharedStorage(JSON.stringify(graph(true))), page = makePage(storage, undefined, { realTimeline: true });
  await page.start(); page.api.setTimelineVisibility(['a', 'p'], false); page.flushTimers();
  const saved = storage.getItem(KEY); assert.equal(JSON.parse(saved).nodes.find(node => node.id === 'p').timelineHidden, true);
  page.api.exportJson();
  const exported = page.api.sanitizeImported(JSON.parse(await page.downloads[0].blob.text()));
  assert.equal(exported.nodes.find(node => node.id === 'a').timelineHidden, true);
  page.api.undo(); assert.deepEqual(visibleIds(page), ['a', 'p', 'q', 'b']); assert.equal(checkbox(page).checked, true);
  page.api.redo(); assert.deepEqual(visibleIds(page), ['q', 'b']); assert.equal(checkbox(page).indeterminate, true);
  await page.close();
  const reloaded = makePage(storage); await reloaded.start(); assert.deepEqual(visibleIds(reloaded), ['q', 'b']); await reloaded.close();
});

test('Empty filters are usable and filter keyboard focus does not trigger map shortcuts', () => {
  const page = makePage(); page.api.state = graph(); page.api.select('a');
  page.api.openTimelineFilters();
  assert.equal(page.document.getElementById('timelineFilterPanel').hidden, false);
  const before = JSON.stringify(page.api.state);
  const key = value => page.api.onKeyDown({ key: value, target: page.document.getElementById('timelineSelectAll'), preventDefault() {} });
  key('Delete'); key('n'); key('r'); assert.equal(JSON.stringify(page.api.state), before);
  key('Escape'); assert.equal(page.document.activeElement, page.document.getElementById('timelineFilterBtn'));
  assert.equal(page.document.getElementById('timelineFilterPanel').hidden, true);
  page.api.state.nodes = []; page.api.renderTimeline(); page.api.openTimelineFilters();
  assert.equal(checkbox(page).disabled, true);
  assert.equal(page.document.getElementById('timelineSelectAll').disabled, true);
  assert.equal(page.document.getElementById('timelineFilterStatus').textContent, '0 sur 0 affiché');
  assert.match(page.document.getElementById('timelineFilterList').children[0].children[0].textContent, /Aucun événement/);
});

test('The inspector visibility button preserves instant and period timestamps and follows bulk filters and undo', () => {
  const page = makePage(undefined, undefined, { realInspector: true, realTimeline: true });
  page.api.state = page.api.sanitizeImported(graph(true));
  const button = page.document.getElementById('nodeEventVisible');
  for (const id of ['a', 'p']) {
    page.api.select(id);
    const node = page.api.state.nodes.find(node => node.id === id);
    const dates = [node.eventTitle, node.eventAt, node.eventEndAt, node.eventKind];
    assert.equal(button.getAttribute('aria-pressed'), 'true'); assert.equal(button.disabled, false);
    button.dispatch('click');
    assert.equal(button.getAttribute('aria-pressed'), 'false'); assert(!visibleIds(page).includes(id));
    assert.deepEqual([node.eventTitle, node.eventAt, node.eventEndAt, node.eventKind], dates);
    assert.match(page.document.getElementById('nodeEventHint').textContent, /dates conservées/);
    button.dispatch('click');
    assert.equal(button.getAttribute('aria-pressed'), 'true'); assert(visibleIds(page).includes(id));
    assert.deepEqual([node.eventTitle, node.eventAt, node.eventEndAt, node.eventKind], dates);
  }
  page.document.getElementById('timelineDeselectAll').dispatch('click');
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  page.api.undo(); page.api.select('p'); assert.equal(button.getAttribute('aria-pressed'), 'true');
  page.api.redo(); page.api.select('p'); assert.equal(button.getAttribute('aria-pressed'), 'false');
});

test('Showing a collapsed period from its inspector does not show other periods; incomplete entries remain disabled', () => {
  const page = makePage(undefined, undefined, { realInspector: true });
  page.api.state = page.api.sanitizeImported(graph());
  const button = page.document.getElementById('nodeEventVisible');
  page.api.select('p'); assert.equal(button.getAttribute('aria-pressed'), 'false');
  button.dispatch('click'); assert.deepEqual(visibleIds(page), ['a', 'p', 'b']);
  assert.equal(checkbox(page).indeterminate, true);
  for (const id of ['invalid', 'plain']) {
    page.api.select(id); assert.equal(button.disabled, true);
    const before = JSON.stringify(page.api.state); button.dispatch('click');
    assert.equal(JSON.stringify(page.api.state), before);
  }
});
