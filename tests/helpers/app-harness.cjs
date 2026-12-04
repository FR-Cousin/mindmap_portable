'use strict';

// Exercise the real inline script with isolated DOM/storage doubles. No user data
// or browser profile is read, and the application needs no test-only exports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const KEY = 'mindmap-portable-v1';
const PREFIX = KEY + ':recovery:';
const LIBRARY_KEY = KEY + ':library';
const mapKey = id => id === 'legacy' ? KEY : KEY + ':map:' + id;
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'MindMap_Portable.html'), 'utf8');
const source = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const startup = source.lastIndexOf('\n  loadLocal();');
assert.ok(startup > 0, 'Application startup marker is present');
const bridge = `
  const actualRenderEdges = renderEdges;
  const actualUpdateInspector = updateInspector;
  let edgeDraws = 0;
  renderAll = () => {
    updateMapTitle();
    if (!document.getElementById('searchPanel').hidden) refreshSearchResults();
    if (testRealInspector) actualUpdateInspector();
    if (testRealTimeline) renderTimeline();
  }; updateButtons = () => {};
  renderEdges = () => { edgeDraws++; if (testRealEdges) actualRenderEdges(); };
  renderSelection = () => {}; updateInspector = () => { if (testRealInspector) actualUpdateInspector(); }; updateStatus = () => {}; fitView = () => {};
  hideTimelinePreview = () => {}; showToast = message => testMessages.push(message);
  downloadBlob = (blob, filename) => testDownloads.push({ blob, filename });
  globalThis.app = {
    loadLocal, initializeLocalSaving, scheduleSave, saveLocal, beforePageUnload,
    restartLocalSaving, downloadRecoveryCopy, exportJson, resetMap, undo, redo, snapshot, pushHistory, restoreSnapshot,
    sanitizeImported, sanitizeRichText, checkLocalSaveConflict,
    validateMapData, importJsonFile, deleteSelection, startConnectMode, handleConnectClick,
    readImageFile, removeImage, richTextGraphemes, richCharacters, drawRichText, onKeyDown,
    automaticLayout, layoutWorkerSource, autoArrangeMap, cancelAutoArrange,
    renderEdges, requestEdgesRender, onPointerMove, onPointerUp, onNodePointerDown, beginCanvasPan,
    setMapTitle, finishTitleEdit, normalizeSearch, findSearchResults, refreshSearchResults,
    searchMatchOffsets, searchTextRanges, refreshSearchHighlights, clearSearchHighlights,
    openSearch, closeSearch, revealSearchAncestors, focusSearchResult,
    openLibrary, openLibraryMap, duplicateLibraryMap, renderLibrary,
    openLibraryMenu, closeLibraryMenu, renderLibraryMenu, onLibraryMenuKeyDown,
    focusMapTitle, updateZoomInput, applyZoomInput, setZoom, updateInspector, deleteInspectedEdge,
    updateTimelineZoomInput, applyTimelineZoomInput, setTimelineZoom,
    timelineEntries, timelineNodes, setTimelineVisibility, renderTimeline,
    renderTimelineFilters, updateTimelineFilterControls, openTimelineFilters, closeTimelineFilters,
    get activeMapId() { return activeMapId; }, get libraryIds() { return libraryIds; },
    get edgeDraws() { return edgeDraws; },
    select(id) { selectItem('node', id); },
    selectEdge(id) { selectItem('edge', id); },
    clearSelection, setNodeSelection,
    get selected() { return selected; },
    setCompressor(fn) { compressImage = fn; },
    get connectMode() { return connectMode; }, get job() { return layoutJob; },
    get historyLength() { return history.length; },
    get state() { return state; }, set state(value) { state = value; },
    get dirty() { return saveDirty; }, get problem() { return localSaveProblem; },
    get ownsLock() { return ownsStorageLock; }
  };
})();`;
const script = new vm.Script(source.slice(0, startup) + bridge);

class Element {
  constructor() {
    this.children = []; this.style = { setProperty() {} }; this.dataset = {};
    const classes = new Set();
    this.classList = {
      add(...names) { names.forEach(name => classes.add(name)); },
      remove(...names) { names.forEach(name => classes.delete(name)); },
      toggle(name, force) { const add = force === undefined ? !classes.has(name) : force; if (add) classes.add(name); else classes.delete(name); return add; },
      contains(name) { return classes.has(name); }
    };
    this.handlers = new Map(); this.attributes = new Map(); this.value = ''; this.hidden = false; this.offsetHeight = 72;
  }
  get options() { return this.children; }
  get lastElementChild() { return this.children.at(-1); }
  appendChild(child) { child.remove(); this.children.push(child); child.parentElement = this; if (!this.value) this.value = child.value || ''; return child; }
  append(...children) { children.forEach(child => this.appendChild(child)); }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(child => child !== this); this.parentElement = null; }
  replaceChildren(...children) { this.children = children; this.value = ''; }
  addEventListener(type, fn) { const list = this.handlers.get(type) || []; list.push(fn); this.handlers.set(type, list); }
  dispatch(type, event = {}) { for (const fn of this.handlers.get(type) || []) fn(event); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  hasAttribute(name) { return this.attributes.has(name); }
  close() { this.open = false; }
  showModal() { this.open = true; }
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; this.dispatch('focus'); }
  blur() { if (this.ownerDocument?.activeElement === this) this.ownerDocument.activeElement = null; this.dispatch('blur'); }
  select() { this.selectionStart = 0; this.selectionEnd = this.value.length; }
  setCustomValidity(message) { this.validationMessage = message; }
  setPointerCapture() {}
  getBoundingClientRect() { return { x: 0, y: 0, left: 0, top: 0, width: 1200, height: 800 }; }
  contains(node) { return node === this || this.children.some(child => child.contains?.(node)); }
  querySelectorAll() { return []; }
  querySelector() { return new Element(); }
  closest() { return this; }
}

