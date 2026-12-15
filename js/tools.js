/* Note 3 Smartboard — Interactive Pointer Engine, Pen, Eraser, Shapes, Select & Text */
(function () {
  window.Note3 = window.Note3 || {};
  const { state, currentPage, pushHistory, uid, screenToWorld, worldToScreen, showToast, Geometry, Renderer, scheduleAutosave } = window.Note3;

  const activeCanvas = document.getElementById('active-canvas');
  const editorLayer = document.getElementById('editor-layer');

  let eraserRing = null;
  let spacePressed = false;
  let instantEraseRadius = null; // non-null when erasing via right-click/palm/Alt/stylus without switching tools

  // Multi-touch tracking for pinch-to-zoom
  const activePointers = new Map();
  let pinchStart = null;

  // Interaction state
  let mode = null; // draw | erase | shape | select-drag | select-resize | marquee | pan | laser
  let dragStartWorld = null;
  let dragStartScreen = null;
  let lastPoint = null;
  let lastTimestamp = 0;
  let historySavedThisDrag = false;
  let originalSnapshots = new Map(); // id -> cloned obj for smooth drag/resize
  let resizeCorner = null;
  let resizeBaseBox = null;

  function ensureEraserRing() {
    if (!eraserRing) {
      eraserRing = document.createElement('div');
      eraserRing.className = 'eraser-cursor-ring hidden';
      document.body.appendChild(eraserRing);
    }
    return eraserRing;
  }

  function isInstantEraseEvent(e) {
    if (e.button === 2) return { active: true, palm: false };
    if (e.altKey && e.button === 0) return { active: true, palm: false };
    if (e.pointerType === 'eraser') return { active: true, palm: false };
    if (e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0)) return { active: true, palm: false };
    if (state.eraser.palmErase && e.pointerType === 'touch' && (e.width >= 85 || e.height >= 85)) {
      const palmSize = Math.max(state.eraser.size, Math.min(130, Math.max(e.width || 0, e.height || 0) * 1.1));
      return { active: true, palm: true, size: palmSize };
    }
    return { active: false, palm: false };
  }

  function updateEraserRing(sx, sy, visible, customSize = null) {
    const ring = ensureEraserRing();
    const shouldShow = visible && (state.tool === 'eraser' || mode === 'erase');
    if (!shouldShow) {
      ring.classList.add('hidden');
      return;
    }
    const baseSize = customSize || (state.eraser.mode === 'stroke' ? 24 : state.eraser.size);
    const size = baseSize * (customSize ? 1 : currentPage().camera.zoom);
    ring.style.width = `${Math.max(14, size)}px`;
    ring.style.height = `${Math.max(14, size)}px`;
    ring.style.left = `${sx}px`;
    ring.style.top = `${sy}px`;
    ring.classList.remove('hidden');
  }

  // Compute dynamic pressure from pointer hardware or velocity
  function computePressure(e, worldPt) {
    if (e.pointerType === 'pen' && e.pressure > 0 && e.pressure !== 0.5) {
      return Math.max(0.25, Math.min(1.2, e.pressure * 1.15));
    }
    const now = e.timeStamp || performance.now();
    if (!lastPoint) return 0.78;
    const dt = Math.max(1, now - lastTimestamp);
    const d = Math.hypot(worldPt.x - lastPoint.x, worldPt.y - lastPoint.y);
    const vel = d / dt; // px per ms
    // Faster movement -> thinner stroke; slower -> fuller stroke
    const targetP = Math.max(0.35, Math.min(1.05, 1.0 - vel * 0.24));
    const prevP = lastPoint.p || 0.78;
    return prevP * 0.65 + targetP * 0.35;
  }

  // Area eraser: split strokes cleanly around eraser circle
  function eraseAreaAt(wx, wy, radius) {
    const page = currentPage();
    let changed = false;
    const nextObjects = [];

    for (const obj of page.objects) {
      if (obj.kind !== 'stroke') {
        // For shapes/text/images: remove if center/hit inside eraser
        if (Geometry.hitTestObject(obj, wx, wy, radius * 0.5)) {
          changed = true;
          continue;
        }
        nextObjects.push(obj);
        continue;
      }

      const b = Geometry.getObjectBounds(obj);
      if (wx < b.x - radius || wx > b.x + b.w + radius || wy < b.y - radius || wy > b.y + b.h + radius) {
        nextObjects.push(obj);
        continue;
      }

      // Split stroke into contiguous segments outside eraser radius
      const pts = obj.points;
      const effR = radius + (obj.width || 4) * 0.35;
      let segments = [];
      let curSeg = [];
      let hitThisStroke = false;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const inside = Math.hypot(p.x - wx, p.y - wy) <= effR;
        if (inside) {
          hitThisStroke = true;
          if (curSeg.length >= 2) segments.push(curSeg);
          curSeg = [];
        } else {
          curSeg.push(p);
        }
      }
      if (curSeg.length >= 2) segments.push(curSeg);

      if (!hitThisStroke) {
        nextObjects.push(obj);
      } else {
        changed = true;
        for (const seg of segments) {
          nextObjects.push({
            ...obj,
            id: uid('str'),
            points: seg
          });
        }
      }
    }

    if (changed) {
      if (!historySavedThisDrag) {
        pushHistory(page);
        historySavedThisDrag = true;
      }
      page.objects = nextObjects;
      Renderer.renderMain();
    }
  }

  function eraseStrokeAt(wx, wy) {
    const page = currentPage();
    const tol = 12 / page.camera.zoom;
    const idx = page.objects.findIndex(o => Geometry.hitTestObject(o, wx, wy, tol));
    if (idx !== -1) {
      if (!historySavedThisDrag) {
        pushHistory(page);
        historySavedThisDrag = true;
      }
      page.objects.splice(idx, 1);
      Renderer.renderMain();
    }
  }

  // Selection floating action bar
  let selectionBar = null;
  function updateSelectionActionBar() {
    if (!selectionBar) {
      selectionBar = document.createElement('div');
      selectionBar.className = 'floating-widget hidden';
      selectionBar.style.cssText = 'display:flex;gap:4px;padding:5px 8px;border-radius:10px;min-width:auto;z-index:35;';
      selectionBar.innerHTML = `
        <button class="chip-btn" data-act="duplicate" title="Duplicate (Ctrl+D)">Copy</button>
        <button class="chip-btn" data-act="front" title="Bring Forward">Front</button>
        <button class="chip-btn" data-act="back" title="Send Backward">Back</button>
        <button class="chip-btn" data-act="delete" style="color:#f87171" title="Delete (Del)">Delete</button>
      `;
      selectionBar.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        handleSelectionAction(btn.dataset.act);
      });
      editorLayer.appendChild(selectionBar);
    }

    if (state.selectedIds.size === 0 || state.tool !== 'select') {
      selectionBar.classList.add('hidden');
      return;
    }

    const page = currentPage();
    let minX = Infinity, minY = Infinity, maxX = -Infinity;
    for (const o of page.objects) {
      if (!state.selectedIds.has(o.id)) continue;
      const b = Geometry.getObjectBounds(o);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
    }
    const topCenter = worldToScreen((minX + maxX) / 2, minY);
    selectionBar.classList.remove('hidden');
    const barW = selectionBar.offsetWidth || 210;
    selectionBar.style.left = `${Math.max(12, Math.min(window.innerWidth - barW - 12, topCenter.x - barW / 2))}px`;
    selectionBar.style.top = `${Math.max(12, topCenter.y - 48)}px`;
  }

  function handleSelectionAction(act) {
    const page = currentPage();
    if (state.selectedIds.size === 0) return;
    pushHistory(page);
    if (act === 'delete') {
      page.objects = page.objects.filter(o => !state.selectedIds.has(o.id));
      state.selectedIds.clear();
    } else if (act === 'duplicate') {
      const clones = [];
      const newIds = new Set();
      for (const o of page.objects) {
        if (!state.selectedIds.has(o.id)) continue;
        const copy = JSON.parse(JSON.stringify(o));
        copy.id = uid(o.kind);
        translateObject(copy, 26, 26);
        clones.push(copy);
        newIds.add(copy.id);
      }
      page.objects.push(...clones);
      state.selectedIds = newIds;
    } else if (act === 'front') {
      const rest = page.objects.filter(o => !state.selectedIds.has(o.id));
      const sel = page.objects.filter(o => state.selectedIds.has(o.id));
      page.objects = [...rest, ...sel];
    } else if (act === 'back') {
      const sel = page.objects.filter(o => state.selectedIds.has(o.id));
      const rest = page.objects.filter(o => !state.selectedIds.has(o.id));
      page.objects = [...sel, ...rest];
    }
    Renderer.renderMain();
    updateSelectionActionBar();
    scheduleAutosave();
  }

  function translateObject(obj, dx, dy) {
    if (obj.kind === 'stroke') {
      for (const p of obj.points) {
        p.x += dx;
        p.y += dy;
      }
    } else if (obj.kind === 'shape' && (obj.shapeType === 'line' || obj.shapeType === 'arrow' || obj.shapeType === 'doubleArrow' || obj.shapeType === 'dashedLine')) {
      obj.x += dx; obj.y += dy; obj.x2 += dx; obj.y2 += dy;
    } else if (obj.kind === 'mindmap') {
      for (const n of obj.nodes || []) {
        n.x += dx; n.y += dy;
      }
      obj.x += dx; obj.y += dy;
    } else {
      obj.x += dx; obj.y += dy;
    }
  }

  function scaleObject(obj, baseObj, oldBox, newBox) {
    const sx = newBox.w / Math.max(8, oldBox.w);
    const sy = newBox.h / Math.max(8, oldBox.h);
    if (obj.kind === 'stroke') {
      obj.points = baseObj.points.map(p => ({
        x: newBox.x + (p.x - oldBox.x) * sx,
        y: newBox.y + (p.y - oldBox.y) * sy,
        p: p.p
      }));
    } else if (obj.kind === 'shape' && (obj.shapeType === 'line' || obj.shapeType === 'arrow' || obj.shapeType === 'doubleArrow' || obj.shapeType === 'dashedLine')) {
      obj.x = newBox.x + (baseObj.x - oldBox.x) * sx;
      obj.y = newBox.y + (baseObj.y - oldBox.y) * sy;
      obj.x2 = newBox.x + (baseObj.x2 - oldBox.x) * sx;
      obj.y2 = newBox.y + (baseObj.y2 - oldBox.y) * sy;
    } else if (obj.kind === 'mindmap') {
      obj.nodes = baseObj.nodes.map(n => ({
        ...n,
        x: newBox.x + (n.x - oldBox.x) * sx,
        y: newBox.y + (n.y - oldBox.y) * sy,
        w: n.w * sx,
        h: n.h * sy
      }));
    } else {
      obj.x = newBox.x;
      obj.y = newBox.y;
      obj.w = Math.max(20, newBox.w);
      obj.h = Math.max(20, newBox.h);
      if (obj.kind === 'text') {
        obj.fontSize = Math.max(12, Math.round((baseObj.fontSize || 26) * sy));
      }
    }
  }

  function detectResizeHandle(wx, wy) {
    if (state.selectedIds.size !== 1) return null;
    const page = currentPage();
    const selId = Array.from(state.selectedIds)[0];
    const obj = page.objects.find(o => o.id === selId);
    if (!obj) return null;
    const b = Geometry.getObjectBounds(obj);
    const tol = 12 / page.camera.zoom;
    const corners = [
      { name: 'nw', x: b.x, y: b.y },
      { name: 'ne', x: b.x + b.w, y: b.y },
      { name: 'se', x: b.x + b.w, y: b.y + b.h },
      { name: 'sw', x: b.x, y: b.y + b.h }
    ];
    for (const c of corners) {
      if (Math.hypot(wx - c.x, wy - c.y) <= tol) {
        return { corner: c.name, obj, box: b };
      }
    }
    return null;
  }

  // Inline Text & Sticky Note Editor
  function openInlineTextEditor(wx, wy, existingObj = null) {
    // Close existing editor first
    const prev = editorLayer.querySelector('.inline-text-editor');
    if (prev) prev.blur();

    const cam = currentPage().camera;
    const sp = worldToScreen(wx, wy, cam);
    const isSticky = existingObj ? existingObj.kind === 'sticky' : state.text.mode === 'sticky';

    const ta = document.createElement('textarea');
    ta.className = 'inline-text-editor';
    ta.placeholder = isSticky ? 'Sticky note...' : 'Type text... (Ctrl+Enter to save)';
    ta.value = existingObj ? (existingObj.text || '') : '';
    const fontSize = existingObj ? (existingObj.fontSize || 22) : (isSticky ? 18 : state.text.fontSize);
    ta.style.left = `${sp.x}px`;
    ta.style.top = `${sp.y}px`;
    ta.style.fontSize = `${fontSize * cam.zoom}px`;
    ta.style.color = isSticky ? '#1e293b' : (existingObj ? existingObj.color : state.text.color);
    if (isSticky) {
      ta.style.background = existingObj ? existingObj.bgColor : state.text.stickyBg;
      ta.style.width = `${(existingObj ? existingObj.w : 210) * cam.zoom}px`;
      ta.style.height = `${(existingObj ? existingObj.h : 170) * cam.zoom}px`;
    } else {
      ta.style.width = '260px';
      ta.style.height = '76px';
    }

    editorLayer.appendChild(ta);
    setTimeout(() => ta.focus(), 10);

    let committed = false;
    function commit() {
      if (committed) return;
      committed = true;
      const val = ta.value.trim();
      ta.remove();
      const page = currentPage();
      if (existingObj) {
        if (val) {
          pushHistory(page);
          existingObj.text = val;
        }
      } else if (val) {
        pushHistory(page);
        if (isSticky) {
          page.objects.push({
            kind: 'sticky',
            id: uid('sticky'),
            x: wx,
            y: wy,
            w: 210,
            h: 170,
            text: val,
            bgColor: state.text.stickyBg,
            fontSize: 18
          });
        } else {
          page.objects.push({
            kind: 'text',
            id: uid('txt'),
            x: wx,
            y: wy,
            w: 180,
            h: 40,
            text: val,
            color: state.text.color,
            fontSize: state.text.fontSize
          });
        }
      }
      Renderer.renderMain();
      scheduleAutosave();
    }

    ta.addEventListener('blur', commit);
    ta.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        committed = true;
        ta.remove();
      } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        ta.blur();
      }
    });
  }

  function handlePointerDown(e) {
    // Close any open popover when interacting with canvas
    if (window.Note3.UI && state.activePopover) {
      window.Note3.UI.closePopover();
    }

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    activeCanvas.setPointerCapture(e.pointerId);

    // 2-finger touch gesture -> Pinch Zoom & Pan
    if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const cam = currentPage().camera;
      pinchStart = {
        dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
        camX: cam.x,
        camY: cam.y,
        zoom: cam.zoom
      };
      // Cancel transient single-finger draw
      Renderer.transientState.stroke = null;
      Renderer.transientState.shape = null;
      Renderer.renderActive();
      mode = 'pinch';
      return;
    }

    const sx = e.clientX;
    const sy = e.clientY;
    const wp = screenToWorld(sx, sy);
    dragStartWorld = wp;
    dragStartScreen = { x: sx, y: sy };
    historySavedThisDrag = false;

    // Instant Erase without selecting Eraser (Right-click, Alt+Drag, Stylus eraser, Palm touch)
    const instantErase = isInstantEraseEvent(e);
    if (instantErase.active) {
      mode = 'erase';
      instantEraseRadius = instantErase.palm ? instantErase.size : null;
      updateEraserRing(sx, sy, true, instantEraseRadius);
      if (instantErase.palm || state.eraser.mode === 'area') {
        const rad = (instantEraseRadius ? instantEraseRadius / currentPage().camera.zoom : state.eraser.size) / 2;
        eraseAreaAt(wp.x, wp.y, rad);
      } else {
        eraseStrokeAt(wp.x, wp.y);
      }
      return;
    }

    // Middle mouse or Spacebar or Pan tool
    if (e.button === 1 || spacePressed || state.tool === 'pan') {
      mode = 'pan';
      const cam = currentPage().camera;
      pinchStart = { camX: cam.x, camY: cam.y };
      return;
    }

    if (e.button !== 0) return;

    if (state.tool === 'pen') {
      if (state.pen.style === 'laser') {
        mode = 'laser';
        Renderer.transientState.laserTrail.push({ x: wp.x, y: wp.y, t: performance.now() });
        Renderer.startLaserLoop();
        return;
      }

      mode = 'draw';
      const snapped = window.Note3.Instruments ? window.Note3.Instruments.snapPointToActiveEdge(wp.x, wp.y) : wp;
      lastTimestamp = e.timeStamp || performance.now();
      const p0 = { x: snapped.x, y: snapped.y, p: e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.78 };
      lastPoint = p0;
      Renderer.transientState.stroke = {
        kind: 'stroke',
        id: uid('str'),
        style: state.pen.style,
        color: state.pen.color,
        width: state.pen.style === 'highlighter' ? Math.max(18, state.pen.width * 3.2) : state.pen.width,
        points: [p0],
        snappedEdge: snapped.edge || null
      };
      Renderer.renderActive();
      return;
    }

    if (state.tool === 'eraser') {
      mode = 'erase';
      updateEraserRing(sx, sy, true);
      if (state.eraser.mode === 'stroke') eraseStrokeAt(wp.x, wp.y);
      else eraseAreaAt(wp.x, wp.y, state.eraser.size / 2);
      return;
    }

    if (state.tool === 'shape') {
      mode = 'shape';
      Renderer.transientState.shape = {
        kind: 'shape',
        id: uid('shp'),
        shapeType: state.shape.type,
        x: wp.x,
        y: wp.y,
        x2: wp.x,
        y2: wp.y,
        w: 0,
        h: 0,
        strokeColor: state.shape.strokeColor,
        fillColor: state.shape.fillColor,
        width: state.shape.width
      };
      Renderer.renderActive();
      return;
    }

    if (state.tool === 'text') {
      // Check if clicking existing text/sticky to edit
      const page = currentPage();
      const hit = [...page.objects].reverse().find(o => (o.kind === 'text' || o.kind === 'sticky') && Geometry.hitTestObject(o, wp.x, wp.y, 6));
      openInlineTextEditor(hit ? hit.x : wp.x, hit ? hit.y : wp.y, hit || null);
      return;
    }

    if (state.tool === 'select') {
      const page = currentPage();
      const handle = detectResizeHandle(wp.x, wp.y);
      if (handle) {
        mode = 'select-resize';
        resizeCorner = handle.corner;
        resizeBaseBox = { ...handle.box };
        originalSnapshots.clear();
        originalSnapshots.set(handle.obj.id, JSON.parse(JSON.stringify(handle.obj)));
        return;
      }

      const tol = 10 / page.camera.zoom;
      const hit = [...page.objects].reverse().find(o => Geometry.hitTestObject(o, wp.x, wp.y, tol));
      if (hit) {
        if (e.shiftKey) {
          if (state.selectedIds.has(hit.id)) state.selectedIds.delete(hit.id);
          else state.selectedIds.add(hit.id);
        } else if (!state.selectedIds.has(hit.id)) {
          state.selectedIds.clear();
          state.selectedIds.add(hit.id);
        }
        mode = 'select-drag';
        originalSnapshots.clear();
        for (const o of page.objects) {
          if (state.selectedIds.has(o.id)) {
            originalSnapshots.set(o.id, JSON.parse(JSON.stringify(o)));
          }
        }
        Renderer.renderMain();
        updateSelectionActionBar();
      } else {
        if (!e.shiftKey) state.selectedIds.clear();
        mode = 'marquee';
        Renderer.transientState.marquee = { x: wp.x, y: wp.y, w: 0, h: 0 };
        Renderer.renderMain();
        Renderer.renderActive();
        updateSelectionActionBar();
      }
    }
  }

  function handlePointerMove(e) {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    updateEraserRing(e.clientX, e.clientY, state.tool === 'eraser' || mode === 'erase', instantEraseRadius);

    if (mode === 'pinch' && activePointers.size >= 2 && pinchStart) {
      const pts = Array.from(activePointers.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const page = currentPage();
      const newZoom = Math.max(0.2, Math.min(4.0, pinchStart.zoom * (curDist / Math.max(10, pinchStart.dist))));
      const worldMidX = (pinchStart.midX - pinchStart.camX) / pinchStart.zoom;
      const worldMidY = (pinchStart.midY - pinchStart.camY) / pinchStart.zoom;
      page.camera.zoom = newZoom;
      page.camera.x = midX - worldMidX * newZoom;
      page.camera.y = midY - worldMidY * newZoom;
      Renderer.renderAll();
      return;
    }

    if (!mode) return;

    if (mode === 'pan' && pinchStart) {
      const page = currentPage();
      page.camera.x = pinchStart.camX + (e.clientX - dragStartScreen.x);
      page.camera.y = pinchStart.camY + (e.clientY - dragStartScreen.y);
      Renderer.renderAll();
      updateSelectionActionBar();
      return;
    }

    if (mode === 'laser') {
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of events) {
        const wp = screenToWorld(ce.clientX, ce.clientY);
        Renderer.transientState.laserTrail.push({ x: wp.x, y: wp.y, t: performance.now() });
      }
      Renderer.startLaserLoop();
      return;
    }

    if (mode === 'draw' && Renderer.transientState.stroke) {
      const str = Renderer.transientState.stroke;
      const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of events) {
        let wp = screenToWorld(ce.clientX, ce.clientY);
        if (str.snappedEdge && window.Note3.Instruments) {
          wp = window.Note3.Instruments.projectOntoEdge(wp.x, wp.y, str.snappedEdge);
        }
        if (lastPoint && Math.hypot(wp.x - lastPoint.x, wp.y - lastPoint.y) < 1.2) continue;
        const p = computePressure(ce, wp);
        const pt = { x: wp.x, y: wp.y, p };
        str.points.push(pt);
        lastPoint = pt;
        lastTimestamp = ce.timeStamp || performance.now();
      }
      Renderer.renderActive();
      return;
    }

    const wp = screenToWorld(e.clientX, e.clientY);

    if (mode === 'erase') {
      if (instantEraseRadius || state.eraser.mode === 'area') {
        const rad = (instantEraseRadius ? instantEraseRadius / currentPage().camera.zoom : state.eraser.size) / 2;
        eraseAreaAt(wp.x, wp.y, rad);
      } else {
        eraseStrokeAt(wp.x, wp.y);
      }
      return;
    }

    if (mode === 'shape' && Renderer.transientState.shape) {
      const shp = Renderer.transientState.shape;
      let dx = wp.x - dragStartWorld.x;
      let dy = wp.y - dragStartWorld.y;
      if (e.shiftKey) {
        if (shp.shapeType === 'line' || shp.shapeType === 'arrow' || shp.shapeType === 'doubleArrow' || shp.shapeType === 'dashedLine') {
          const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          const len = Math.hypot(dx, dy);
          dx = len * Math.cos(ang);
          dy = len * Math.sin(ang);
        } else {
          const s = Math.max(Math.abs(dx), Math.abs(dy));
          dx = Math.sign(dx || 1) * s;
          dy = Math.sign(dy || 1) * s;
        }
      }
      shp.x2 = dragStartWorld.x + dx;
      shp.y2 = dragStartWorld.y + dy;
      shp.w = dx;
      shp.h = dy;
      Renderer.renderActive();
      return;
    }

    if (mode === 'select-drag') {
      const dx = wp.x - dragStartWorld.x;
      const dy = wp.y - dragStartWorld.y;
      if (Math.hypot(dx, dy) > 2 && !historySavedThisDrag) {
        pushHistory(currentPage());
        historySavedThisDrag = true;
      }
      const page = currentPage();
      for (const obj of page.objects) {
        const snap = originalSnapshots.get(obj.id);
        if (!snap) continue;
        const copy = JSON.parse(JSON.stringify(snap));
        translateObject(copy, dx, dy);
        Object.assign(obj, copy);
      }
      Renderer.renderMain();
      updateSelectionActionBar();
      return;
    }

    if (mode === 'select-resize' && resizeBaseBox) {
      const page = currentPage();
      const selId = Array.from(state.selectedIds)[0];
      const obj = page.objects.find(o => o.id === selId);
      const snap = originalSnapshots.get(selId);
      if (obj && snap) {
        if (!historySavedThisDrag) {
          pushHistory(page);
          historySavedThisDrag = true;
        }
        let { x, y, w, h } = resizeBaseBox;
        const dx = wp.x - dragStartWorld.x;
        const dy = wp.y - dragStartWorld.y;
        if (resizeCorner.includes('e')) w = Math.max(20, w + dx);
        if (resizeCorner.includes('s')) h = Math.max(20, h + dy);
        if (resizeCorner.includes('w')) {
          const nw = Math.max(20, w - dx);
          x = x + (w - nw);
          w = nw;
        }
        if (resizeCorner.includes('n')) {
          const nh = Math.max(20, h - dy);
          y = y + (h - nh);
          h = nh;
        }
        scaleObject(obj, snap, resizeBaseBox, { x, y, w, h });
        Renderer.renderMain();
        updateSelectionActionBar();
      }
      return;
    }

    if (mode === 'marquee' && Renderer.transientState.marquee) {
      const x = Math.min(dragStartWorld.x, wp.x);
      const y = Math.min(dragStartWorld.y, wp.y);
      const w = Math.abs(wp.x - dragStartWorld.x);
      const h = Math.abs(wp.y - dragStartWorld.y);
      Renderer.transientState.marquee = { x, y, w, h };
      Renderer.renderActive();
    }
  }

  function handlePointerUp(e) {
    activePointers.delete(e.pointerId);
    if (mode === 'pinch') {
      if (activePointers.size < 2) {
        mode = null;
        pinchStart = null;
      }
      return;
    }

    const page = currentPage();

    if (mode === 'draw' && Renderer.transientState.stroke) {
      const str = Renderer.transientState.stroke;
      Renderer.transientState.stroke = null;
      if (str.points.length >= 1) {
        pushHistory(page);
        let added = str;
        if (str.style === 'smart' && !str.snappedEdge) {
          const recognized = Geometry.recognizeShape(str.points, str.color, str.width);
          if (recognized) {
            added = { ...recognized, id: uid('shp') };
            showToast(`Smart Shape: ${recognized.shapeType}`, 1400);
          }
        }
        page.objects.push(added);
        Renderer.renderMain();
      }
      Renderer.renderActive();
    } else if (mode === 'shape' && Renderer.transientState.shape) {
      const shp = Renderer.transientState.shape;
      Renderer.transientState.shape = null;
      const size = Math.hypot(shp.w, shp.h);
      if (size > 6) {
        pushHistory(page);
        page.objects.push(shp);
        Renderer.renderMain();
      }
      Renderer.renderActive();
    } else if (mode === 'marquee' && Renderer.transientState.marquee) {
      const m = Renderer.transientState.marquee;
      Renderer.transientState.marquee = null;
      if (m.w > 4 || m.h > 4) {
        for (const o of page.objects) {
          if (Geometry.rectsIntersect(m, Geometry.getObjectBounds(o))) {
            state.selectedIds.add(o.id);
          }
        }
      }
      Renderer.renderMain();
      Renderer.renderActive();
      updateSelectionActionBar();
    } else if (mode === 'select-drag' || mode === 'select-resize' || mode === 'erase') {
      if (historySavedThisDrag) scheduleAutosave();
    }

    mode = null;
    lastPoint = null;
    pinchStart = null;
    instantEraseRadius = null;
    updateEraserRing(e.clientX, e.clientY, state.tool === 'eraser');
  }

  function handleDoubleClick(e) {
    if (state.tool !== 'select') return;
    const wp = screenToWorld(e.clientX, e.clientY);
    const page = currentPage();
    const hit = [...page.objects].reverse().find(o => Geometry.hitTestObject(o, wp.x, wp.y, 8));
    if (!hit) return;

    if (hit.kind === 'text' || hit.kind === 'sticky') {
      openInlineTextEditor(hit.x, hit.y, hit);
    } else if (hit.kind === 'mindmap' && window.Note3.Toolbox) {
      window.Note3.Toolbox.openMindMapEditor(hit);
    }
  }

  function handleWheel(e) {
    e.preventDefault();
    const page = currentPage();
    const cam = page.camera;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const newZoom = Math.max(0.2, Math.min(4.0, cam.zoom * factor));
    const wx = (e.clientX - cam.x) / cam.zoom;
    const wy = (e.clientY - cam.y) / cam.zoom;
    cam.zoom = newZoom;
    cam.x = e.clientX - wx * newZoom;
    cam.y = e.clientY - wy * newZoom;
    Renderer.renderAll();
    updateSelectionActionBar();
  }

  function init() {
    activeCanvas.addEventListener('pointerdown', handlePointerDown);
    activeCanvas.addEventListener('pointermove', handlePointerMove);
    activeCanvas.addEventListener('pointerup', handlePointerUp);
    activeCanvas.addEventListener('pointercancel', handlePointerUp);
    activeCanvas.addEventListener('pointerleave', () => updateEraserRing(0, 0, false));
    activeCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
    activeCanvas.addEventListener('dblclick', handleDoubleClick);
    activeCanvas.addEventListener('wheel', handleWheel, { passive: false });

    // Drag & Drop PDF, PPT/PPTX, .note3, or Images directly onto board
    activeCanvas.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    activeCanvas.addEventListener('drop', (e) => {
      e.preventDefault();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      if (window.Note3.Importer) {
        window.Note3.Importer.handleDroppedOrSelectedFile(file);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') {
        spacePressed = true;
        activeCanvas.style.cursor = 'grab';
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (window.Note3.redo()) Renderer.renderMain();
        } else {
          if (window.Note3.undo()) Renderer.renderMain();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        if (window.Note3.redo()) Renderer.renderMain();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (state.selectedIds.size > 0) {
          e.preventDefault();
          handleSelectionAction('duplicate');
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedIds.size > 0) {
          e.preventDefault();
          handleSelectionAction('delete');
        }
      } else if (e.key.toLowerCase() === 'v') {
        window.Note3.UI && window.Note3.UI.selectTool('select');
      } else if (e.key.toLowerCase() === 'p') {
        window.Note3.UI && window.Note3.UI.selectTool('pen');
      } else if (e.key.toLowerCase() === 'e') {
        window.Note3.UI && window.Note3.UI.selectTool('eraser');
      } else if (e.key.toLowerCase() === 's' && !e.ctrlKey) {
        window.Note3.UI && window.Note3.UI.selectTool('shape');
      } else if (e.key.toLowerCase() === 't') {
        window.Note3.UI && window.Note3.UI.selectTool('text');
      } else if (e.key.toLowerCase() === 'h') {
        window.Note3.UI && window.Note3.UI.selectTool('pan');
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        spacePressed = false;
        activeCanvas.style.cursor = '';
      }
    });
  }

  window.Note3.Tools = {
    init,
    updateSelectionActionBar,
    openInlineTextEditor
  };
})();
