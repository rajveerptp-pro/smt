/* Note 3 Smartboard — Subject Toolkits (Math Grapher, Equation Builder, Periodic Table, Chem/Physics Stamps, English) */
(function () {
  window.Note3 = window.Note3 || {};
  const { currentPage, pushHistory, uid, screenToWorld, showToast, Renderer, scheduleAutosave } = window.Note3;

  function insertSvgStamp(svgMarkup, w = 220, h = 160) {
    const page = currentPage();
    const center = screenToWorld(window.innerWidth / 2, window.innerHeight / 2 - 20);
    const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgMarkup);
    pushHistory(page);
    page.objects.push({
      kind: 'image',
      id: uid('stamp'),
      x: center.x - w / 2,
      y: center.y - h / 2,
      w,
      h,
      src: dataUrl
    });
    Renderer.renderMain();
    scheduleAutosave();
  }

  // Safe mathematical expression evaluator for Function Grapher
  function evalMathExpr(expr, xVal) {
    const cleaned = String(expr)
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/\^/g, '**')
      .replace(/(\d)(x|pi|e|\()/g, '$1*$2')
      .replace(/(x|\))(x|\()/g, '$1*$2');
    // Only allow safe math tokens
    if (!/^[0-9x+\-*/().,a-z_*]+$/.test(cleaned)) return NaN;
    const fn = new Function(
      'x',
      `const {sin,cos,tan,abs,sqrt,log,exp,pow,PI:pi,E:e,floor,ceil,round} = Math; return (${cleaned});`
    );
    const y = fn(xVal);
    return typeof y === 'number' && isFinite(y) ? y : NaN;
  }

  function buildGraphSvg(expr, color = '#38bdf8', xMin = -10, xMax = 10, yMin = -6, yMax = 6) {
    const W = 520;
    const H = 360;
    const mapX = x => ((x - xMin) / (xMax - xMin)) * W;
    const mapY = y => H - ((y - yMin) / (yMax - yMin)) * H;

    let grid = '';
    for (let gx = Math.ceil(xMin); gx <= xMax; gx++) {
      const px = mapX(gx);
      grid += `<line x1="${px}" y1="0" x2="${px}" y2="${H}" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>`;
      if (gx !== 0 && gx % 2 === 0) {
        grid += `<text x="${px}" y="${mapY(0) + 14}" fill="#cbd5e1" font-size="11" text-anchor="middle">${gx}</text>`;
      }
    }
    for (let gy = Math.ceil(yMin); gy <= yMax; gy++) {
      const py = mapY(gy);
      grid += `<line x1="0" y1="${py}" x2="${W}" y2="${py}" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>`;
      if (gy !== 0 && gy % 2 === 0) {
        grid += `<text x="${mapX(0) - 8}" y="${py + 4}" fill="#cbd5e1" font-size="11" text-anchor="end">${gy}</text>`;
      }
    }

    let pathD = '';
    let drawing = false;
    const steps = 320;
    for (let i = 0; i <= steps; i++) {
      const x = xMin + (i / steps) * (xMax - xMin);
      let y = NaN;
      try { y = evalMathExpr(expr, x); } catch (e) { y = NaN; }
      if (isNaN(y) || y < yMin - 10 || y > yMax + 10) {
        drawing = false;
        continue;
      }
      const px = mapX(x).toFixed(1);
      const py = mapY(y).toFixed(1);
      pathD += drawing ? ` L ${px} ${py}` : ` M ${px} ${py}`;
      drawing = true;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      <rect width="${W}" height="${H}" rx="12" fill="rgba(15,23,42,0.88)" stroke="rgba(148,163,184,0.4)" stroke-width="2"/>
      ${grid}
      <line x1="0" y1="${mapY(0)}" x2="${W}" y2="${mapY(0)}" stroke="#f8fafc" stroke-width="2"/>
      <line x1="${mapX(0)}" y1="0" x2="${mapX(0)}" y2="${H}" stroke="#f8fafc" stroke-width="2"/>
      <path d="${pathD}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="16" y="26" fill="${color}" font-size="16" font-weight="700" font-family="Segoe UI">y = ${expr}</text>
    </svg>`;
  }

  function openFunctionGrapher() {
    window.Note3.UI.openModal('Math Function Grapher', (body) => {
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;gap:8px;align-items:center;">
            <span style="font-weight:700;font-size:15px;">y =</span>
            <input id="graph-expr" class="dark-input" value="sin(x) * 2" placeholder="e.g. x^2 - 3, sin(x)*2, cos(x), 2*x+1" />
            <input id="graph-color" type="color" value="#38bdf8" style="width:40px;height:36px;border:none;border-radius:8px;cursor:pointer;background:transparent;" />
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${['sin(x)*2', 'cos(x)*2', 'x^2 - 4', 'x^3 / 8', '2*x + 1', 'sqrt(abs(x))', '1/x'].map(fn => `<button class="chip-btn graph-preset" data-fn="${fn}">${fn}</button>`).join('')}
          </div>
          <div id="graph-preview" style="display:flex;justify-content:center;background:#0b1120;border-radius:12px;padding:10px;"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button id="btn-insert-graph" class="btn-primary">Insert Graph onto Board</button>
          </div>
        </div>
      `;

      const exprInput = body.querySelector('#graph-expr');
      const colorInput = body.querySelector('#graph-color');
      const preview = body.querySelector('#graph-preview');

      function refresh() {
        preview.innerHTML = buildGraphSvg(exprInput.value || 'x', colorInput.value);
      }

      exprInput.addEventListener('input', refresh);
      colorInput.addEventListener('input', refresh);
      body.querySelectorAll('.graph-preset').forEach(btn => {
        btn.addEventListener('click', () => {
          exprInput.value = btn.dataset.fn;
          refresh();
        });
      });

      body.querySelector('#btn-insert-graph').addEventListener('click', () => {
        const svg = buildGraphSvg(exprInput.value || 'x', colorInput.value);
        insertSvgStamp(svg, 440, 305);
        window.Note3.UI.closeModal();
        showToast('Graph inserted onto board');
      });

      refresh();
    });
  }

  function openEquationEditor() {
    const symbols = ['∫', '∑', '∏', '√', 'π', 'θ', 'α', 'β', 'Δ', '∞', '±', '×', '÷', '≤', '≥', '≠', '≈', '→', '²', '³', '½', '¼'];
    window.Note3.UI.openModal('Formula & Equation Builder', (body) => {
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${symbols.map(s => `<button class="chip-btn eq-sym" style="font-size:15px;min-width:34px;">${s}</button>`).join('')}
          </div>
          <textarea id="eq-text" class="dark-input" rows="3" style="font-size:20px;font-family:Cambria, Georgia, serif;" placeholder="Type or tap symbols: e.g. E = mc², ∫ x² dx = x³/3 + C">a² + b² = c²</textarea>
          <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;">
            <div style="display:flex;gap:8px;align-items:center;">
              <label style="font-size:12px;color:#94a3b8;">Color</label>
              <input id="eq-color" type="color" value="#fde047" />
              <label style="font-size:12px;color:#94a3b8;">Size</label>
              <input id="eq-size" type="number" value="32" min="16" max="72" class="dark-input" style="width:70px;" />
            </div>
            <button id="btn-insert-eq" class="btn-primary">Insert Equation</button>
          </div>
        </div>
      `;

      const ta = body.querySelector('#eq-text');
      body.querySelectorAll('.eq-sym').forEach(btn => {
        btn.addEventListener('click', () => {
          const pos = ta.selectionStart || ta.value.length;
          ta.value = ta.value.slice(0, pos) + btn.textContent + ta.value.slice(pos);
          ta.focus();
        });
      });

      body.querySelector('#btn-insert-eq').addEventListener('click', () => {
        const txt = ta.value.trim();
        if (!txt) return;
        const page = currentPage();
        const c = screenToWorld(window.innerWidth / 2 - 120, window.innerHeight / 2 - 40);
        pushHistory(page);
        page.objects.push({
          kind: 'text',
          id: uid('eq'),
          x: c.x,
          y: c.y,
          w: 240,
          h: 48,
          text: txt,
          color: body.querySelector('#eq-color').value,
          fontSize: Number(body.querySelector('#eq-size').value) || 32,
          bold: true
        });
        Renderer.renderMain();
        scheduleAutosave();
        window.Note3.UI.closeModal();
      });
    });
  }

  // Periodic Table (First 36 essential elements + key heavy elements with grid positions)
  const ELEMENTS = [
    [1,'H','Hydrogen','1.008',1,1,'#0284c7'],[2,'He','Helium','4.0026',18,1,'#7c3aed'],
    [3,'Li','Lithium','6.94',1,2,'#dc2626'],[4,'Be','Beryllium','9.012',2,2,'#ea580c'],
    [5,'B','Boron','10.81',13,2,'#0d9488'],[6,'C','Carbon','12.011',14,2,'#0284c7'],
    [7,'N','Nitrogen','14.007',15,2,'#0284c7'],[8,'O','Oxygen','15.999',16,2,'#0284c7'],
    [9,'F','Fluorine','18.998',17,2,'#ca8a04'],[10,'Ne','Neon','20.180',18,2,'#7c3aed'],
    [11,'Na','Sodium','22.990',1,3,'#dc2626'],[12,'Mg','Magnesium','24.305',2,3,'#ea580c'],
    [13,'Al','Aluminium','26.982',13,3,'#16a34a'],[14,'Si','Silicon','28.085',14,3,'#0d9488'],
    [15,'P','Phosphorus','30.974',15,3,'#0284c7'],[16,'S','Sulfur','32.06',16,3,'#0284c7'],
    [17,'Cl','Chlorine','35.45',17,3,'#ca8a04'],[18,'Ar','Argon','39.948',18,3,'#7c3aed'],
    [19,'K','Potassium','39.098',1,4,'#dc2626'],[20,'Ca','Calcium','40.078',2,4,'#ea580c'],
    [21,'Sc','Scandium','44.956',3,4,'#4f46e5'],[22,'Ti','Titanium','47.867',4,4,'#4f46e5'],
    [23,'V','Vanadium','50.942',5,4,'#4f46e5'],[24,'Cr','Chromium','51.996',6,4,'#4f46e5'],
    [25,'Mn','Manganese','54.938',7,4,'#4f46e5'],[26,'Fe','Iron','55.845',8,4,'#4f46e5'],
    [27,'Co','Cobalt','58.933',9,4,'#4f46e5'],[28,'Ni','Nickel','58.693',10,4,'#4f46e5'],
    [29,'Cu','Copper','63.546',11,4,'#4f46e5'],[30,'Zn','Zinc','65.38',12,4,'#4f46e5'],
    [31,'Ga','Gallium','69.723',13,4,'#16a34a'],[32,'Ge','Germanium','72.630',14,4,'#0d9488'],
    [33,'As','Arsenic','74.922',15,4,'#0d9488'],[34,'Se','Selenium','78.971',16,4,'#0284c7'],
    [35,'Br','Bromine','79.904',17,4,'#ca8a04'],[36,'Kr','Krypton','83.798',18,4,'#7c3aed'],
    [47,'Ag','Silver','107.87',11,5,'#4f46e5'],[53,'I','Iodine','126.90',17,5,'#ca8a04'],
    [79,'Au','Gold','196.97',11,6,'#4f46e5'],[80,'Hg','Mercury','200.59',12,6,'#4f46e5'],
    [82,'Pb','Lead','207.2',14,6,'#16a34a'],[92,'U','Uranium','238.03',4,7,'#be185d']
  ];

  function openPeriodicTable() {
    window.Note3.UI.openModal('Chemistry — Interactive Periodic Table', (body) => {
      body.innerHTML = `
        <div id="pt-detail" style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:rgba(255,255,255,0.06);display:flex;align-items:center;justify-content:space-between;">
          <div>
            <strong id="pt-d-title">Select an element</strong>
            <div id="pt-d-sub" style="font-size:12px;color:#94a3b8;">Click any element to inspect or stamp its card onto the board</div>
          </div>
          <button id="pt-stamp-btn" class="btn-primary hidden">Stamp onto Board</button>
        </div>
        <div class="ptable-grid" id="pt-grid"></div>
      `;

      const grid = body.querySelector('#pt-grid');
      const dTitle = body.querySelector('#pt-d-title');
      const dSub = body.querySelector('#pt-d-sub');
      const stampBtn = body.querySelector('#pt-stamp-btn');
      let selectedEl = null;

      for (const el of ELEMENTS) {
        const [num, sym, name, mass, col, row, bg] = el;
        const cell = document.createElement('button');
        cell.className = 'pt-cell';
        cell.style.gridColumn = String(col);
        cell.style.gridRow = String(row);
        cell.style.background = bg;
        cell.innerHTML = `<span class="pt-num">${num}</span><span class="pt-sym">${sym}</span><span class="pt-name">${name}</span>`;
        cell.addEventListener('click', () => {
          selectedEl = el;
          dTitle.textContent = `${num}. ${name} (${sym})`;
          dSub.textContent = `Atomic Mass: ${mass} u`;
          stampBtn.classList.remove('hidden');
        });
        grid.appendChild(cell);
      }

      stampBtn.addEventListener('click', () => {
        if (!selectedEl) return;
        const [num, sym, name, mass, , , bg] = selectedEl;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="180" viewBox="0 0 160 180">
          <rect x="3" y="3" width="154" height="174" rx="14" fill="${bg}" stroke="#ffffff" stroke-width="3"/>
          <text x="16" y="32" fill="#ffffff" font-size="20" font-weight="700" font-family="Segoe UI">${num}</text>
          <text x="80" y="96" fill="#ffffff" font-size="56" font-weight="800" font-family="Segoe UI" text-anchor="middle">${sym}</text>
          <text x="80" y="134" fill="#f8fafc" font-size="18" font-weight="600" font-family="Segoe UI" text-anchor="middle">${name}</text>
          <text x="80" y="158" fill="rgba(255,255,255,0.85)" font-size="14" font-family="Segoe UI" text-anchor="middle">${mass} u</text>
        </svg>`;
        insertSvgStamp(svg, 150, 170);
        window.Note3.UI.closeModal();
        showToast(`Stamped ${name} (${sym})`);
      });
    });
  }

  const SCIENCE_STAMPS = {
    beaker: {
      w: 150, h: 170,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="170" viewBox="0 0 150 170"><path d="M30 22 L120 22 L114 34 L114 142 Q114 152 104 152 L46 152 Q36 152 36 142 L36 34 Z" fill="rgba(56,189,248,0.16)" stroke="#e2e8f0" stroke-width="3"/><path d="M37 92 Q75 84 113 92 L113 142 Q113 150 104 150 L46 150 Q37 150 37 142 Z" fill="rgba(56,189,248,0.45)"/><line x1="46" y1="60" x2="64" y2="60" stroke="#e2e8f0" stroke-width="2"/><line x1="46" y1="85" x2="64" y2="85" stroke="#e2e8f0" stroke-width="2"/><line x1="46" y1="110" x2="64" y2="110" stroke="#e2e8f0" stroke-width="2"/></svg>`
    },
    flask: {
      w: 160, h: 180,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="180" viewBox="0 0 160 180"><path d="M62 18 L98 18 L95 62 L134 146 Q138 158 124 158 L36 158 Q22 158 26 146 L65 62 Z" fill="rgba(74,222,128,0.12)" stroke="#e2e8f0" stroke-width="3"/><path d="M44 112 L116 112 L132 146 Q135 156 124 156 L36 156 Q25 156 28 146 Z" fill="rgba(74,222,128,0.48)"/></svg>`
    },
    benzene: {
      w: 150, h: 150,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150"><polygon points="75,18 125,47 125,103 75,132 25,103 25,47" fill="none" stroke="#fde047" stroke-width="4"/><circle cx="75" cy="75" r="28" fill="none" stroke="#fde047" stroke-width="3"/></svg>`
    },
    circuit: {
      w: 240, h: 140,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140" viewBox="0 0 240 140"><rect x="24" y="24" width="192" height="92" fill="none" stroke="#f8fafc" stroke-width="3"/><rect x="90" y="12" width="60" height="24" fill="#1e293b" stroke="#38bdf8" stroke-width="3"/><text x="120" y="29" fill="#38bdf8" font-size="14" font-weight="700" text-anchor="middle">R</text><circle cx="120" cy="116" r="14" fill="#1e293b" stroke="#fde047" stroke-width="3"/><path d="M112 108 L128 124 M128 108 L112 124" stroke="#fde047" stroke-width="2.5"/><line x1="16" y1="62" x2="32" y2="62" stroke="#f87171" stroke-width="4"/><line x1="19" y1="76" x2="29" y2="76" stroke="#f87171" stroke-width="4"/></svg>`
    },
    lens: {
      w: 220, h: 140,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="140" viewBox="0 0 220 140"><line x1="10" y1="70" x2="210" y2="70" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 4"/><path d="M110 15 Q134 70 110 125 Q86 70 110 15 Z" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" stroke-width="3"/><path d="M20 42 L110 42 L196 98" fill="none" stroke="#fde047" stroke-width="2.2"/><path d="M20 98 L110 98 L196 42" fill="none" stroke="#fde047" stroke-width="2.2"/><circle cx="152" cy="70" r="4" fill="#f87171"/><text x="152" y="88" fill="#f87171" font-size="12" text-anchor="middle">F</text></svg>`
    }
  };

  function stampScience(key) {
    const item = SCIENCE_STAMPS[key];
    if (!item) return;
    insertSvgStamp(item.svg, item.w, item.h);
    showToast(`Inserted ${key} diagram`);
  }

  function insertVocabCard() {
    const page = currentPage();
    const c = screenToWorld(window.innerWidth / 2 - 140, window.innerHeight / 2 - 85);
    pushHistory(page);
    page.objects.push({
      kind: 'sticky',
      id: uid('vocab'),
      x: c.x,
      y: c.y,
      w: 280,
      h: 175,
      bgColor: '#dbeafe',
      fontSize: 17,
      text: 'Word: Ephemeral\nPOS: Adjective\nMeaning: Lasting for a very short time.'
    });
    Renderer.renderMain();
    scheduleAutosave();
    showToast('Inserted English Vocab Card (double-click to edit)');
  }

  window.Note3.Subjects = {
    openFunctionGrapher,
    openEquationEditor,
    openPeriodicTable,
    stampScience,
    insertVocabCard
  };
})();
