'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { KEY, LIBRARY_KEY, mapKey, makePage, sharedStorage } = require('./helpers/app-harness.cjs');

function graph(title = 'Première carte') {
  return { version: 1, title,
    nodes: [{ id: 'a', x: 0, y: 0, width: 210, text: 'Alpha' }, { id: 'b', x: 300, y: 0, width: 210, text: 'Bravo' }],
    edges: [{ id: 'ab', source: 'a', target: 'b', label: 'Suite' }],
    view: { x: 20, y: 30, scale: 1 }, timelineZoom: 1, timelineZoomMode: 'fit', timelinePeriodsExpanded: false };
}

function keyEvent(key, target, overrides = {}) {
  return { key, target, prevented: false, stopped: false,
    preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...overrides };
}

function controls(page) {
  const get = id => page.document.getElementById(id);
  const menu = get('libraryMenu'), list = get('libraryMenuList'), manage = get('manageLibraryBtn');
  // The DOM double does not parse markup; model only the nesting needed for containment checks.
  menu.append(list, get('libraryMenuStatus'), manage);
  const control = get('libraryControl'); control.append(get('libraryBtn'), menu);
  return { menu, list, manage, control, trigger: get('libraryBtn'), search: get('searchPanel'), zoom: get('zoomValue') };
}

function textOf(element) { return [element.textContent || '', ...element.children.map(textOf)].join(' '); }
function itemFor(list, title) { return list.children.find(item => textOf(item).includes(title)); }

async function libraryPage() {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  page.api.resetMap(); const secondId = page.api.activeMapId;
  page.api.setMapTitle('Deuxième carte'); page.api.finishTitleEdit(); page.flushTimers();
  page.api.openLibraryMap('legacy');
  return { page, secondId, ...controls(page) };
}

test('The compact library menu lists cards and marks the active card without opening the manager or writing storage', async () => {
  const { page, menu, list, trigger } = await libraryPage();
  const writes = page.storage.writes.length;
  trigger.dispatch('click');
  assert.equal(menu.hidden, false);
  assert.equal(Boolean(page.document.getElementById('libraryDialog').open), false);
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  const active = itemFor(list, 'Première carte'), second = itemFor(list, 'Deuxième carte');
  assert.ok(active); assert.ok(second);
  assert.equal(active.getAttribute('role'), 'menuitemradio');
  assert.equal(active.getAttribute('aria-checked'), 'true');
  assert.equal(second.getAttribute('aria-checked'), 'false');
  assert.equal(page.document.activeElement, active);
  assert.equal(page.storage.writes.length, writes);
  trigger.dispatch('click');
  assert.equal(menu.hidden, true);
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  await page.close();
});

test('Choosing another card in the menu saves current edits, switches and closes the menu', async () => {
  const { page, menu, list, secondId } = await libraryPage();
  page.api.setMapTitle('Première carte modifiée');
  page.api.openLibraryMenu();
  itemFor(list, 'Deuxième carte').dispatch('click');
  assert.equal(page.api.activeMapId, secondId);
  assert.equal(page.api.state.title, 'Deuxième carte');
  assert.equal(menu.hidden, true);
  assert.equal(JSON.parse(page.storage.getItem(KEY)).title, 'Première carte modifiée');
  assert.equal(JSON.parse(page.storage.getItem(LIBRARY_KEY)).activeId, secondId);
  assert.equal(JSON.parse(page.storage.getItem(mapKey(secondId))).title, 'Deuxième carte');
  await page.close();
});

test('A failed save keeps the menu open and retains current edits instead of switching cards', async () => {
  const { page, menu, list } = await libraryPage();
  page.api.setMapTitle('Travail à conserver');
  page.storage.failWrites = true;
  page.api.openLibraryMenu();
  itemFor(list, 'Deuxième carte').dispatch('click');
  assert.equal(menu.hidden, false);
  assert.equal(page.api.activeMapId, 'legacy');
  assert.equal(page.api.state.title, 'Travail à conserver');
  assert.equal(page.api.dirty, true);
  assert.equal(JSON.parse(page.storage.getItem(LIBRARY_KEY)).activeId, 'legacy');
  page.storage.failWrites = false;
  await page.close();
});

