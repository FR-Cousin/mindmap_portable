'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makePage, sharedStorage, KEY } = require('./helpers/app-harness.cjs');

function graph() {
  return { version: 1, title: 'Carte originale',
    nodes: [
      { id: 'a', x: 0, y: 0, width: 210, text: 'ÉTÉ au bord de l’eau', eventTitle: 'Été', collapsed: true },
      { id: 'b', x: 300, y: 0, width: 210, text: 'Un cœur en hiver', eventTitle: 'Réunion\n  finale' },
      { id: 'c', x: 600, y: 0, width: 210, text: 'Expression littérale [a+b].*' }
    ],
    edges: [{ id: 'ab', source: 'a', target: 'b', label: 'Dépend de' },
      { id: 'bc', source: 'b', target: 'c', label: 'Après la RÉUNION' }],
    view: { x: 10, y: 20, scale: 1 }, timelineZoom: 1, timelineZoomMode: 'fit', timelinePeriodsExpanded: false };
}

function results(api, query) {
  return Array.from(api.findSearchResults(query), result => `${result.type}:${result.id}`);
}

function search(page, query) {
  page.document.getElementById('searchInput').value = query;
  page.api.refreshSearchResults();
}

function resultItems(page) {
  // The isolated DOM represents a DocumentFragment as an ordinary container.
  return page.document.getElementById('searchResults').children[0].children;
}

test('Renaming groups typing into one undo step, saves the title and updates the JSON file name', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  page.api.setMapTitle('P'); page.api.setMapTitle('Projet'); page.api.setMapTitle('  Projet été  ');
  assert.equal(page.api.state.title, 'Projet été');
  assert.equal(page.api.historyLength, 1);
  assert.equal(page.document.title, 'Projet été · MindMap Portable');
  page.api.finishTitleEdit();
  assert.equal(page.document.getElementById('mapTitle').value, 'Projet été');
  page.api.exportJson();
  assert.equal(page.downloads.at(-1).filename, 'Projet-ete.mindmap.json');
  assert.equal(JSON.parse(await page.downloads.at(-1).blob.text()).title, 'Projet été');
  page.flushTimers();
  assert.equal(JSON.parse(page.storage.getItem(KEY)).title, 'Projet été');
  page.api.undo();
  assert.equal(page.api.state.title, 'Carte originale');
  assert.equal(page.document.getElementById('mapTitle').value, 'Carte originale');
  page.api.redo();
  assert.equal(page.document.getElementById('mapTitle').value, 'Projet été');
  await page.close();
});

test('Empty titles use the default; unchanged normalized titles do not create history; titles stay bounded', () => {
  const { api } = makePage(); api.state = graph();
  api.setMapTitle(' Carte originale '); assert.equal(api.historyLength, 0);
  api.setMapTitle(' \t\n '); assert.equal(api.state.title, 'Ma carte mentale');
  api.finishTitleEdit();
  api.setMapTitle('é'.repeat(201)); assert.equal(api.state.title, 'é'.repeat(200));
  assert.equal(api.historyLength, 2);
  api.undo(); assert.equal(api.state.title, 'Ma carte mentale');
});

test('A separate map action or elapsed typing group starts a new title undo step', () => {
  const page = makePage(); const { api } = page; api.state = graph();
  api.setMapTitle('Premier');
  api.pushHistory(); api.state.nodes[0].text = 'Texte modifié';
  api.setMapTitle('Deuxième');
  assert.equal(api.historyLength, 3);
  api.undo(); assert.equal(api.state.title, 'Premier'); assert.equal(api.state.nodes[0].text, 'Texte modifié');
  api.undo(); assert.equal(api.state.nodes[0].text, graph().nodes[0].text);
  api.setMapTitle('Troisième'); page.flushTimers(); api.setMapTitle('Quatrième');
  api.undo(); assert.equal(api.state.title, 'Troisième');
});

