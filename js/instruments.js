/* Note 3 Smartboard — Interactive Geometry Instruments (Ruler, Protractor, Set Squares, Compass) */
(function () {
  window.Note3 = window.Note3 || {};
  const { state, currentPage, pushHistory, uid, screenToWorld, showToast, Renderer, scheduleAutosave } = window.Note3;

  const geoLayer = document.getElementById('geometry-layer');
  const activeInstruments = new Map(); // type -> state object

  function toggleInstrument(type) {
    if (activeInstruments.has(type)) {
      removeInstrument(type);
      return false;
    }
    spawnInstrument(type);
    return true;
  }

  function removeInstrument(type) {
    const inst = activeInstruments.get(type);
    if (inst && inst.el) inst.el.remove();
    activeInstruments.delete(type);
  }

  function hasInstrument(type) {
    return activeInstruments.has(type);
  }

  function spawnInstrument(type) {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2 - 30;

    if (type === 'ruler') {
      const inst = { type, x: cx - 230, y: cy - 38, w: 460, h: 76, angle: 0 };
      inst.el = buildRulerEl(inst);
      activeInstruments.set(type, inst);
      geoLayer.appendChild(inst.el);
      updateTransform(inst);
    } else if (type === 'protractor') {
      const inst = { type, x: cx - 170, y: cy - 105, w: 340, h: 185, angle: 0 };
      inst.el = buildProtractorEl(inst);
      activeInstruments.set(type, inst);
      geoLayer.appendChild(inst.el);
      updateTransform(inst);
    } else if (type === 'setsquare45' || type === 'setsquare30') {
      const w = 260;
      const h = type === 'setsquare45' ? 260 : 185;
      const inst = { type, x: cx - w / 2, y: cy - h / 2, w, h, angle: 0 };
      inst.el = buildSetSquareEl(inst);
      activeInstruments.set(type, inst);
      geoLayer.appendChild(inst.el);
      updateTransform(inst);
    } else if (type === 'compass') {
      const inst = { type, cx, cy, radius: 130, angle: -Math.PI / 4, drawing: false, strokePts: [] };
      inst.el = buildCompassEl(inst);
      activeInstruments.set(type, inst);
      geoLayer.appendChild(inst.el);
      renderCompassEl(inst);
    }
    showToast(`Added ${type === 'setsquare45' ? '45° Set Square' : type === 'setsquare30' ? '30°/60° Set Square' : type}`, 1400);
  }

  function updateTransform(inst) {
    inst.el.style.left = `${inst.x}px`;
    inst.el.style.top = `${inst.y}px`;
    inst.el.style.width = `${inst.w}px`;
    inst.el.style.height = `${inst.h}px`;
    inst.el.style.transform = `rotate(${inst.angle}deg)`;
  }

  function attachDragAndRotate(inst, el, rotHandle, angleBadge) {
    let dragMode = null;
    let startX = 0, startY = 0, origX = 0, origY = 0, startAng = 0, baseAng = 0;

    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.geo-close-btn')) return;
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      if (e.target === rotHandle) {
        dragMode = 'rotate';
        const cx = inst.x + inst.w / 2;
        const cy = inst.y + inst.h / 2;
        startAng = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
        baseAng = inst.angle;
      } else {
        dragMode = 'move';
        startX = e.clientX;
        startY = e.clientY;
        origX = inst.x;
        origY = inst.y;
      }
    });

    el.addEventListener('pointermove', (e) => {
      if (!dragMode) return;
      if (dragMode === 'move') {
        inst.x = origX + (e.clientX - startX);
        inst.y = origY + (e.clientY - startY);
        updateTransform(inst);
      } else if (dragMode === 'rotate') {
        const cx = inst.x + inst.w / 2;
        const cy = inst.y + inst.h / 2;
        const curAng = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
        let next = baseAng + (curAng - startAng);
        if (e.shiftKey) next = Math.round(next / 15) * 15;
        inst.angle = next;
        if (angleBadge) angleBadge.textContent = `${Math.round(((next % 360) + 360) % 360)}°`;
        updateTransform(inst);
      }
    });

    el.addEventListener('pointerup', () => { dragMode = null; });
    el.addEventListener('pointercancel', () => { dragMode = null; });
  }

  function buildRulerEl(inst) {
    const el = document.createElement('div');
    el.className = 'geo-instrument';
    el.style.cursor = 'move';

    // Crisp SVG ruler with cm/mm ticks
    let ticks = '';
    const cmPx = 30;
    const totalCm = Math.floor((inst.w - 20) / cmPx);
    for (let mm = 0; mm <= totalCm * 10; mm++) {
      const x = 10 + mm * (cmPx / 10);
      const isCm = mm % 10 === 0;
      const isHalf = mm % 5 === 0 && !isCm;
      const h = isCm ? 20 : isHalf ? 13 : 8;
      ticks += `<line x1="${x}" y1="0" x2="${x}" y2="${h}" stroke="#e2e8f0" stroke-width="${isCm ? 1.5 : 1}"/>`;
      if (isCm) {
        ticks += `<text x="${x}" y="33" fill="#e2e8f0" font-size="11" font-family="Segoe UI" text-anchor="middle">${mm / 10}</text>`;
      }
    }

    el.innerHTML = `
      <svg width="${inst.w}" height="${inst.h}" viewBox="0 0 ${inst.w} ${inst.h}">
        <rect x="0.5" y="0.5" width="${inst.w - 1}" height="${inst.h - 1}" rx="6" fill="rgba(56, 189, 248, 0.2)" stroke="rgba(186, 230, 253, 0.75)" stroke-width="1.5"/>
        ${ticks}
        <text x="${inst.w / 2}" y="${inst.h - 14}" fill="rgba(255,255,255,0.72)" font-size="11" font-family="Segoe UI" text-anchor="middle">0° — Snap Pen near top edge</text>
      </svg>
      <button class="geo-close-btn" title="Remove Ruler">&times;</button>
      <div class="geo-rotate-handle" style="right:14px;bottom:-14px;" title="Drag to Rotate">&#8635;</div>
    `;

    const badge = el.querySelector('text:last-of-type');
    el.querySelector('.geo-close-btn').addEventListener('click', () => removeInstrument('ruler'));
    const rotHandle = el.querySelector('.geo-rotate-handle');
    attachDragAndRotate(inst, el, rotHandle, {
      set textContent(v) { badge.textContent = `${v} — Snap Pen near top edge`; }
    });
    return el;
  }

  function buildProtractorEl(inst) {
    const el = document.createElement('div');
    el.className = 'geo-instrument';
    el.style.cursor = 'move';
    const cx = inst.w / 2;
    const cy = inst.h - 18;
    const R = 152;

    let ticks = '';
    for (let deg = 0; deg <= 180; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const is10 = deg % 10 === 0;
      const rIn = is10 ? R - 18 : R - 10;
      const x1 = cx + R * Math.cos(Math.PI - rad);
      const y1 = cy - R * Math.sin(Math.PI - rad);
      const x2 = cx + rIn * Math.cos(Math.PI - rad);
      const y2 = cy - rIn * Math.sin(Math.PI - rad);
      ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#e2e8f0" stroke-width="${is10 ? 1.4 : 0.8}"/>`;
      if (deg % 30 === 0) {
        const lx = cx + (R - 30) * Math.cos(Math.PI - rad);
        const ly = cy - (R - 30) * Math.sin(Math.PI - rad);
        ticks += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" fill="#f8fafc" font-size="10" font-weight="600" font-family="Segoe UI" text-anchor="middle">${deg}°</text>`;
      }
    }

    el.innerHTML = `
      <svg width="${inst.w}" height="${inst.h}" viewBox="0 0 ${inst.w} ${inst.h}">
        <path d="M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy} L ${cx + R} ${cy + 14} L ${cx - R} ${cy + 14} Z" fill="rgba(56, 189, 248, 0.2)" stroke="rgba(186, 230, 253, 0.8)" stroke-width="1.5"/>
        <path d="M ${cx - 65} ${cy} A 65 65 0 0 1 ${cx + 65} ${cy}" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
        <circle cx="${cx}" cy="${cy}" r="3.5" fill="#fde047"/>
        <line x1="${cx - R}" y1="${cy}" x2="${cx + R}" y2="${cy}" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>
        ${ticks}
      </svg>
      <button class="geo-close-btn" title="Remove Protractor">&times;</button>
      <div class="geo-rotate-handle" style="left:50%;top:-14px;transform:translateX(-50%);" title="Drag to Rotate">&#8635;</div>
    `;

    el.querySelector('.geo-close-btn').addEventListener('click', () => removeInstrument('protractor'));
    attachDragAndRotate(inst, el, el.querySelector('.geo-rotate-handle'), null);
    return el;
  }

  function buildSetSquareEl(inst) {
    const el = document.createElement('div');
    el.className = 'geo-instrument';
    el.style.cursor = 'move';
    const w = inst.w;
    const h = inst.h;
    const label = inst.type === 'setsquare45' ? '45° / 45° / 90°' : '30° / 60° / 90°';

    el.innerHTML = `
      <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
        <polygon points="4,4 4,${h - 4} ${w - 4},${h - 4}" fill="rgba(56, 189, 248, 0.2)" stroke="rgba(186, 230, 253, 0.85)" stroke-width="1.5" stroke-linejoin="round"/>
        <polygon points="36,${h * 0.42} 36,${h - 32} ${w * 0.56},${h - 32}" fill="rgba(15, 23, 42, 0.18)" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
        <text x="44" y="${h - 42}" fill="#e2e8f0" font-size="11" font-weight="600" font-family="Segoe UI">${label}</text>
      </svg>
      <button class="geo-close-btn" title="Remove Set Square">&times;</button>
      <div class="geo-rotate-handle" style="right:-12px;bottom:-12px;" title="Drag to Rotate">&#8635;</div>
    `;

    el.querySelector('.geo-close-btn').addEventListener('click', () => removeInstrument(inst.type));
    attachDragAndRotate(inst, el, el.querySelector('.geo-rotate-handle'), null);
    return el;
  }

  // Interactive Compass: Pivot center, Radius adjuster, Pencil Sweep that draws arcs!
  function buildCompassEl(inst) {
    const el = document.createElement('div');
    el.className = 'geo-instrument';
    el.style.inset = '0';
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.pointerEvents = 'none';

    el.innerHTML = `
      <svg class="compass-svg" width="100%" height="100%" style="position:absolute;inset:0;pointer-events:none;"></svg>
      <div class="compass-pivot" title="Drag Pivot Point" style="position:absolute;width:24px;height:24px;border-radius:50%;background:#f59e0b;border:2px solid #fff;transform:translate(-50%,-50%);cursor:move;pointer-events:auto;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#0f172a;">+</div>
      <div class="compass-tip" title="Drag to Draw Arc (Hold Shift to resize radius)" style="position:absolute;width:28px;height:28px;border-radius:50%;background:#22c55e;border:2px solid #fff;transform:translate(-50%,-50%);cursor:grab;pointer-events:auto;display:flex;align-items:center;justify-content:center;font-size:12px;color:#052e16;font-weight:700;">&#9998;</div>
      <div class="compass-controls" style="position:absolute;pointer-events:auto;display:flex;align-items:center;gap:6px;background:rgba(23,28,36,0.92);border:1px solid rgba(255,255,255,0.16);padding:4px 8px;border-radius:999px;transform:translate(-50%,-160%);">
        <span class="compass-radius-lbl" style="font-size:11px;font-weight:600;">R: 4.3 cm</span>
        <button class="chip-btn compass-mode-btn" style="padding:2px 7px;font-size:11px;">Draw Arc</button>
        <button class="page-del-btn compass-close-btn" title="Remove Compass">&times;</button>
      </div>
    `;

    const pivotEl = el.querySelector('.compass-pivot');
    const tipEl = el.querySelector('.compass-tip');
    const ctrlEl = el.querySelector('.compass-controls');
    const modeBtn = el.querySelector('.compass-mode-btn');
    let drawMode = true; // true = sweep draws ink; false = adjust radius

    modeBtn.addEventListener('click', () => {
      drawMode = !drawMode;
      modeBtn.textContent = drawMode ? 'Draw Arc' : 'Set Radius';
      modeBtn.style.background = drawMode ? 'rgba(34,197,94,0.22)' : 'rgba(56,189,248,0.22)';
    });

    el.querySelector('.compass-close-btn').addEventListener('click', () => removeInstrument('compass'));

    // Move pivot
    let draggingPivot = false;
    pivotEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      draggingPivot = true;
      pivotEl.setPointerCapture(e.pointerId);
    });
    pivotEl.addEventListener('pointermove', (e) => {
      if (!draggingPivot) return;
      inst.cx = e.clientX;
      inst.cy = e.clientY;
      renderCompassEl(inst);
    });
    pivotEl.addEventListener('pointerup', () => { draggingPivot = false; });

    // Sweep / Resize tip
    let draggingTip = false;
    let lastSweepAngle = 0;
    let sweepPts = [];
    tipEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      draggingTip = true;
      tipEl.setPointerCapture(e.pointerId);
      const isResize = !drawMode || e.shiftKey;
      if (!isResize) {
        lastSweepAngle = inst.angle;
        const sx = inst.cx + inst.radius * Math.cos(inst.angle);
        const sy = inst.cy + inst.radius * Math.sin(inst.angle);
        const wp = screenToWorld(sx, sy);
        sweepPts = [{ x: wp.x, y: wp.y, p: 0.8 }];
        Renderer.transientState.stroke = {
          kind: 'stroke',
          id: uid('arc'),
          style: 'marker',
          color: state.pen.color,
          width: state.pen.width,
          points: sweepPts
        };
      }
    });

    tipEl.addEventListener('pointermove', (e) => {
      if (!draggingTip) return;
      const dx = e.clientX - inst.cx;
      const dy = e.clientY - inst.cy;
      const newAng = Math.atan2(dy, dx);
      const isResize = !drawMode || e.shiftKey;

      if (isResize) {
        inst.radius = Math.max(36, Math.min(420, Math.hypot(dx, dy)));
        inst.angle = newAng;
      } else {
        // Interpolate smooth arc steps between lastSweepAngle and newAng
        let delta = newAng - lastSweepAngle;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.04));
        for (let i = 1; i <= steps; i++) {
          const a = lastSweepAngle + (delta * i) / steps;
          const sx = inst.cx + inst.radius * Math.cos(a);
          const sy = inst.cy + inst.radius * Math.sin(a);
          const wp = screenToWorld(sx, sy);
          sweepPts.push({ x: wp.x, y: wp.y, p: 0.8 });
        }
        lastSweepAngle = newAng;
        inst.angle = newAng;
        Renderer.renderActive();
      }
      renderCompassEl(inst);
    });

    tipEl.addEventListener('pointerup', () => {
      if (!draggingTip) return;
      draggingTip = false;
      if (Renderer.transientState.stroke && sweepPts.length >= 2) {
        const page = currentPage();
        pushHistory(page);
        page.objects.push(Renderer.transientState.stroke);
        Renderer.transientState.stroke = null;
        Renderer.renderMain();
        Renderer.renderActive();
        scheduleAutosave();
      } else {
        Renderer.transientState.stroke = null;
      }
      sweepPts = [];
    });

    return el;
  }

  function renderCompassEl(inst) {
    const svg = inst.el.querySelector('.compass-svg');
    const pivotEl = inst.el.querySelector('.compass-pivot');
    const tipEl = inst.el.querySelector('.compass-tip');
    const ctrlEl = inst.el.querySelector('.compass-controls');
    const lbl = inst.el.querySelector('.compass-radius-lbl');

    const tx = inst.cx + inst.radius * Math.cos(inst.angle);
    const ty = inst.cy + inst.radius * Math.sin(inst.angle);
    const midX = (inst.cx + tx) / 2;
    const midY = (inst.cy + ty) / 2;
    const hingeX = midX - Math.sin(inst.angle) * 58;
    const hingeY = midY + Math.cos(inst.angle) * 58;

    pivotEl.style.left = `${inst.cx}px`;
    pivotEl.style.top = `${inst.cy}px`;
    tipEl.style.left = `${tx}px`;
    tipEl.style.top = `${ty}px`;
    ctrlEl.style.left = `${inst.cx}px`;
    ctrlEl.style.top = `${inst.cy}px`;
    lbl.textContent = `R: ${(inst.radius / 30).toFixed(1)} cm`;

    svg.innerHTML = `
      <circle cx="${inst.cx}" cy="${inst.cy}" r="${inst.radius}" fill="none" stroke="rgba(56,189,248,0.28)" stroke-dasharray="6 5" stroke-width="1.5"/>
      <line x1="${inst.cx}" y1="${inst.cy}" x2="${hingeX}" y2="${hingeY}" stroke="#cbd5e1" stroke-width="5" stroke-linecap="round"/>
      <line x1="${hingeX}" y1="${hingeY}" x2="${tx}" y2="${ty}" stroke="#94a3b8" stroke-width="5" stroke-linecap="round"/>
      <circle cx="${hingeX}" cy="${hingeY}" r="7" fill="#38bdf8" stroke="#fff" stroke-width="2"/>
    `;
  }

  // Straight-Edge Snapping for Ruler & Set Squares
  function getActiveStraightEdges() {
    const edges = [];
    for (const inst of activeInstruments.values()) {
      if (inst.type === 'ruler') {
        const cx = inst.x + inst.w / 2;
        const cy = inst.y + inst.h / 2;
        const rad = (inst.angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        // Top edge in screen coordinates
        const p1s = { x: cx + (-inst.w / 2) * cos - (-inst.h / 2) * sin, y: cy + (-inst.w / 2) * sin + (-inst.h / 2) * cos };
        const p2s = { x: cx + (inst.w / 2) * cos - (-inst.h / 2) * sin, y: cy + (inst.w / 2) * sin + (-inst.h / 2) * cos };
        edges.push({ a: screenToWorld(p1s.x, p1s.y), b: screenToWorld(p2s.x, p2s.y) });
      } else if (inst.type === 'setsquare45' || inst.type === 'setsquare30') {
        const cx = inst.x + inst.w / 2;
        const cy = inst.y + inst.h / 2;
        const rad = (inst.angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const rot = (lx, ly) => screenToWorld(cx + lx * cos - ly * sin, cy + lx * sin + ly * cos);
        const A = rot(-inst.w / 2 + 4, -inst.h / 2 + 4);
        const B = rot(-inst.w / 2 + 4, inst.h / 2 - 4);
        const C = rot(inst.w / 2 - 4, inst.h / 2 - 4);
        edges.push({ a: A, b: B }, { a: B, b: C }, { a: A, b: C });
      }
    }
    return edges;
  }

  function projectOntoEdge(wx, wy, edge) {
    const dx = edge.b.x - edge.a.x;
    const dy = edge.b.y - edge.a.y;
    const lenSq = dx * dx + dy * dy || 1;
    let t = ((wx - edge.a.x) * dx + (wy - edge.a.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return { x: edge.a.x + t * dx, y: edge.a.y + t * dy };
  }

  function snapPointToActiveEdge(wx, wy) {
    const edges = getActiveStraightEdges();
    const threshold = 22 / currentPage().camera.zoom;
    let best = null;
    let bestD = threshold;
    for (const edge of edges) {
      const proj = projectOntoEdge(wx, wy, edge);
      const d = Math.hypot(wx - proj.x, wy - proj.y);
      if (d < bestD) {
        bestD = d;
        best = { x: proj.x, y: proj.y, edge };
      }
    }
    return best || { x: wx, y: wy, edge: null };
  }

  window.Note3.Instruments = {
    toggleInstrument,
    hasInstrument,
    snapPointToActiveEdge,
    projectOntoEdge
  };
})();