test('The menu supports arrow keys, Home, End and Escape with focus returning to its trigger', async () => {
  const { page, menu, list, manage, trigger } = await libraryPage();
  page.api.openLibraryMenu();
  const first = itemFor(list, 'Première carte');
  const last = itemFor(list, 'Deuxième carte');
  const press = key => { const event = keyEvent(key, page.document.activeElement); menu.dispatch('keydown', event); return event; };
  press('Home'); assert.equal(page.document.activeElement, list.children[0]);
  press('End'); assert.equal(page.document.activeElement, manage);
  press('ArrowDown'); assert.equal(page.document.activeElement, list.children[0]);
  press('ArrowUp'); assert.equal(page.document.activeElement, manage);
  const escape = press('Escape');
  assert.equal(escape.prevented, true);
  assert.equal(menu.hidden, true);
  assert.equal(page.document.activeElement, trigger);
  assert.ok(first); assert.ok(last);
  assert.equal(page.api.activeMapId, 'legacy');
  await page.close();
});

test('The manager remains reachable from the compact menu and search panels do not overlap it', async () => {
  const { page, menu, manage, search } = await libraryPage();
  page.api.openSearch(); assert.equal(search.hidden, false);
  page.api.openLibraryMenu();
  assert.equal(search.hidden, true); assert.equal(menu.hidden, false);
  page.api.openSearch();
  assert.equal(search.hidden, false); assert.equal(menu.hidden, true);
  page.api.openLibraryMenu(); manage.dispatch('click');
  assert.equal(menu.hidden, true);
  assert.equal(page.document.getElementById('libraryDialog').open, true);
  await page.close();
});

test('Moving focus outside the compact menu closes it while focus inside keeps it open', async () => {
  const { page, menu, list, manage, control } = await libraryPage();
  page.api.openLibraryMenu();
  control.dispatch('focusout', { target: list.children[0], relatedTarget: manage });
  assert.equal(menu.hidden, false);
  const outside = page.document.getElementById('canvasWrap'); outside.focus();
  control.dispatch('focusout', { target: manage, relatedTarget: outside });
  page.flushTimers();
  assert.equal(menu.hidden, true);
  assert.equal(page.document.activeElement, outside);
  await page.close();
});

test('Pointer presses inside the library keep the menu open and outside presses close it without stealing focus', async () => {
  const { page, menu, list } = await libraryPage();
  page.api.openLibraryMenu();
  page.document.dispatch('pointerdown', { target: list.children[0] });
  assert.equal(menu.hidden, false);
  const outside = page.document.getElementById('canvasWrap'); outside.focus();
  page.document.dispatch('pointerdown', { target: outside });
  assert.equal(menu.hidden, true);
  assert.equal(page.document.activeElement, outside);
  await page.close();
});

test('Zoom accepts a percentage or a decimal comma and preserves the world point at the viewport center', () => {
  const page = makePage(); page.api.state = graph(); const { zoom } = controls(page);
  const centerBefore = { x: (600 - page.api.state.view.x) / page.api.state.view.scale,
    y: (400 - page.api.state.view.y) / page.api.state.view.scale };
  for (const [value, scale] of [['125 %', 1.25], ['62,5', .625], [' 80,25 % ', .8025], ['100', 1]]) {
    zoom.value = value;
    assert.equal(page.api.applyZoomInput(), true);
    assert.equal(page.api.state.view.scale, scale);
    assert.ok(Math.abs((600 - page.api.state.view.x) / scale - centerBefore.x) < 1e-8);
    assert.ok(Math.abs((400 - page.api.state.view.y) / scale - centerBefore.y) < 1e-8);
    assert.ok(Number(zoom.value.replace(',', '.')) > 0);
  }
});

test('Invalid zoom input restores the displayed value and never mutates the map or history', () => {
  const page = makePage(); page.api.state = graph(); const { zoom } = controls(page);
  page.api.updateZoomInput(true); const display = zoom.value, before = JSON.stringify(page.api.state);
  for (const value of ['', ' ', '0', '-50 %', 'NaN', 'Infinity', 'abc', '50abc', '1,2,3', '%']) {
    zoom.value = value;
    assert.equal(page.api.applyZoomInput(), false, value);
    assert.equal(JSON.stringify(page.api.state), before, value);
    assert.equal(zoom.value, display, value);
    assert.equal(page.api.historyLength, 0, value);
  }
});