test('Import, new map and library navigation synchronize the editable title without crossing undo histories', async () => {
  const page = makePage(sharedStorage(JSON.stringify(graph()))); await page.start();
  page.api.setMapTitle('Carte renommée'); page.api.finishTitleEdit();
  page.api.importJsonFile({ size: 100 });
  page.readers[0].complete(JSON.stringify({ ...graph(), title: 'Carte importée' }));
  const importedId = page.api.activeMapId;
  assert.equal(page.document.getElementById('mapTitle').value, 'Carte importée');
  page.api.undo(); assert.equal(page.document.getElementById('mapTitle').value, 'Carte importée');
  page.api.openLibraryMap('legacy'); assert.equal(page.document.getElementById('mapTitle').value, 'Carte renommée');
  page.api.openLibraryMap(importedId); assert.equal(page.document.getElementById('mapTitle').value, 'Carte importée');
  page.api.resetMap(); assert.equal(page.document.getElementById('mapTitle').value, 'Ma carte mentale');
  page.api.undo(); assert.equal(page.document.getElementById('mapTitle').value, 'Ma carte mentale');
  page.api.openLibraryMap(importedId); assert.equal(page.document.getElementById('mapTitle').value, 'Carte importée');
  await page.close();
});

test('Quick edits alternating node text and map title remain three distinct undo steps', () => {
  const page = makePage(); const { api } = page; api.state = graph(); api.select('a');
  const nodeText = page.document.getElementById('nodeText');
  const mapTitle = page.document.getElementById('mapTitle');
  nodeText.value = 'Première saisie'; nodeText.dispatch('input');
  mapTitle.value = 'Titre changé'; mapTitle.dispatch('input');
  nodeText.value = 'Deuxième saisie'; nodeText.dispatch('input');
  assert.equal(api.historyLength, 3);
  api.undo(); assert.equal(api.state.nodes[0].text, 'Première saisie'); assert.equal(api.state.title, 'Titre changé');
  api.undo(); assert.equal(api.state.nodes[0].text, 'Première saisie'); assert.equal(api.state.title, 'Carte originale');
  api.undo(); assert.equal(api.state.nodes[0].text, graph().nodes[0].text);
});

test('Search matches text, event titles and link names regardless of case, accents, ligatures and whitespace', () => {
  const { api } = makePage(); api.state = graph();
  assert.deepEqual(results(api, 'ete'), ['node:a']); // Text and title match only once.
  assert.deepEqual(results(api, 'COEUR'), ['node:b']);
  assert.deepEqual(results(api, 're\u0301union finale'), ['node:b']);
  assert.deepEqual(results(api, ' RÉUNION '), ['node:b', 'edge:bc']);
  assert.deepEqual(results(api, 'depend'), ['edge:ab']);
});

test('Search uses literal substrings, ignores an empty query and never mutates the map or history', () => {
  const { api } = makePage(); api.state = graph(); const before = JSON.stringify(api.state);
  assert.deepEqual(results(api, '[a+b].*'), ['node:c']);
  assert.deepEqual(results(api, '.*inexistant'), []);
  assert.deepEqual(results(api, ' \n\t '), []);
  assert.deepEqual(results(api, 'ID_inexistant'), []);
  assert.equal(JSON.stringify(api.state), before); assert.equal(api.historyLength, 0);
});

test('Highlight offsets preserve original accents, ligatures, emoji and whitespace for every occurrence', () => {
  const { api } = makePage();
  const matches = (text, query) => Array.from(api.searchMatchOffsets(text, query), ({ start, end }) => text.slice(start, end));
  assert.deepEqual(matches('🌞 ÉTÉ, e\u0301te\u0301 et été', 'ete'), ['ÉTÉ', 'e\u0301te\u0301', 'été']);
  assert.deepEqual(matches('Un CŒUR et un cœur', 'coeur'), ['CŒUR', 'cœur']);
  assert.deepEqual(matches('Réunion\n  finale', ' reunion finale '), ['Réunion\n  finale']);
  assert.deepEqual(matches('Un texte [a+b].* sans regex', '[a+b].*'), ['[a+b].*']);
  assert.deepEqual(matches('😀 puis 😀', '😀'), ['😀', '😀']);
  assert.deepEqual(matches('Texte intact', ' \n '), []);
  assert.deepEqual(matches('Texte intact', 'absent'), []);
});

