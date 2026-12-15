/* Note 3 Smartboard — State, Themes, History & Persistence */
(function () {
  window.Note3 = window.Note3 || {};

  const THEMES = {
    greenboard: { id: 'greenboard', name: 'Greenboard', bg: '#1b4332', pattern: 'none', dark: true, defaultInk: '#ffffff' },
    whiteboard: { id: 'whiteboard', name: 'Whiteboard', bg: '#f8fafc', pattern: 'none', dark: false, defaultInk: '#0f172a' },
    blackboard: { id: 'blackboard', name: 'Blackboard', bg: '#14171c', pattern: 'none', dark: true, defaultInk: '#ffffff' },
    cream:      { id: 'cream',      name: 'Warm Paper', bg: '#fbf6ea', pattern: 'none', dark: false, defaultInk: '#1e293b' },
    grid:       { id: 'grid',       name: 'Math Grid',  bg: '#f8fafc', pattern: 'grid', dark: false, defaultInk: '#0f172a' },
    darkgrid:   { id: 'darkgrid',   name: 'Dark Grid',  bg: '#132a21', pattern: 'grid', dark: true,  defaultInk: '#ffffff' },
    ruled:      { id: 'ruled',      name: 'Ruled',      bg: '#fffdf7', pattern: 'ruled', dark: false, defaultInk: '#1e293b' },
    english:    { id: 'english',    name: '4-Line Eng', bg: '#fffdf7', pattern: 'english', dark: false, defaultInk: '#1e293b' },
    dots:       { id: 'dots',       name: 'Dot Grid',   bg: '#f8fafc', pattern: 'dots', dark: false, defaultInk: '#0f172a' },
    music:      { id: 'music',      name: 'Staff',      bg: '#fffdf7', pattern: 'music', dark: false, defaultInk: '#1e293b' }
  };

  const COLOR_SWATCHES = [
    '#ffffff', '#fde047', '#38bdf8', '#f87171', '#4ade80', '#fb923c', '#c084fc',
    '#0f172a', '#ef4444', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#ec4899'
  ];

  let _idSeq = 1;
  function uid(prefix = 'obj') {
    return `${prefix}_${Date.now().toString(36)}_${(_idSeq++).toString(36)}`;
  }

  function createPage(themeId = 'greenboard') {
    return {
      id: uid('page'),
      theme: themeId,
      bgImage: null, // { dataUrl, width, height }
      objects: [],
      undoStack: [],
      redoStack: [],
      camera: { x: 0, y: 0, zoom: 1 }
    };
  }

  const state = {
    pages: [createPage('greenboard')],
    currentPageIndex: 0,
    tool: 'pen', // select | pen | eraser | shape | text | pan
    pen: {
      style: 'soft', // soft | marker | chalk | highlighter | smart | laser
      color: '#ffffff',
      width: 4
    },
    eraser: {
      mode: 'stroke', // stroke | area
      size: 28,
      palmErase: false // opt-in for large-format touch panels so finger writing never false-triggers
    },
    shape: {
      type: 'rect',
      strokeColor: '#ffffff',
      fillColor: 'transparent',
      width: 3
    },
    text: {
      mode: 'text', // text | sticky
      color: '#ffffff',
      fontSize: 26,
      stickyBg: '#fef08a'
    },
    selectedIds: new Set(),
    activePopover: null,
    isDockMinimized: false,
    smartAssistEnabled: true
  };

  function currentPage() {
    return state.pages[state.currentPageIndex];
  }

  function cloneObjects(objs) {
    return JSON.parse(JSON.stringify(objs));
  }

  function pushHistory(page = currentPage()) {
    page.undoStack.push(cloneObjects(page.objects));
    if (page.undoStack.length > 60) page.undoStack.shift();
    page.redoStack.length = 0;
    updateUndoRedoButtons();
    scheduleAutosave();
  }

  function undo() {
    const page = currentPage();
    if (!page.undoStack.length) return false;
    page.redoStack.push(cloneObjects(page.objects));
    page.objects = page.undoStack.pop();
    state.selectedIds.clear();
    updateUndoRedoButtons();
    scheduleAutosave();
    return true;
  }

  function redo() {
    const page = currentPage();
    if (!page.redoStack.length) return false;
    page.undoStack.push(cloneObjects(page.objects));
    page.objects = page.redoStack.pop();
    state.selectedIds.clear();
    updateUndoRedoButtons();
    scheduleAutosave();
    return true;
  }

  function updateUndoRedoButtons() {
    const page = currentPage();
    const u = document.getElementById('btn-undo');
    const r = document.getElementById('btn-redo');
    if (u) u.disabled = page.undoStack.length === 0;
    if (r) r.disabled = page.redoStack.length === 0;
  }

  function screenToWorld(sx, sy, cam = currentPage().camera) {
    return {
      x: (sx - cam.x) / cam.zoom,
      y: (sy - cam.y) / cam.zoom
    };
  }

  function worldToScreen(wx, wy, cam = currentPage().camera) {
    return {
      x: wx * cam.zoom + cam.x,
      y: wy * cam.zoom + cam.y
    };
  }

  let toastTimer = null;
  function showToast(msg, duration = 2200) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
  }

  // LocalStorage Autosave
  const STORAGE_KEY = 'note3_smartboard_session_v1';
  let saveTimer = null;

  function scheduleAutosave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveToLocalStorage, 600);
  }

  function serializeNotebook() {
    return {
      version: 1,
      app: 'Note3SmartboardWeb',
      currentPageIndex: state.currentPageIndex,
      pages: state.pages.map(p => ({
        id: p.id,
        theme: p.theme,
        bgImage: p.bgImage,
        objects: p.objects,
        camera: p.camera
      }))
    };
  }

  function saveToLocalStorage() {
    try {
      const payload = JSON.stringify(serializeNotebook());
      localStorage.setItem(STORAGE_KEY, payload);
    } catch (e) {
      // Ignore quota exceeded
    }
  }

  function loadFromData(data) {
    if (!data || !Array.isArray(data.pages) || data.pages.length === 0) return false;
    state.pages = data.pages.map(p => ({
      id: p.id || uid('page'),
      theme: THEMES[p.theme] ? p.theme : 'greenboard',
      bgImage: p.bgImage || null,
      objects: Array.isArray(p.objects) ? p.objects : [],
      undoStack: [],
      redoStack: [],
      camera: p.camera || { x: 0, y: 0, zoom: 1 }
    }));
    state.currentPageIndex = Math.min(
      Math.max(0, data.currentPageIndex || 0),
      state.pages.length - 1
    );
    state.selectedIds.clear();
    return true;
  }

  function loadFromLocalStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      return loadFromData(JSON.parse(raw));
    } catch (e) {
      return false;
    }
  }

  window.Note3.THEMES = THEMES;
  window.Note3.COLOR_SWATCHES = COLOR_SWATCHES;
  window.Note3.state = state;
  window.Note3.uid = uid;
  window.Note3.createPage = createPage;
  window.Note3.currentPage = currentPage;
  window.Note3.pushHistory = pushHistory;
  window.Note3.undo = undo;
  window.Note3.redo = redo;
  window.Note3.updateUndoRedoButtons = updateUndoRedoButtons;
  window.Note3.screenToWorld = screenToWorld;
  window.Note3.worldToScreen = worldToScreen;
  window.Note3.showToast = showToast;
  window.Note3.scheduleAutosave = scheduleAutosave;
  window.Note3.serializeNotebook = serializeNotebook;
  window.Note3.loadFromData = loadFromData;
  window.Note3.loadFromLocalStorage = loadFromLocalStorage;
})();