test('Zoom bounds normalize huge or tiny positive percentages without non-finite view coordinates', () => {
  const page = makePage(); page.api.state = graph(); const { zoom } = controls(page);
  zoom.value = '999999 %'; assert.equal(page.api.applyZoomInput(), true);
  assert.equal(page.api.state.view.scale, 2.5);
  assert.equal(page.document.getElementById('zoomInBtn').disabled, true);
  zoom.value = '0,000000000001 %'; assert.equal(page.api.applyZoomInput(), true);
  assert.equal(page.api.state.view.scale, 1e-12);
  assert.equal(page.document.getElementById('zoomOutBtn').disabled, true);
  assert.ok(Number.isFinite(page.api.state.view.x)); assert.ok(Number.isFinite(page.api.state.view.y));
  page.api.updateZoomInput(true);
  assert.equal(page.api.applyZoomInput(), true, 'A displayed tiny zoom is valid input again');
  assert.equal(page.api.state.view.scale, 1e-12);
});

test('Enter and blur apply zoom, Escape restores it, and display updates do not overwrite ongoing typing', () => {
  const page = makePage(); page.api.state = graph(); const { zoom } = controls(page);
  page.api.updateZoomInput(true); zoom.focus(); zoom.value = '62,5';
  zoom.dispatch('input');
  page.api.updateZoomInput(); assert.equal(zoom.value, '62,5');
  zoom.dispatch('keydown', keyEvent('Enter', zoom));
  assert.equal(page.api.state.view.scale, .625);
  const normalized = zoom.value;
  zoom.focus(); zoom.value = '200'; zoom.dispatch('input'); zoom.dispatch('keydown', keyEvent('Escape', zoom));
  assert.equal(page.api.state.view.scale, .625); assert.equal(zoom.value, normalized);
  zoom.focus(); zoom.value = '75'; zoom.dispatch('input'); zoom.blur();
  assert.equal(page.api.state.view.scale, .75);
});

test('Focusing and blurring the zoom field without editing never changes a precise fitted viewport', () => {
  const page = makePage(); page.api.state = graph(); const { zoom } = controls(page);
  page.api.state.view.scale = .802514965;
  page.api.updateZoomInput(true);
  const before = JSON.stringify(page.api.state.view);
  zoom.focus(); zoom.blur();
  assert.equal(JSON.stringify(page.api.state.view), before);
});

test('Map zoom displays at most two decimal places without rounding the stored scale', () => {
  const page = makePage(); page.api.state = graph(); const { zoom } = controls(page);
  for (const [scale, text] of [[.385217634, '38,52'], [1.23456789, '123,46'], [1, '100']]) {
    page.api.state.view.scale = scale;
    page.api.updateZoomInput(true); assert.equal(zoom.value, text);
    zoom.focus(); zoom.blur(); assert.equal(page.api.state.view.scale, scale);
  }
});

function timelineZoomPage() {
  const page = makePage(); page.api.state = graph();
  page.api.state.nodes = Array.from({ length: 3 }, (_, i) => ({ id: 't' + i, text: 'Note',
    eventTitle: 'Événement ' + i, eventAt: `2026-12-0${i + 1}T10:00`, x: i * 250, y: 0, width: 210 }));
  page.api.state.edges = []; page.api.state.timelineZoom = 1;
  const scroll = page.document.getElementById('timelineScroll'); scroll.clientWidth = 1200; scroll.scrollLeft = 0;
  page.api.updateTimelineZoomInput(true);
  return { page, input: page.document.getElementById('timelineZoomValue') };
}

test('Timeline zoom accepts direct percentages, rounds only the display, and clamps to visible event bounds', () => {
  const { page, input } = timelineZoomPage();
  input.value = '125,6789 %'; assert.equal(page.api.applyTimelineZoomInput(), true);
  assert.equal(page.api.state.timelineZoom, 1.256789); assert.equal(input.value, '125,68');
  input.focus(); input.blur(); assert.equal(page.api.state.timelineZoom, 1.256789);
  input.value = '999999'; page.api.applyTimelineZoomInput();
  assert.equal(page.api.state.timelineZoom, 3); assert.equal(input.value, '300');
  assert.equal(page.document.getElementById('timelineZoomIn').disabled, true);
  page.api.setTimelineVisibility(['t0', 't1'], false);
  assert.equal(page.api.state.timelineZoom, 1); assert.equal(input.value, '100');
  input.value = '75'; page.api.applyTimelineZoomInput(); assert.equal(input.value, '100');
});

