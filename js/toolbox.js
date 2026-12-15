/* Note 3 Smartboard — Toolbox Widgets (Spotlight, Curtain, Magnifier, Timer, Calculator, Mind Map, Recorder) */
(function () {
  window.Note3 = window.Note3 || {};
  const { currentPage, pushHistory, uid, screenToWorld, showToast, Renderer, scheduleAutosave } = window.Note3;

  const presLayer = document.getElementById('presentation-layer');
  const widgetsLayer = document.getElementById('widgets-layer');

  let spotlightEl = null;
  let curtainEl = null;
  let magnifierEl = null;
  let timerWidget = null;
  let calcWidget = null;

  // 1. SPOTLIGHT
  function toggleSpotlight() {
    if (spotlightEl) {
      spotlightEl.remove();
      spotlightEl = null;
      return false;
    }
    let sx = window.innerWidth / 2;
    let sy = window.innerHeight / 2;
    let radius = 135;
    let shape = 'circle'; // circle | rect

    spotlightEl = document.createElement('div');
    spotlightEl.className = 'spotlight-overlay';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;';
    spotlightEl.appendChild(canvas);

    const bar = document.createElement('div');
    bar.className = 'curtain-controls';
    bar.innerHTML = `
      <span style="font-size:12px;color:#cbd5e1;align-self:center;">Size</span>
      <input type="range" min="60" max="320" value="135" class="range-slider" style="width:110px;" />
      <button class="chip-btn" data-act="shape">Rect</button>
      <button class="chip-btn" data-act="close" style="color:#f87171;">Close</button>
    `;
    spotlightEl.appendChild(bar);
    presLayer.appendChild(spotlightEl);

    function draw() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      if (shape === 'circle') {
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      } else {
        ctx.roundRect(sx - radius * 1.4, sy - radius * 0.8, radius * 2.8, radius * 1.6, 14);
      }
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (shape === 'circle') ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      else ctx.roundRect(sx - radius * 1.4, sy - radius * 0.8, radius * 2.8, radius * 1.6, 14);
      ctx.stroke();
    }

    let dragging = false;
    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      sx = e.clientX;
      sy = e.clientY;
      draw();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      sx = e.clientX;
      sy = e.clientY;
      draw();
    });
    canvas.addEventListener('pointerup', () => { dragging = false; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      radius = Math.max(50, Math.min(360, radius + (e.deltaY < 0 ? 12 : -12)));
      bar.querySelector('input').value = String(radius);
      draw();
    }, { passive: false });

    bar.querySelector('input').addEventListener('input', (e) => {
      radius = Number(e.target.value);
      draw();
    });
    bar.querySelector('[data-act="shape"]').addEventListener('click', (e) => {
      shape = shape === 'circle' ? 'rect' : 'circle';
      e.target.textContent = shape === 'circle' ? 'Rect' : 'Circle';
      draw();
    });
    bar.querySelector('[data-act="close"]').addEventListener('click', toggleSpotlight);

    draw();
    return true;
  }

  // 2. SCREEN CURTAIN / SHADE
  function toggleCurtain() {
    if (curtainEl) {
      curtainEl.remove();
      curtainEl = null;
      return false;
    }
    let coverHeight = Math.round(window.innerHeight * 0.65);

    curtainEl = document.createElement('div');
    curtainEl.className = 'curtain-overlay';
    curtainEl.style.bottom = 'auto';
    curtainEl.style.height = `${coverHeight}px`;

    curtainEl.innerHTML = `
      <div style="text-align:center;color:rgba(255,255,255,0.45);pointer-events:none;">
        <div style="font-size:18px;font-weight:700;">Screen Curtain</div>
        <div style="font-size:12px;">Drag the handle below up or down to reveal content</div>
      </div>
      <div class="curtain-handle" style="bottom:-16px;">&#8597; Drag Curtain</div>
      <button class="chip-btn" id="btn-close-curtain" style="position:absolute;top:16px;right:16px;color:#f87171;">Close Curtain</button>
    `;
    presLayer.appendChild(curtainEl);

    const handle = curtainEl.querySelector('.curtain-handle');
    let dragging = false;
    handle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      dragging = true;
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      coverHeight = Math.max(40, Math.min(window.innerHeight - 20, e.clientY));
      curtainEl.style.height = `${coverHeight}px`;
    });
    handle.addEventListener('pointerup', () => { dragging = false; });
    curtainEl.querySelector('#btn-close-curtain').addEventListener('click', toggleCurtain);
    return true;
  }

  // 3. MAGNIFIER LENS
  function toggleMagnifier() {
    if (magnifierEl) {
      magnifierEl.remove();
      magnifierEl = null;
      return false;
    }
    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2 - 40;
    const size = 210;
    const zoomFactor = 2.2;

    magnifierEl = document.createElement('div');
    magnifierEl.className = 'magnifier-lens';
    magnifierEl.style.left = `${mx - size / 2}px`;
    magnifierEl.style.top = `${my - size / 2}px`;

    const lensCanvas = document.createElement('canvas');
    lensCanvas.width = size;
    lensCanvas.height = size;
    magnifierEl.appendChild(lensCanvas);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'geo-close-btn';
    closeBtn.style.cssText = 'top:8px;right:8px;';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', toggleMagnifier);
    magnifierEl.appendChild(closeBtn);
    presLayer.appendChild(magnifierEl);

    function refreshLens() {
      if (!magnifierEl) return;
      const ctx = lensCanvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      const bgC = document.getElementById('bg-canvas');
      const mainC = document.getElementById('main-canvas');
      const dpr = bgC.width / window.innerWidth;
      const srcSize = (size / zoomFactor) * dpr;
      const sx = mx * dpr - srcSize / 2;
      const sy = my * dpr - srcSize / 2;
      ctx.drawImage(bgC, sx, sy, srcSize, srcSize, 0, 0, size, size);
      ctx.drawImage(mainC, sx, sy, srcSize, srcSize, 0, 0, size, size);
    }

    let dragging = false;
    let offX = 0, offY = 0;
    magnifierEl.addEventListener('pointerdown', (e) => {
      if (e.target === closeBtn) return;
      e.stopPropagation();
      dragging = true;
      magnifierEl.setPointerCapture(e.pointerId);
      offX = e.clientX - mx;
      offY = e.clientY - my;
    });
    magnifierEl.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      mx = Math.max(size / 2, Math.min(window.innerWidth - size / 2, e.clientX - offX));
      my = Math.max(size / 2, Math.min(window.innerHeight - size / 2, e.clientY - offY));
      magnifierEl.style.left = `${mx - size / 2}px`;
      magnifierEl.style.top = `${my - size / 2}px`;
      refreshLens();
    });
    magnifierEl.addEventListener('pointerup', () => { dragging = false; });

    refreshLens();
    return true;
  }

  // Helper to make floating widgets draggable
  function makeWidgetDraggable(widget, handle) {
    let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.stopPropagation();
      dragging = true;
      handle.setPointerCapture(e.pointerId);
      sx = e.clientX;
      sy = e.clientY;
      ox = widget.offsetLeft;
      oy = widget.offsetTop;
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      widget.style.left = `${Math.max(8, Math.min(window.innerWidth - widget.offsetWidth - 8, ox + e.clientX - sx))}px`;
      widget.style.top = `${Math.max(8, Math.min(window.innerHeight - widget.offsetHeight - 8, oy + e.clientY - sy))}px`;
    });
    handle.addEventListener('pointerup', () => { dragging = false; });
  }

  function playAlarmChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [880, 1100, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.14, ctx.currentTime + i * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.22 + 0.19);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.22);
        osc.stop(ctx.currentTime + i * 0.22 + 0.2);
      });
    } catch (e) {}
  }

  // 4. TIMER & STOPWATCH WIDGET
  function toggleTimer() {
    if (timerWidget) {
      clearInterval(timerWidget._iv);
      timerWidget.remove();
      timerWidget = null;
      return false;
    }

    let mode = 'countdown'; // countdown | stopwatch
    let seconds = 180;
    let running = false;

    timerWidget = document.createElement('div');
    timerWidget.className = 'floating-widget';
    timerWidget.style.left = '80px';
    timerWidget.style.top = '80px';
    timerWidget.style.width = '265px';
    timerWidget.innerHTML = `
      <div class="widget-titlebar">
        <span>Classroom Timer</span>
        <button class="icon-close-btn" data-act="close">&times;</button>
      </div>
      <div class="widget-body" style="display:flex;flex-direction:column;gap:10px;align-items:center;">
        <div style="display:flex;gap:6px;">
          <button class="chip-btn active" data-mode="countdown">Countdown</button>
          <button class="chip-btn" data-mode="stopwatch">Stopwatch</button>
        </div>
        <div id="timer-display" style="font-size:40px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:2px;color:#4ade80;">03:00</div>
        <div id="timer-presets" style="display:flex;gap:6px;">
          <button class="chip-btn" data-sec="60">1m</button>
          <button class="chip-btn" data-sec="180">3m</button>
          <button class="chip-btn" data-sec="300">5m</button>
          <button class="chip-btn" data-sec="600">10m</button>
        </div>
        <div style="display:flex;gap:8px;width:100%;">
          <button id="timer-start" class="btn-primary" style="flex:1;">Start</button>
          <button id="timer-reset" class="btn-secondary">Reset</button>
        </div>
      </div>
    `;
    widgetsLayer.appendChild(timerWidget);
    makeWidgetDraggable(timerWidget, timerWidget.querySelector('.widget-titlebar'));

    const disp = timerWidget.querySelector('#timer-display');
    const startBtn = timerWidget.querySelector('#timer-start');
    const presetsEl = timerWidget.querySelector('#timer-presets');

    function renderTime() {
      const m = String(Math.floor(seconds / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      disp.textContent = `${m}:${s}`;
      disp.style.color = mode === 'countdown' && seconds <= 10 && seconds > 0 ? '#f87171' : '#4ade80';
    }

    function stopInterval() {
      running = false;
      clearInterval(timerWidget._iv);
      startBtn.textContent = 'Start';
    }

    timerWidget.querySelector('[data-act="close"]').addEventListener('click', toggleTimer);

    timerWidget.querySelectorAll('[data-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopInterval();
        mode = btn.dataset.mode;
        timerWidget.querySelectorAll('[data-mode]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        presetsEl.classList.toggle('hidden', mode === 'stopwatch');
        seconds = mode === 'countdown' ? 180 : 0;
        renderTime();
      });
    });

    timerWidget.querySelectorAll('[data-sec]').forEach(btn => {
      btn.addEventListener('click', () => {
        stopInterval();
        seconds = Number(btn.dataset.sec);
        renderTime();
      });
    });

    startBtn.addEventListener('click', () => {
      if (running) {
        stopInterval();
        return;
      }
      running = true;
      startBtn.textContent = 'Pause';
      timerWidget._iv = setInterval(() => {
        if (mode === 'countdown') {
          if (seconds > 0) seconds--;
          renderTime();
          if (seconds === 0) {
            stopInterval();
            playAlarmChime();
            showToast('Time is up!');
          }
        } else {
          seconds++;
          renderTime();
        }
      }, 1000);
    });

    timerWidget.querySelector('#timer-reset').addEventListener('click', () => {
      stopInterval();
      seconds = mode === 'countdown' ? 180 : 0;
      renderTime();
    });

    renderTime();
    return true;
  }

  // 5. CALCULATOR WIDGET
  function toggleCalculator() {
    if (calcWidget) {
      calcWidget.remove();
      calcWidget = null;
      return false;
    }

    calcWidget = document.createElement('div');
    calcWidget.className = 'floating-widget';
    calcWidget.style.right = '80px';
    calcWidget.style.top = '90px';
    calcWidget.style.width = '252px';
    const keys = [
      'C', '(', ')', '/',
      '7', '8', '9', '*',
      '4', '5', '6', '-',
      '1', '2', '3', '+',
      '0', '.', '←', '='
    ];

    calcWidget.innerHTML = `
      <div class="widget-titlebar">
        <span>Calculator</span>
        <button class="icon-close-btn" data-act="close">&times;</button>
      </div>
      <div class="widget-body" style="display:flex;flex-direction:column;gap:8px;">
        <input id="calc-disp" class="dark-input" readonly value="0" style="text-align:right;font-size:22px;font-weight:700;" />
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;">
          ${keys.map(k => `<button class="chip-btn calc-k" data-k="${k}" style="height:38px;font-size:15px;${k === '=' ? 'background:#22c55e;color:#052e16;' : ''}">${k}</button>`).join('')}
        </div>
      </div>
    `;
    widgetsLayer.appendChild(calcWidget);
    makeWidgetDraggable(calcWidget, calcWidget.querySelector('.widget-titlebar'));

    const disp = calcWidget.querySelector('#calc-disp');
    let expr = '';

    calcWidget.querySelector('[data-act="close"]').addEventListener('click', toggleCalculator);
    calcWidget.querySelectorAll('.calc-k').forEach(btn => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.k;
        if (k === 'C') expr = '';
        else if (k === '←') expr = expr.slice(0, -1);
        else if (k === '=') {
          try {
            if (/^[0-9+\-*/().\s]+$/.test(expr)) {
              const res = new Function(`return (${expr})`)();
              expr = String(Number(res.toFixed(8)));
            }
          } catch (e) {
            expr = 'Error';
          }
        } else {
          if (expr === 'Error') expr = '';
          expr += k;
        }
        disp.value = expr || '0';
      });
    });
    return true;
  }

  // 6. MIND MAP CREATOR & EDITOR
  function layoutMindMap(mmObj) {
    const nodes = mmObj.nodes;
    const root = nodes.find(n => !n.parentId);
    if (!root) return;
    const children = nodes.filter(n => n.parentId === root.id);
    const gapY = 66;
    const startY = root.y + root.h / 2 - ((children.length - 1) * gapY) / 2;
    children.forEach((child, idx) => {
      const side = idx % 2 === 0 ? 1 : -1;
      const row = Math.floor(idx / 2);
      const totalSide = Math.ceil(children.length / 2);
      const yOffset = (row - (totalSide - 1) / 2) * gapY;
      child.x = root.x + side * 220;
      child.y = root.y + yOffset;
      // Sub-children
      const subs = nodes.filter(n => n.parentId === child.id);
      subs.forEach((sc, si) => {
        sc.x = child.x + side * 185;
        sc.y = child.y + (si - (subs.length - 1) / 2) * 52;
      });
    });
  }

  function createMindMap() {
    const page = currentPage();
    const c = screenToWorld(window.innerWidth / 2, window.innerHeight / 2 - 40);
    const rootId = uid('mmn');
    const mm = {
      kind: 'mindmap',
      id: uid('mm'),
      x: c.x - 240,
      y: c.y - 100,
      w: 480,
      h: 200,
      nodes: [
        { id: rootId, parentId: null, text: 'Main Topic', x: c.x - 65, y: c.y - 24, w: 135, h: 48, color: '#2dd4bf' },
        { id: uid('mmn'), parentId: rootId, text: 'Key Idea 1', x: c.x + 150, y: c.y - 60, w: 120, h: 40, color: '#38bdf8' },
        { id: uid('mmn'), parentId: rootId, text: 'Key Idea 2', x: c.x - 270, y: c.y - 60, w: 120, h: 40, color: '#fde047' },
        { id: uid('mmn'), parentId: rootId, text: 'Key Idea 3', x: c.x + 150, y: c.y + 20, w: 120, h: 40, color: '#f472b6' }
      ]
    };
    layoutMindMap(mm);
    pushHistory(page);
    page.objects.push(mm);
    Renderer.renderMain();
    scheduleAutosave();
    openMindMapEditor(mm);
  }

  function openMindMapEditor(mmObj) {
    window.Note3.UI.openModal('Mind Map Node Editor', (body) => {
      function renderList() {
        body.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:8px;">
            <p style="margin:0;font-size:12px;color:#94a3b8;">Edit node labels or add child branches. Changes update the board immediately.</p>
            <div style="display:flex;flex-direction:column;gap:6px;max-height:320px;overflow-y:auto;">
              ${mmObj.nodes.map(n => `
                <div style="display:flex;gap:8px;align-items:center;">
                  <span style="width:12px;height:12px;border-radius:50%;background:${n.color};flex-shrink:0;"></span>
                  <input class="dark-input mm-label" data-id="${n.id}" value="${n.text}" />
                  <button class="chip-btn mm-add-child" data-id="${n.id}">+ Branch</button>
                  ${n.parentId ? `<button class="chip-btn mm-del" data-id="${n.id}" style="color:#f87171;">&times;</button>` : ''}
                </div>
              `).join('')}
            </div>
          </div>
        `;

        const branchColors = ['#38bdf8', '#fde047', '#f472b6', '#4ade80', '#fb923c', '#c084fc'];

        body.querySelectorAll('.mm-label').forEach(inp => {
          inp.addEventListener('input', () => {
            const node = mmObj.nodes.find(n => n.id === inp.dataset.id);
            if (node) {
              node.text = inp.value;
              node.w = Math.max(115, inp.value.length * 9 + 34);
              Renderer.renderMain();
              scheduleAutosave();
            }
          });
        });

        body.querySelectorAll('.mm-add-child').forEach(btn => {
          btn.addEventListener('click', () => {
            pushHistory(currentPage());
            mmObj.nodes.push({
              id: uid('mmn'),
              parentId: btn.dataset.id,
              text: 'New Branch',
              x: 0,
              y: 0,
              w: 120,
              h: 38,
              color: branchColors[mmObj.nodes.length % branchColors.length]
            });
            layoutMindMap(mmObj);
            Renderer.renderMain();
            scheduleAutosave();
            renderList();
          });
        });

        body.querySelectorAll('.mm-del').forEach(btn => {
          btn.addEventListener('click', () => {
            pushHistory(currentPage());
            const delId = btn.dataset.id;
            mmObj.nodes = mmObj.nodes.filter(n => n.id !== delId && n.parentId !== delId);
            layoutMindMap(mmObj);
            Renderer.renderMain();
            scheduleAutosave();
            renderList();
          });
        });
      }
      renderList();
    });
  }

  // 7. CANVAS SCREEN RECORDER
  let mediaRecorder = null;
  let recChunks = [];
  let recStartTime = 0;
  let recInterval = null;
  let recAnimFrame = null;

  function toggleRecorder() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      stopRecorder();
      return false;
    }
    if (typeof MediaRecorder === 'undefined') {
      showToast('Recording is not supported in this browser');
      return false;
    }

    const comp = document.createElement('canvas');
    const bgC = document.getElementById('bg-canvas');
    const mainC = document.getElementById('main-canvas');
    const activeC = document.getElementById('active-canvas');
    comp.width = bgC.width;
    comp.height = bgC.height;
    const cctx = comp.getContext('2d');

    function pump() {
      cctx.drawImage(bgC, 0, 0);
      cctx.drawImage(mainC, 0, 0);
      cctx.drawImage(activeC, 0, 0);
      recAnimFrame = requestAnimationFrame(pump);
    }
    pump();

    const stream = comp.captureStream(30);
    recChunks = [];
    try {
      mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    } catch (e) {
      mediaRecorder = new MediaRecorder(stream);
    }

    mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
    };
    mediaRecorder.onstop = () => {
      cancelAnimationFrame(recAnimFrame);
      clearInterval(recInterval);
      document.getElementById('rec-indicator').classList.add('hidden');
      const blob = new Blob(recChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Note3-Session-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Recording downloaded (.webm)');
    };

    mediaRecorder.start(250);
    recStartTime = Date.now();
    const recInd = document.getElementById('rec-indicator');
    const recTime = document.getElementById('rec-time');
    recInd.classList.remove('hidden');
    recInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - recStartTime) / 1000);
      recTime.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    }, 500);

    showToast('Board recording started');
    return true;
  }

  function stopRecorder() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
  }

  window.Note3.Toolbox = {
    toggleSpotlight,
    toggleCurtain,
    toggleMagnifier,
    toggleTimer,
    toggleCalculator,
    createMindMap,
    openMindMapEditor,
    toggleRecorder,
    stopRecorder,
    isSpotlightActive: () => !!spotlightEl,
    isCurtainActive: () => !!curtainEl,
    isMagnifierActive: () => !!magnifierEl,
    isTimerActive: () => !!timerWidget,
    isCalcActive: () => !!calcWidget,
    isRecording: () => !!(mediaRecorder && mediaRecorder.state === 'recording')
  };
})();