test('Highlight ranges cross formatting boundaries without modifying the text nodes', () => {
  const page = makePage();
  const parts = [{ textContent: 'Un c' }, { textContent: 'œur' }, { textContent: ' en é' }, { textContent: 'té' }];
  page.document.createTreeWalker = () => { let index = 0; return { nextNode: () => parts[index++] }; };
  page.document.createRange = () => ({
    setStart(node, offset) { this.startContainer = node; this.startOffset = offset; },
    setEnd(node, offset) { this.endContainer = node; this.endOffset = offset; }
  });
  const range = page.api.searchTextRanges({}, 'coeur en ete')[0];
  assert.equal(range.startContainer, parts[0]); assert.equal(range.startOffset, 3);
  assert.equal(range.endContainer, parts[3]); assert.equal(range.endOffset, 2);
  assert.deepEqual(parts.map(part => part.textContent), ['Un c', 'œur', ' en é', 'té']);
});

test('Search highlights survive closing the result list for navigation, clear explicitly, and do not enter saves or history', () => {
  const highlights = new Map(), page = makePage(undefined, undefined, { highlights });
  page.api.state = graph(); const before = JSON.stringify(page.api.state);
  search(page, 'ete');
  assert.equal(highlights.has('mindmap-search'), true);
  page.api.closeSearch(false, false);
  assert.equal(highlights.has('mindmap-search'), true);
  page.api.closeSearch(false);
  assert.equal(highlights.has('mindmap-search'), false);
  page.api.openSearch();
  assert.equal(highlights.has('mindmap-search'), true);
  search(page, '');
  assert.equal(highlights.has('mindmap-search'), false);
  assert.equal(JSON.stringify(page.api.state), before);
  assert.equal(page.api.historyLength, 0); assert.equal(page.api.dirty, false);
});

test('All results remain searchable on a large collapsed map while only 50 are rendered initially', () => {
  const page = makePage(); page.api.state = graph();
  page.api.state.nodes = Array.from({ length: 2001 }, (_, i) => ({ id: `n${i}`, text: `Cible ${i}`, collapsed: true }));
  page.api.state.edges = [{ id: 'e', source: 'n0', target: 'n1', label: 'Cible finale' }];
  page.api.openSearch();
  search(page, 'cible');
  assert.equal(results(page.api, 'cible').length, 2002);
  assert.equal(resultItems(page).length, 50);
  assert.equal(page.document.getElementById('searchMoreBtn').hidden, false);
  assert.match(page.document.getElementById('searchStatus').textContent, /2002.*50/);
  page.document.getElementById('searchMoreBtn').dispatch('click');
  assert.equal(resultItems(page).length, 100);
  page.document.getElementById('searchInput').value = 'Cible finale';
  page.document.getElementById('searchInput').dispatch('input'); page.flushTimers();
  assert.equal(resultItems(page).length, 1);
  assert.equal(page.document.getElementById('searchMoreBtn').hidden, true);
});

test('Search result labels remain inert text even when the map contains HTML-like strings', () => {
  const page = makePage(); page.api.state = graph();
  page.api.state.nodes[0].text = '<img src=x onerror=alert(1)> & été';
  search(page, '<img');
  const button = resultItems(page)[0].children[0];
  assert.equal(button.children[1].textContent, 'Été — <img src=x onerror=alert(1)> & été');
  assert.equal(button.children[1].children.length, 0);
});

test('Revealing a result opens all its ancestors once, handles cycles and can be undone', () => {
  const { api } = makePage(); api.state = graph();
  api.state.nodes[1].collapsed = true;
  api.state.edges.push({ id: 'ca', source: 'c', target: 'a', label: '' });
  const before = JSON.stringify(api.state);
  api.revealSearchAncestors(['c']);
  assert.equal(api.state.nodes.filter(node => node.collapsed).length, 0);
  assert.equal(api.historyLength, 1);
  api.revealSearchAncestors(['c']); assert.equal(api.historyLength, 1);
  api.undo(); assert.equal(JSON.stringify(api.state), before);
});