function sharedStorage(initial = null) {
  const values = new Map(initial === null ? [] : [[KEY, initial]]);
  const writes = [];
  return {
    values, writes, failReads: false, failWrites: false, failRecovery: false,
    get length() { return values.size; },
    key(i) { return [...values.keys()][i] ?? null; },
    getItem(key) { if (this.failReads) throw Error('Storage unavailable'); return values.get(key) ?? null; },
    setItem(key, value) {
      if (this.failWrites || (this.failRecovery && key.startsWith(PREFIX))) throw Error('Quota exceeded');
      writes.push([key, value]); values.set(key, value);
    }
  };
}

function lockManager() {
  const held = new Set();
  return {
    request(name, options, callback) {
      return Promise.resolve().then(async () => {
        assert.equal(options.ifAvailable, true);
        if (held.has(name)) return callback(null);
        held.add(name);
        try { await callback({ name }); } finally { held.delete(name); }
      });
    }
  };
}

function makePage(storage = sharedStorage(), locks = lockManager(), options = {}) {
  const elements = new Map();
  const document = new Element();
  document.getElementById = id => {
    if (!elements.has(id)) { const element = new Element(); element.id = id; element.ownerDocument = document; elements.set(id, element); }
    return elements.get(id);
  };
  document.createElement = tag => { const element = new Element(); element.tagName = tag?.toUpperCase(); element.ownerDocument = document; return element; };
  document.createElementNS = (_, tag) => document.createElement(tag);
  document.createDocumentFragment = () => document.createElement();
  document.getElementById('searchPanel').hidden = true;
  document.getElementById('libraryMenu').hidden = true;
  document.getElementById('timelineFilterPanel').hidden = true;
  const window = new Element();
  window.confirm = () => true;
  const timers = new Map(); let timerId = 0;
  const frames = new Map(); let frameId = 0;
  const readers = [], urls = new Map(), revoked = [];
  class FileReader {
    constructor() { readers.push(this); }
    readAsText(file) { this.file = file; }
    readAsDataURL(file) { this.file = file; }
    complete(result) { this.result = result; this.onload(); }
  }
  const sandbox = {
    document, window, localStorage: storage, navigator: { locks },
    location: { protocol: 'file:', pathname: '/test/MindMap_Portable.html' },
    console: { warn() {}, error() {} }, Blob, testDownloads: [], testMessages: [], testRealEdges: options.realEdges, testRealInspector: options.realInspector, testRealTimeline: options.realTimeline,
    FileReader, CSS: { escape: value => value, highlights: options.highlights },
    Highlight: options.highlights ? class extends Set {} : undefined, NodeFilter: { SHOW_TEXT: 4 },
    HTMLInputElement: class {}, HTMLTextAreaElement: class {}, HTMLSelectElement: class {},
    Worker: options.Worker,
    URL: { createObjectURL(blob) { const url = 'blob:test-' + urls.size; urls.set(url, blob); return url; },
      revokeObjectURL(url) { revoked.push(url); } },
    ResizeObserver: class { observe() {} },
    requestAnimationFrame: fn => { frames.set(++frameId, fn); return frameId; },
    cancelAnimationFrame: id => frames.delete(id),
    setTimeout: fn => { timers.set(++timerId, fn); return timerId; },
    clearTimeout: id => timers.delete(id)
  };
  vm.createContext(sandbox); script.runInContext(sandbox);
  const api = sandbox.app;
  return { api, storage, window, document, elements, readers, urls, revoked, frames, messages: sandbox.testMessages, downloads: sandbox.testDownloads,
    async start() { api.loadLocal(); api.initializeLocalSaving(); await settle(); },
    async close() { window.dispatch('pagehide'); await settle(); },
    flushTimers() { const tasks = [...timers.values()]; timers.clear(); tasks.forEach(fn => fn()); },
    flushFrames() { const tasks = [...frames.values()]; frames.clear(); tasks.forEach(fn => fn()); }
  };
}

async function settle() { for (let i = 0; i < 6; i++) await Promise.resolve(); }

module.exports = { KEY, PREFIX, LIBRARY_KEY, mapKey, html, makePage, sharedStorage, lockManager, settle };
