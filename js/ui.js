/* Note 3 Smartboard — Popovers, Menus, Page Sorter, Export & UI Controller */
(function () {
  window.Note3 = window.Note3 || {};
  const {
    THEMES, COLOR_SWATCHES, state, createPage, currentPage, pushHistory, uid,
    undo, redo, updateUndoRedoButtons, screenToWorld, showToast, scheduleAutosave,
    serializeNotebook, loadFromData, Renderer, Tools, Instruments, Subjects, Toolbox
  } = window.Note3;

  const popoverContainer = document.getElementById('popover-container');
  const activeCanvas = document.getElementById('active-canvas');
  const bottomDock = document.getElementById('bottom-dock');
  const restoreBtn = document.getElementById('btn-restore-dock');

  function selectTool(toolName, togglePopoverIfSame = false) {
    const wasSame = state.tool === toolName;
    state.tool = toolName;
    if (toolName !== 'select') {
      state.selectedIds.clear();
      Renderer.renderMain();
      Tools.updateSelectionActionBar();
    }

    document.querySelectorAll('.dock-btn[data-tool]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });

    activeCanvas.className = `cursor-${toolName}`;

    if (togglePopoverIfSame && wasSame) {
      const btn = document.querySelector(`.dock-btn[data-tool="${toolName}"]`);
      if (btn && btn.dataset.popover) {
        if (state.activePopover === btn.dataset.popover) closePopover();
        else openPopover(btn.dataset.popover, btn);
        return;
      }
    }
    if (!wasSame) closePopover();
  }

  function syncColorIndicators() {
    const dot = document.getElementById('pen-color-dot');
    if (dot) dot.style.background = state.pen.color;
    document.querySelectorAll('.side-swatch').forEach(sw => {
      sw.classList.toggle('active', sw.dataset.color.toLowerCase() === state.pen.color.toLowerCase());
    });
  }

  function closePopover() {
    popoverContainer.innerHTML = '';
    state.activePopover = null;
  }

  function positionPopover(pop, anchorEl) {
    popoverContainer.appendChild(pop);
    const rect = anchorEl.getBoundingClientRect();
    const popW = pop.offsetWidth;
    let left = rect.left + rect.width / 2 - popW / 2;
    left = Math.max(12, Math.min(window.innerWidth - popW - 12, left));
    pop.style.left = `${left}px`;
  }

  function openPopover(name, anchorEl) {
    if (state.activePopover === name) {
      closePopover();
      return;
    }
    closePopover();
    state.activePopover = name;

    const pop = document.createElement('div');
    pop.className = 'tool-popover';

    if (name === 'pen') buildPenPopover(pop);
    else if (name === 'eraser') buildEraserPopover(pop);
    else if (name === 'shape') buildShapePopover(pop);
    else if (name === 'geometry') buildGeometryPopover(pop);
    else if (name === 'text') buildTextPopover(pop);
    else if (name === 'subject') buildSubjectPopover(pop);
    else if (name === 'toolbox') buildToolboxPopover(pop);
    else if (name === 'menu') buildMenuPopover(pop);
    else if (name === 'zoom') buildZoomPopover(pop);

    positionPopover(pop, anchorEl);
  }

  function buildPenPopover(pop) {
    const styles = [
      { id: 'soft', label: 'Soft Pen' },
      { id: 'marker', label: 'Marker' },
      { id: 'chalk', label: 'Chalk' },
      { id: 'highlighter', label: 'Highlight' },
      { id: 'smart', label: 'Smart Pen' },
      { id: 'laser', label: 'Laser' }
    ];
    const sizes = [2, 4, 8, 14];

    pop.innerHTML = `
      <div class="popover-title"><span>Pen &amp; Ink</span><span style="font-size:11px;color:#4ade80;">${state.pen.width}px</span></div>
      <div class="popover-section grid-btns cols-3">
        ${styles.map(s => `<button class="pop-opt-btn ${state.pen.style === s.id ? 'active' : ''}" data-pstyle="${s.id}">${s.label}</button>`).join('')}
      </div>
      <div class="popover-section">
        <div class="size-row">
          <div class="size-presets">
            ${sizes.map(sz => `<button class="size-dot-btn ${state.pen.width === sz ? 'active' : ''}" data-psize="${sz}"><span class="size-dot" style="width:${Math.min(18, sz + 3)}px;height:${Math.min(18, sz + 3)}px;"></span></button>`).join('')}
          </div>
          <input id="pen-width-slider" type="range" min="1" max="28" value="${state.pen.width}" class="range-slider" />
        </div>
      </div>
      <div class="popover-section color-grid">
        ${COLOR_SWATCHES.map(c => `<button class="color-swatch ${state.pen.color.toLowerCase() === c ? 'active' : ''}" data-pcolor="${c}" style="background:${c};"></button>`).join('')}
        <input id="pen-custom-color" type="color" value="${state.pen.color}" class="color-picker-input" title="Custom Color" />
      </div>
    `;

    pop.querySelectorAll('[data-pstyle]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.pen.style = btn.dataset.pstyle;
        selectTool('pen');
        openPopover('pen', document.getElementById('tool-pen'));
      });
    });

    const slider = pop.querySelector('#pen-width-slider');
    const lbl = pop.querySelector('.popover-title span:last-child');
    pop.querySelectorAll('[data-psize]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.pen.width = Number(btn.dataset.psize);
        slider.value = String(state.pen.width);
        lbl.textContent = `${state.pen.width}px`;
        pop.querySelectorAll('[data-psize]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });
    slider.addEventListener('input', () => {
      state.pen.width = Number(slider.value);
      lbl.textContent = `${state.pen.width}px`;
    });

    pop.querySelectorAll('[data-pcolor]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.pen.color = btn.dataset.pcolor;
        syncColorIndicators();
        pop.querySelectorAll('[data-pcolor]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });
    pop.querySelector('#pen-custom-color').addEventListener('input', (e) => {
      state.pen.color = e.target.value;
      syncColorIndicators();
    });
  }

  function buildEraserPopover(pop) {
    pop.innerHTML = `
      <div class="popover-title"><span>Eraser</span><span>${state.eraser.size}px</span></div>
      <div class="popover-section grid-btns cols-2">
        <button class="pop-opt-btn ${state.eraser.mode === 'stroke' ? 'active' : ''}" data-emode="stroke">Stroke Eraser</button>
        <button class="pop-opt-btn ${state.eraser.mode === 'area' ? 'active' : ''}" data-emode="area">Area Eraser</button>
      </div>
      <div class="popover-section size-row">
        <span style="font-size:12px;color:#94a3b8;">Size</span>
        <input id="eraser-size-slider" type="range" min="10" max="90" value="${state.eraser.size}" class="range-slider" />
      </div>
      <div class="popover-section">
        <div class="slide-clear-track" id="slide-clear-track">
          <span class="slide-clear-label">Slide to Clear Page &rarr;</span>
          <div class="slide-clear-thumb" id="slide-clear-thumb">&raquo;</div>
        </div>
      </div>
      <label style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:#e2e8f0;cursor:pointer;">
        <input id="palm-erase-toggle" type="checkbox" ${state.eraser.palmErase ? 'checked' : ''} />
        <span>Enable Smartboard Palm Erase (85px+ touch)</span>
      </label>
      <div style="margin-top:6px;font-size:11px;color:#94a3b8;line-height:1.35;">
        Tip: Erase without switching tools via <strong>Right-Click drag</strong>, <strong>Alt+Drag</strong>, or <strong>Stylus eraser</strong>.
      </div>
    `;

    pop.querySelectorAll('[data-emode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.eraser.mode = btn.dataset.emode;
        selectTool('eraser');
        openPopover('eraser', document.getElementById('tool-eraser'));
      });
    });

    const slider = pop.querySelector('#eraser-size-slider');
    const lbl = pop.querySelector('.popover-title span:last-child');
    slider.addEventListener('input', () => {
      state.eraser.size = Number(slider.value);
      lbl.textContent = `${state.eraser.size}px`;
    });

    pop.querySelector('#palm-erase-toggle').addEventListener('change', (e) => {
      state.eraser.palmErase = e.target.checked;
      showToast(state.eraser.palmErase ? 'Smartboard Palm Erase enabled' : 'Smartboard Palm Erase disabled');
    });

    // Signature Note 3 Slide-to-Clear interaction
    const track = pop.querySelector('#slide-clear-track');
    const thumb = pop.querySelector('#slide-clear-thumb');
    let sliding = false, startX = 0;
    thumb.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      sliding = true;
      startX = e.clientX;
      thumb.setPointerCapture(e.pointerId);
    });
    thumb.addEventListener('pointermove', (e) => {
      if (!sliding) return;
      const maxDx = track.offsetWidth - thumb.offsetWidth - 6;
      const dx = Math.max(0, Math.min(maxDx, e.clientX - startX));
      thumb.style.left = `${3 + dx}px`;
      if (dx >= maxDx - 4) {
        sliding = false;
        const page = currentPage();
        if (page.objects.length > 0) {
          pushHistory(page);
          page.objects = [];
          state.selectedIds.clear();
          Renderer.renderMain();
          scheduleAutosave();
        }
        closePopover();
        showToast('Page cleared (Ctrl+Z to undo)');
      }
    });
    thumb.addEventListener('pointerup', () => {
      sliding = false;
      thumb.style.left = '3px';
    });
  }

  function buildShapePopover(pop) {
    const shapes2d = [
      ['line', 'Line'], ['arrow', 'Arrow'], ['doubleArrow', '2-Arrow'], ['dashedLine', 'Dashed'],
      ['rect', 'Rect'], ['roundRect', 'Rounded'], ['circle', 'Circle'], ['ellipse', 'Ellipse'],
      ['triangle', 'Triangle'], ['rightTriangle', 'Right Tri'], ['diamond', 'Diamond'], ['pentagon', 'Pentagon'],
      ['hexagon', 'Hexagon'], ['star', 'Star'], ['axes', 'XY Axes']
    ];
    const shapes3d = [
      ['cuboid', 'Cuboid'], ['cylinder', 'Cylinder'], ['cone', 'Cone'],
      ['sphere', 'Sphere'], ['prism', 'Prism'], ['pyramid', 'Pyramid']
    ];

    pop.innerHTML = `
      <div class="popover-title"><span>2D Shapes</span></div>
      <div class="popover-section grid-btns">
        ${shapes2d.map(([id, lbl]) => `<button class="pop-opt-btn ${state.shape.type === id ? 'active' : ''}" data-stype="${id}">${lbl}</button>`).join('')}
      </div>
      <div class="popover-title"><span>3D Solids</span></div>
      <div class="popover-section grid-btns cols-3">
        ${shapes3d.map(([id, lbl]) => `<button class="pop-opt-btn ${state.shape.type === id ? 'active' : ''}" data-stype="${id}">${lbl}</button>`).join('')}
      </div>
      <div class="popover-section color-grid">
        ${COLOR_SWATCHES.slice(0, 7).map(c => `<button class="color-swatch ${state.shape.strokeColor.toLowerCase() === c ? 'active' : ''}" data-scolor="${c}" style="background:${c};"></button>`).join('')}
      </div>
    `;

    pop.querySelectorAll('[data-stype]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.shape.type = btn.dataset.stype;
        selectTool('shape');
        closePopover();
      });
    });
    pop.querySelectorAll('[data-scolor]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.shape.strokeColor = btn.dataset.scolor;
        pop.querySelectorAll('[data-scolor]').forEach(b => b.classList.toggle('active', b === btn));
      });
    });
  }

  function buildGeometryPopover(pop) {
    const items = [
      ['ruler', 'Ruler'],
      ['protractor', 'Protractor'],
      ['setsquare45', '45° Square'],
      ['setsquare30', '30°/60° Sq'],
      ['compass', 'Compass']
    ];
    pop.innerHTML = `
      <div class="popover-title"><span>Geometry Instruments</span></div>
      <div class="grid-btns cols-3">
        ${items.map(([id, lbl]) => `<button class="pop-opt-btn ${Instruments.hasInstrument(id) ? 'active' : ''}" data-geo="${id}">${lbl}</button>`).join('')}
      </div>
    `;
    pop.querySelectorAll('[data-geo]').forEach(btn => {
      btn.addEventListener('click', () => {
        Instruments.toggleInstrument(btn.dataset.geo);
        closePopover();
      });
    });
  }

  function buildTextPopover(pop) {
    const stickies = ['#fef08a', '#bfdbfe', '#fbcfe8', '#bbf7d0'];
    pop.innerHTML = `
      <div class="popover-title"><span>Text &amp; Sticky Notes</span></div>
      <div class="popover-section grid-btns cols-2">
        <button class="pop-opt-btn ${state.text.mode === 'text' ? 'active' : ''}" data-tmode="text">Text Box</button>
        <button class="pop-opt-btn ${state.text.mode === 'sticky' ? 'active' : ''}" data-tmode="sticky">Sticky Note</button>
      </div>
      <div class="popover-section size-row">
        <span style="font-size:12px;color:#94a3b8;">Font</span>
        <input id="txt-size-slider" type="range" min="16" max="56" value="${state.text.fontSize}" class="range-slider" />
      </div>
      <div class="popover-section" style="display:flex;gap:8px;align-items:center;">
        <span style="font-size:12px;color:#94a3b8;">Note:</span>
        ${stickies.map(c => `<button class="color-swatch ${state.text.stickyBg === c ? 'active' : ''}" data-sbg="${c}" style="background:${c};"></button>`).join('')}
      </div>
    `;

    pop.querySelectorAll('[data-tmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.text.mode = btn.dataset.tmode;
        selectTool('text');
        closePopover();
      });
    });
    pop.querySelector('#txt-size-slider').addEventListener('input', (e) => {
      state.text.fontSize = Number(e.target.value);
    });
    pop.querySelectorAll('[data-sbg]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.text.stickyBg = btn.dataset.sbg;
        state.text.mode = 'sticky';
        selectTool('text');
        closePopover();
      });
    });
  }

  function buildSubjectPopover(pop) {
    pop.innerHTML = `
      <div class="popover-title"><span>Subject Toolkits</span></div>
      <div class="popover-section">
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">Mathematics</div>
        <div class="grid-btns cols-2">
          <button class="pop-opt-btn" data-sub="graph">Function Graph</button>
          <button class="pop-opt-btn" data-sub="equation">Equation Builder</button>
        </div>
      </div>
      <div class="popover-section">
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">Chemistry &amp; Physics</div>
        <div class="grid-btns cols-3">
          <button class="pop-opt-btn" data-sub="periodic">Periodic Table</button>
          <button class="pop-opt-btn" data-sub="beaker">Beaker</button>
          <button class="pop-opt-btn" data-sub="flask">Flask</button>
          <button class="pop-opt-btn" data-sub="benzene">Benzene</button>
          <button class="pop-opt-btn" data-sub="circuit">Circuit</button>
          <button class="pop-opt-btn" data-sub="lens">Optics Lens</button>
        </div>
      </div>
      <div class="popover-section">
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">English / Language</div>
        <div class="grid-btns cols-2">
          <button class="pop-opt-btn" data-sub="eng4">4-Line Grid</button>
          <button class="pop-opt-btn" data-sub="vocab">Vocab Card</button>
        </div>
      </div>
    `;

    pop.querySelectorAll('[data-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.sub;
        closePopover();
        if (act === 'graph') Subjects.openFunctionGrapher();
        else if (act === 'equation') Subjects.openEquationEditor();
        else if (act === 'periodic') Subjects.openPeriodicTable();
        else if (act === 'eng4') applyTheme('english');
        else if (act === 'vocab') Subjects.insertVocabCard();
        else Subjects.stampScience(act);
      });
    });
  }

  function buildToolboxPopover(pop) {
    pop.innerHTML = `
      <div class="popover-title"><span>Treasure Box / Tools</span></div>
      <div class="grid-btns cols-3">
        <button class="pop-opt-btn ${Toolbox.isSpotlightActive() ? 'active' : ''}" data-tb="spotlight">Spotlight</button>
        <button class="pop-opt-btn ${Toolbox.isCurtainActive() ? 'active' : ''}" data-tb="curtain">Curtain</button>
        <button class="pop-opt-btn ${Toolbox.isMagnifierActive() ? 'active' : ''}" data-tb="magnifier">Magnifier</button>
        <button class="pop-opt-btn ${Toolbox.isTimerActive() ? 'active' : ''}" data-tb="timer">Timer</button>
        <button class="pop-opt-btn ${Toolbox.isCalcActive() ? 'active' : ''}" data-tb="calc">Calculator</button>
        <button class="pop-opt-btn" data-tb="mindmap">Mind Map</button>
        <button class="pop-opt-btn ${Toolbox.isRecording() ? 'active' : ''}" data-tb="record">Record</button>
        <button class="pop-opt-btn" data-tb="image">Add Image</button>
        <button class="pop-opt-btn" data-tb="snapshot">Save PNG</button>
      </div>
    `;

    pop.querySelectorAll('[data-tb]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.tb;
        closePopover();
        if (act === 'spotlight') Toolbox.toggleSpotlight();
        else if (act === 'curtain') Toolbox.toggleCurtain();
        else if (act === 'magnifier') Toolbox.toggleMagnifier();
        else if (act === 'timer') Toolbox.toggleTimer();
        else if (act === 'calc') Toolbox.toggleCalculator();
        else if (act === 'mindmap') Toolbox.createMindMap();
        else if (act === 'record') Toolbox.toggleRecorder();
        else if (act === 'image') document.getElementById('file-insert-image').click();
        else if (act === 'snapshot') exportCurrentPagePNG();
      });
    });
  }

  function buildZoomPopover(pop) {
    const cam = currentPage().camera;
    pop.innerHTML = `
      <div class="popover-title"><span>Roam &amp; Zoom</span><span>${Math.round(cam.zoom * 100)}%</span></div>
      <div class="grid-btns cols-3">
        <button class="pop-opt-btn" data-z="out">Zoom -</button>
        <button class="pop-opt-btn" data-z="reset">100% Reset</button>
        <button class="pop-opt-btn" data-z="in">Zoom +</button>
      </div>
    `;
    pop.querySelectorAll('[data-z]').forEach(btn => {
      btn.addEventListener('click', () => {
        const z = btn.dataset.z;
        const page = currentPage();
        if (z === 'reset') {
          page.camera = { x: 0, y: 0, zoom: 1 };
        } else {
          const factor = z === 'in' ? 1.25 : 0.8;
          const cx = window.innerWidth / 2;
          const cy = window.innerHeight / 2;
          const nz = Math.max(0.2, Math.min(4.0, page.camera.zoom * factor));
          const wx = (cx - page.camera.x) / page.camera.zoom;
          const wy = (cy - page.camera.y) / page.camera.zoom;
          page.camera.zoom = nz;
          page.camera.x = cx - wx * nz;
          page.camera.y = cy - wy * nz;
        }
        Renderer.renderAll();
        openPopover('zoom', document.getElementById('tool-pan'));
      });
    });
  }

  function buildMenuPopover(pop) {
    const curTheme = currentPage().theme;
    const quickThemes = [
      ['greenboard', 'Green', '#1b4332', '#fff'],
      ['whiteboard', 'White', '#f8fafc', '#0f172a'],
      ['blackboard', 'Black', '#14171c', '#fff'],
      ['cream', 'Cream', '#fbf6ea', '#1e293b'],
      ['grid', 'Grid', '#e2e8f0', '#0f172a'],
      ['darkgrid', 'DkGrid', '#132a21', '#fff'],
      ['ruled', 'Ruled', '#fffdf7', '#1e293b'],
      ['dots', 'Dots', '#f1f5f9', '#0f172a']
    ];

    pop.innerHTML = `
      <div class="popover-title"><span>Note 3 Menu</span></div>
      <div class="popover-section">
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">Board Background</div>
        <div class="theme-grid">
          ${quickThemes.map(([id, name, bg, fg]) => `<button class="theme-chip ${curTheme === id ? 'active' : ''}" data-theme="${id}" style="background:${bg};color:${fg};">${name}</button>`).join('')}
        </div>
      </div>
      <div class="menu-list">
        <button class="menu-item-btn" data-m="open-doc"><span>Open PDF / PPT Slides</span><span class="kbd">PDF/PPTX</span></button>
        <button class="menu-item-btn" data-m="new"><span>New Notebook</span><span class="kbd">Reset</span></button>
        <button class="menu-item-btn" data-m="open"><span>Open .note3 File</span><span class="kbd">JSON</span></button>
        <button class="menu-item-btn" data-m="save"><span>Save .note3 File</span><span class="kbd">Backup</span></button>
        <button class="menu-item-btn" data-m="export-png"><span>Export Page as PNG</span><span class="kbd">Image</span></button>
        <button class="menu-item-btn" data-m="export-print"><span>Print / Save as PDF</span><span class="kbd">All Pages</span></button>
        <button class="menu-item-btn" data-m="bg-img"><span>Set Background Image</span><span class="kbd">Canvas</span></button>
        <button class="menu-item-btn" data-m="shortcuts"><span>Keyboard Shortcuts</span><span class="kbd">?</span></button>
      </div>
    `;

    pop.querySelectorAll('[data-theme]').forEach(btn => {
      btn.addEventListener('click', () => {
        applyTheme(btn.dataset.theme);
        closePopover();
      });
    });

    pop.querySelectorAll('[data-m]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.m;
        closePopover();
        if (act === 'open-doc') {
          document.getElementById('file-open-doc').click();
        } else if (act === 'new') {
          if (confirm('Start a fresh Note 3 notebook? Unexported pages will be cleared.')) {
            state.pages = [createPage('greenboard')];
            state.currentPageIndex = 0;
            state.selectedIds.clear();
            syncPageUI();
            Renderer.renderAll();
            scheduleAutosave();
          }
        } else if (act === 'open') {
          document.getElementById('file-open-note').click();
        } else if (act === 'save') {
          const blob = new Blob([JSON.stringify(serializeNotebook(), null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Note3-Board-${new Date().toISOString().slice(0, 10)}.note3`;
          a.click();
          URL.revokeObjectURL(url);
          showToast('Saved .note3 file');
        } else if (act === 'export-png') {
          exportCurrentPagePNG();
        } else if (act === 'export-print') {
          printAllPages();
        } else if (act === 'bg-img') {
          document.getElementById('file-bg-image').click();
        } else if (act === 'shortcuts') {
          openShortcutsModal();
        }
      });
    });
  }

  function applyTheme(themeId) {
    const page = currentPage();
    const prevTheme = THEMES[page.theme];
    const nextTheme = THEMES[themeId];
    if (!nextTheme) return;
    page.theme = themeId;
    // Smart ink adaptation when switching dark <-> light
    if (prevTheme && prevTheme.dark !== nextTheme.dark) {
      if (nextTheme.dark && state.pen.color.toLowerCase() === '#0f172a') state.pen.color = '#ffffff';
      if (!nextTheme.dark && state.pen.color.toLowerCase() === '#ffffff') state.pen.color = '#0f172a';
      state.shape.strokeColor = nextTheme.defaultInk;
      state.text.color = nextTheme.defaultInk;
      syncColorIndicators();
    }
    Renderer.renderBackground();
    scheduleAutosave();
    showToast(`Background: ${nextTheme.name}`);
  }

  function exportCurrentPagePNG() {
    const comp = document.createElement('canvas');
    const bgC = document.getElementById('bg-canvas');
    const mainC = document.getElementById('main-canvas');
    comp.width = bgC.width;
    comp.height = bgC.height;
    const ctx = comp.getContext('2d');
    ctx.drawImage(bgC, 0, 0);
    ctx.drawImage(mainC, 0, 0);
    const a = document.createElement('a');
    a.href = comp.toDataURL('image/png');
    a.download = `Note3-Page-${state.currentPageIndex + 1}.png`;
    a.click();
    showToast('Exported PNG image');
  }

  function printAllPages() {
    const win = window.open('', '_blank');
    if (!win) {
      showToast('Allow popups to print/export PDF');
      return;
    }
    const imgs = state.pages.map((p, idx) => {
      const url = Renderer.renderPageThumbnail(p, 1280, 720);
      return `<div style="page-break-after:always;margin:0;padding:0;"><img src="${url}" style="width:100%;height:auto;display:block;" alt="Page ${idx + 1}"/></div>`;
    }).join('');
    win.document.write(`<html><head><title>Note 3 Export</title><style>@page{margin:0;}body{margin:0;background:#fff;}</style></head><body>${imgs}<script>window.onload=()=>{window.print();}</script></body></html>`);
    win.document.close();
  }

  function openShortcutsModal() {
    openModal('Note 3 Keyboard & Touch Shortcuts', (body) => {
      body.innerHTML = `
        <div class="menu-list">
          <div class="menu-item-btn"><span>Pen Tool</span><span class="kbd">P</span></div>
          <div class="menu-item-btn"><span>Select / Move / Resize</span><span class="kbd">V</span></div>
          <div class="menu-item-btn"><span>Eraser Tool</span><span class="kbd">E</span></div>
          <div class="menu-item-btn"><span>Shapes Tool</span><span class="kbd">S</span></div>
          <div class="menu-item-btn"><span>Text / Sticky Tool</span><span class="kbd">T</span></div>
          <div class="menu-item-btn"><span>Pan / Roam Canvas</span><span class="kbd">H or Hold Space</span></div>
          <div class="menu-item-btn"><span>Zoom In / Out</span><span class="kbd">Scroll / 2-Finger Pinch</span></div>
          <div class="menu-item-btn"><span>Erase Without Switching Tool</span><span class="kbd">Right-Click / Alt+Drag / Palm</span></div>
          <div class="menu-item-btn"><span>Undo / Redo</span><span class="kbd">Ctrl+Z / Ctrl+Y</span></div>
          <div class="menu-item-btn"><span>Duplicate / Delete Selected</span><span class="kbd">Ctrl+D / Del</span></div>
        </div>
      `;
    });
  }

  // Modal Helpers
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');

  function openModal(title, renderFn) {
    modalTitle.textContent = title;
    modalBody.innerHTML = '';
    renderFn(modalBody);
    modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
  }

  // Page Sorter & Page Navigation
  function syncPageUI() {
    const indicator = document.getElementById('btn-page-indicator');
    indicator.textContent = `${state.currentPageIndex + 1} / ${state.pages.length}`;
    updateUndoRedoButtons();
    if (!document.getElementById('page-drawer').classList.contains('hidden')) {
      renderPageDrawer();
    }
  }

  function switchToPage(idx) {
    if (idx < 0 || idx >= state.pages.length) return;
    state.currentPageIndex = idx;
    state.selectedIds.clear();
    Tools.updateSelectionActionBar();
    Renderer.renderAll();
    syncPageUI();
    scheduleAutosave();
  }

  function addNewPage() {
    const curTheme = currentPage().theme;
    const p = createPage(curTheme);
    state.pages.splice(state.currentPageIndex + 1, 0, p);
    switchToPage(state.currentPageIndex + 1);
    showToast(`Added Page ${state.currentPageIndex + 1}`);
  }

  function renderPageDrawer() {
    const drawer = document.getElementById('page-drawer');
    const list = document.getElementById('page-thumbnails');
    const count = document.getElementById('drawer-page-count');
    count.textContent = String(state.pages.length);
    list.innerHTML = '';

    state.pages.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = `page-thumb-card ${idx === state.currentPageIndex ? 'active' : ''}`;
      const thumbUrl = Renderer.renderPageThumbnail(p);
      card.innerHTML = `
        <img src="${thumbUrl}" alt="Page ${idx + 1}" />
        <div class="page-thumb-footer">
          <span>Page ${idx + 1}</span>
          ${state.pages.length > 1 ? `<button class="page-del-btn" title="Delete Page">&times;</button>` : ''}
        </div>
      `;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.page-del-btn')) {
          e.stopPropagation();
          state.pages.splice(idx, 1);
          if (state.currentPageIndex >= state.pages.length) state.currentPageIndex = state.pages.length - 1;
          switchToPage(state.currentPageIndex);
          return;
        }
        switchToPage(idx);
      });
      list.appendChild(card);
    });
  }

  function init() {
    // Dock tool clicks
    document.querySelectorAll('.dock-btn[data-tool]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectTool(btn.dataset.tool, true);
      });
    });

    // Non-tool popover triggers (Menu, Ruler, Subject, Toolbox)
    document.querySelectorAll('.dock-btn[data-popover]:not([data-tool])').forEach(btn => {
      btn.addEventListener('click', () => {
        openPopover(btn.dataset.popover, btn);
      });
    });

    // Side Quick Swatches
    document.querySelectorAll('.side-swatch').forEach(sw => {
      sw.addEventListener('click', () => {
        state.pen.color = sw.dataset.color;
        state.shape.strokeColor = sw.dataset.color;
        state.text.color = sw.dataset.color;
        syncColorIndicators();
        if (state.tool !== 'pen' && state.tool !== 'shape' && state.tool !== 'text') {
          selectTool('pen');
        }
      });
    });

    // Minimize / Restore Dock
    document.getElementById('btn-minimize').addEventListener('click', () => {
      bottomDock.classList.add('hidden');
      document.getElementById('side-palette').classList.add('hidden');
      restoreBtn.classList.remove('hidden');
      closePopover();
    });
    restoreBtn.addEventListener('click', () => {
      bottomDock.classList.remove('hidden');
      document.getElementById('side-palette').classList.remove('hidden');
      restoreBtn.classList.add('hidden');
    });

    // Undo / Redo
    document.getElementById('btn-undo').addEventListener('click', () => {
      if (undo()) Renderer.renderMain();
    });
    document.getElementById('btn-redo').addEventListener('click', () => {
      if (redo()) Renderer.renderMain();
    });

    // Page Navigation
    document.getElementById('btn-prev-page').addEventListener('click', () => switchToPage(state.currentPageIndex - 1));
    document.getElementById('btn-next-page').addEventListener('click', () => switchToPage(state.currentPageIndex + 1));
    document.getElementById('btn-add-page').addEventListener('click', addNewPage);
    document.getElementById('btn-drawer-add').addEventListener('click', addNewPage);
    document.getElementById('btn-page-indicator').addEventListener('click', () => {
      const drawer = document.getElementById('page-drawer');
      drawer.classList.toggle('hidden');
      if (!drawer.classList.contains('hidden')) renderPageDrawer();
    });
    document.querySelectorAll('[data-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.close).classList.add('hidden');
      });
    });

    // Zoom Badge Reset
    document.getElementById('zoom-badge').addEventListener('click', () => {
      currentPage().camera = { x: 0, y: 0, zoom: 1 };
      Renderer.renderAll();
    });

    // Stop Recording HUD button
    document.getElementById('btn-stop-rec').addEventListener('click', Toolbox.stopRecorder);

    // Modal Close
    document.getElementById('modal-close').addEventListener('click', closeModal);
    modalBackdrop.addEventListener('click', (e) => {
      if (e.target === modalBackdrop) closeModal();
    });

    // PDF / PPT Import Button
    document.getElementById('btn-open-doc').addEventListener('click', () => {
      closePopover();
      document.getElementById('file-open-doc').click();
    });

    document.getElementById('file-open-doc').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (window.Note3.Importer) {
        window.Note3.Importer.openDocumentModal(file);
      }
      e.target.value = '';
    });

    // File Imports (.note3, Insert Image, Background Image)
    document.getElementById('file-open-note').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          if (loadFromData(JSON.parse(reader.result))) {
            Renderer.renderAll();
            syncPageUI();
            showToast('Notebook loaded');
          } else {
            showToast('Invalid .note3 file');
          }
        } catch (err) {
          showToast('Could not parse file');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('file-insert-image').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 460;
          const scale = Math.min(1, maxW / img.width);
          const w = Math.round(img.width * scale);
          const h = Math.round(img.height * scale);
          const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2 - 20);
          const page = currentPage();
          pushHistory(page);
          page.objects.push({
            kind: 'image',
            id: uid('img'),
            x: c.x - w / 2,
            y: c.y - h / 2,
            w,
            h,
            src: reader.result
          });
          Renderer.renderMain();
          scheduleAutosave();
          showToast('Image added to board');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    document.getElementById('file-bg-image').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const page = currentPage();
          page.bgImage = { dataUrl: reader.result, width: img.width, height: img.height };
          Renderer.renderBackground();
          scheduleAutosave();
          showToast('Background image set');
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    syncColorIndicators();
    syncPageUI();
  }

  window.Note3.UI = {
    init,
    selectTool,
    openPopover,
    closePopover,
    openModal,
    closeModal,
    syncPageUI
  };
})();