test('Revealing both link endpoints unfolds both parent chains but preserves unrelated branches', () => {
  const { api } = makePage(); api.state = graph();
  api.state.nodes.push({ id: 'd', text: 'Autre branche', collapsed: true }, { id: 'e', text: 'Extrémité' }, { id: 'f', text: 'Sans lien', collapsed: true });
  api.state.edges.push({ id: 'de', source: 'd', target: 'e', label: '' });
  api.revealSearchAncestors(['b', 'e']);
  assert.equal(api.state.nodes.find(node => node.id === 'a').collapsed, false);
  assert.equal(api.state.nodes.find(node => node.id === 'd').collapsed, false);
  assert.equal(api.state.nodes.find(node => node.id === 'f').collapsed, true);
  assert.equal(api.historyLength, 1);
});

test('A deleted or renamed result is rejected before changing selection, history or viewport', () => {
  const page = makePage(); page.api.state = graph(); search(page, 'ete');
  const result = page.api.findSearchResults('ete')[0];
  page.api.state.nodes[0].text = 'Sans correspondance'; page.api.state.nodes[0].eventTitle = '';
  const before = JSON.stringify(page.api.state);
  page.api.focusSearchResult(result);
  assert.equal(JSON.stringify(page.api.state), before);
  assert.equal(page.api.historyLength, 0);
  assert.match(page.messages.at(-1), /plus disponible/);
  assert.equal(resultItems(page).length, 0);
  assert.equal(page.document.getElementById('searchStatus').textContent, 'Aucun résultat.');
});

test('Search input isolates map shortcuts but still permits explicit JSON export', () => {
  const page = makePage(); page.api.state = graph(); page.api.select('a');
  page.api.setMapTitle('Titre à conserver');
  const input = page.document.getElementById('searchInput');
  const panel = page.document.getElementById('searchPanel');
  panel.appendChild(input); panel.hidden = false;
  input.closest = selector => selector.includes('searchPanel') ? panel : null;
  const before = JSON.stringify(page.api.state), history = page.api.historyLength;
  for (const [key, ctrlKey] of [['z', true], ['y', true], ['Enter', true], ['Delete', false], ['n', false], ['r', false], ['+', false]]) {
    page.api.onKeyDown({ key, ctrlKey, target: input, preventDefault() {} });
  }
  assert.equal(JSON.stringify(page.api.state), before);
  assert.equal(page.api.historyLength, history);
  let prevented = false;
  page.api.onKeyDown({ key: 's', ctrlKey: true, target: input, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(page.downloads.at(-1).filename, 'Titre-a-conserver.mindmap.json');
});

test('Ctrl+F toggles search even while typing; Escape closes it and modal dialogs suspend search shortcuts', () => {
  const highlights = new Map(), page = makePage(undefined, undefined, { highlights }); page.api.state = graph();
  const target = { closest() { return null; } };
  const panel = page.document.getElementById('searchPanel');
  page.document.getElementById('timelinePreview').hidden = true;
  const key = (key, ctrlKey = false) => page.api.onKeyDown({ key, ctrlKey, target, preventDefault() {} });
  key('f', true); assert.equal(panel.hidden, false);
  assert.equal(page.document.getElementById('searchBtn').attributes.get('aria-expanded'), 'true');
  search(page, 'ete');
  assert.equal(highlights.has('mindmap-search'), true);
  let prevented = false;
  page.api.onKeyDown({ key: 'f', ctrlKey: true, target: page.document.getElementById('searchInput'), preventDefault() { prevented = true; } });
  assert.equal(prevented, true); assert.equal(panel.hidden, true);
  assert.equal(page.document.getElementById('searchBtn').attributes.get('aria-expanded'), 'false');
  assert.equal(highlights.has('mindmap-search'), false);
  key('f', true); assert.equal(panel.hidden, false);
  assert.equal(highlights.has('mindmap-search'), true);
  key('Escape'); assert.equal(panel.hidden, true);
  assert.equal(page.document.getElementById('searchBtn').attributes.get('aria-expanded'), 'false');
  page.document.getElementById('newModal').open = true;
  key('f', true); assert.equal(panel.hidden, true);
});