test('Timeline percentage editing supports Enter, Escape, blur and invalid input without affecting map zoom', () => {
  const { page, input } = timelineZoomPage(), view = JSON.stringify(page.api.state.view);
  input.focus(); input.value = '175,1234'; input.dispatch('input');
  page.api.updateTimelineZoomInput(); assert.equal(input.value, '175,1234');
  input.dispatch('keydown', keyEvent('Enter', input));
  assert.equal(page.api.state.timelineZoom, 1.751234); assert.equal(input.value, '175,12');
  input.focus(); input.value = '250'; input.dispatch('input'); input.dispatch('keydown', keyEvent('Escape', input));
  assert.equal(page.api.state.timelineZoom, 1.751234);
  input.focus(); input.value = '200'; input.dispatch('input'); input.blur(); assert.equal(page.api.state.timelineZoom, 2);
  for (const value of ['', '0', '-50', 'NaN', 'Infinity', '1,2,3', '200abc']) {
    const before = JSON.stringify(page.api.state); input.value = value;
    assert.equal(page.api.applyTimelineZoomInput(), false); assert.equal(input.value, '200');
    assert.equal(JSON.stringify(page.api.state), before);
  }
  assert.equal(JSON.stringify(page.api.state.view), view);
});

test('Timeline zoom input isolates map and timeline shortcuts while retaining search and export', () => {
  const { page, input } = timelineZoomPage();
  input.closest = selector => selector === '.timeline' ? page.document.getElementById('timelineScroll') : null;
  const before = JSON.stringify(page.api.state);
  for (const [key, ctrlKey] of [['z', true], ['y', true], ['Delete', false], ['Backspace', false], ['Enter', true], ['n', false], ['+', false], ['0', false]]) {
    page.api.onKeyDown(keyEvent(key, input, { ctrlKey }));
  }
  assert.equal(JSON.stringify(page.api.state), before);
  page.api.onKeyDown(keyEvent('s', input, { ctrlKey: true })); assert.equal(page.downloads.length, 1);
  page.api.onKeyDown(keyEvent('f', input, { ctrlKey: true })); assert.equal(page.document.getElementById('searchPanel').hidden, false);
});

test('Map shortcuts remain isolated while editing zoom and Ctrl+F can still open search', () => {
  const page = makePage(); page.api.state = graph(); page.api.select('a'); const { zoom, search } = controls(page);
  page.api.setMapTitle('Titre à garder');
  const before = JSON.stringify(page.api.state), history = page.api.historyLength;
  zoom.focus(); zoom.value = '125';
  for (const [key, ctrlKey] of [['z', true], ['y', true], ['Delete', false], ['Backspace', false], ['Enter', true], ['n', false], ['+', false]]) {
    page.api.onKeyDown(keyEvent(key, zoom, { ctrlKey }));
  }
  assert.equal(JSON.stringify(page.api.state), before);
  assert.equal(page.api.historyLength, history);
  page.api.onKeyDown(keyEvent('f', zoom, { ctrlKey: true }));
  assert.equal(search.hidden, false);
});

test('Renaming the current map clears selection, reveals its properties and focuses the title', () => {
  const page = makePage(undefined, undefined, { realInspector: true }); page.api.state = graph();
  page.api.select('a');
  assert.equal(page.document.getElementById('mapInspector').hidden, true);
  assert.equal(page.document.getElementById('nodeInspector').hidden, false);
  page.api.focusMapTitle();
  assert.equal(page.api.selected, null);
  assert.equal(page.document.getElementById('mapInspector').hidden, false);
  assert.equal(page.document.getElementById('nothingInspector').hidden, true);
  assert.equal(page.document.getElementById('nodeInspector').hidden, true);
  assert.equal(page.document.getElementById('inspector').classList.contains('mobile-open'), true);
  assert.equal(page.document.activeElement, page.document.getElementById('mapTitle'));
});

test('Map properties hide during multi-selection and deleting an inspected link returns focus to the canvas', () => {
  const page = makePage(undefined, undefined, { realInspector: true }); page.api.state = graph();
  page.api.setNodeSelection(['a', 'b']);
  assert.equal(page.document.getElementById('mapInspector').hidden, true);
  assert.equal(page.document.getElementById('nothingInspector').hidden, false);
  page.api.selectEdge('ab');
  assert.equal(page.document.getElementById('edgeInspector').hidden, false);
  page.api.deleteInspectedEdge();
  assert.equal(page.api.state.edges.length, 0);
  assert.equal(page.document.activeElement, page.document.getElementById('canvasWrap'));
  assert.equal(page.document.getElementById('mapInspector').hidden, false);
  page.api.undo(); assert.equal(page.api.state.edges[0].id, 'ab');
});
