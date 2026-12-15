/* Note 3 Smartboard — PDF & PPT/PPTX Importer (Offline-Ready via Local PDF.js & JSZip) */
(function () {
  window.Note3 = window.Note3 || {};
  const { state, createPage, currentPage, pushHistory, uid, showToast, scheduleAutosave, loadFromData, Renderer } = window.Note3;

  function configurePdfJs() {
    if (typeof window.pdfjsLib === 'undefined') return false;
    if (location.protocol !== 'file:') {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
    }
    return true;
  }

  function computeFitCamera(docW, docH) {
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const availW = Math.max(320, viewW - 110);
    const availH = Math.max(240, viewH - 115);
    const zoom = Math.min(1.15, availW / docW, availH / docH);
    return {
      zoom,
      x: (viewW - docW * zoom) / 2,
      y: Math.max(16, (viewH - 78 - docH * zoom) / 2)
    };
  }

  function arrayBufferToDataUrl(buf, mime) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return `data:${mime};base64,${btoa(bin)}`;
  }

  function guessMime(path) {
    const ext = path.split('.').pop().toLowerCase();
    if (ext === 'png') return 'image/png';
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'gif') return 'image/gif';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'svg') return 'image/svg+xml';
    if (ext === 'bmp') return 'image/bmp';
    return 'image/png';
  }

  function resolveZipPath(baseDir, target) {
    if (!target) return '';
    if (target.startsWith('/')) return target.slice(1);
    const parts = (baseDir + target).split('/');
    const out = [];
    for (const p of parts) {
      if (!p || p === '.') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return out.join('/');
  }

  function parseRelsXml(xmlStr) {
    const map = new Map();
    if (!xmlStr) return map;
    const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const rels = doc.getElementsByTagName('Relationship');
    for (let i = 0; i < rels.length; i++) {
      const r = rels[i];
      map.set(r.getAttribute('Id'), r.getAttribute('Target'));
    }
    return map;
  }

  function getAttrAny(el, names) {
    if (!el) return null;
    for (const n of names) {
      const v = el.getAttribute(n);
      if (v !== null) return v;
    }
    return null;
  }

  function findFirstTag(root, localName) {
    if (!root) return null;
    const list = root.getElementsByTagNameNS('*', localName);
    if (list && list.length) return list[0];
    const fallback = root.getElementsByTagName(localName);
    return fallback && fallback.length ? fallback[0] : null;
  }

  function findAllTags(root, localName) {
    if (!root) return [];
    const list = root.getElementsByTagNameNS('*', localName);
    if (list && list.length) return Array.from(list);
    return Array.from(root.getElementsByTagName(localName));
  }

  function loadImgAsync(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function renderPptxSlideToCanvas(slideDoc, relsMap, zip, slideW, slideH) {
    const canvas = document.createElement('canvas');
    canvas.width = slideW;
    canvas.height = slideH;
    const ctx = canvas.getContext('2d');

    // Default clean slide background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slideW, slideH);

    // Check slide background solid color or blip image
    const bgEl = findFirstTag(slideDoc, 'bg');
    if (bgEl) {
      const srgb = findFirstTag(bgEl, 'srgbClr');
      if (srgb && srgb.getAttribute('val')) {
        ctx.fillStyle = '#' + srgb.getAttribute('val');
        ctx.fillRect(0, 0, slideW, slideH);
      }
      const bgBlip = findFirstTag(bgEl, 'blip');
      const rEmbed = bgBlip ? getAttrAny(bgBlip, ['r:embed', 'embed']) : null;
      if (rEmbed && relsMap.has(rEmbed)) {
        const mediaPath = resolveZipPath('ppt/slides/', relsMap.get(rEmbed));
        const file = zip.file(mediaPath);
        if (file) {
          const buf = await file.async('arraybuffer');
          const img = await loadImgAsync(arrayBufferToDataUrl(buf, guessMime(mediaPath)));
          if (img) ctx.drawImage(img, 0, 0, slideW, slideH);
        }
      }
    }

    const EMU_TO_PX = slideW / (914400 * 10); // default fallback if sldSz missing
    let scaleX = EMU_TO_PX;
    let scaleY = EMU_TO_PX;
    if (slideDoc._emuW && slideDoc._emuH) {
      scaleX = slideW / slideDoc._emuW;
      scaleY = slideH / slideDoc._emuH;
    }

    const spTree = findFirstTag(slideDoc, 'spTree');
    const children = spTree ? Array.from(spTree.children) : [];
    const editableObjects = [];

    for (const node of children) {
      const tag = node.localName || node.tagName.split(':').pop();
      if (tag === 'pic') {
        const xfrm = findFirstTag(node, 'xfrm');
        const off = findFirstTag(xfrm, 'off');
        const ext = findFirstTag(xfrm, 'ext');
        const blip = findFirstTag(node, 'blip');
        const rEmbed = blip ? getAttrAny(blip, ['r:embed', 'embed']) : null;
        if (off && ext && rEmbed && relsMap.has(rEmbed)) {
          const x = Number(off.getAttribute('x') || 0) * scaleX;
          const y = Number(off.getAttribute('y') || 0) * scaleY;
          const w = Math.max(10, Number(ext.getAttribute('cx') || 0) * scaleX);
          const h = Math.max(10, Number(ext.getAttribute('cy') || 0) * scaleY);
          const mediaPath = resolveZipPath('ppt/slides/', relsMap.get(rEmbed));
          const file = zip.file(mediaPath);
          if (file) {
            const buf = await file.async('arraybuffer');
            const dataUrl = arrayBufferToDataUrl(buf, guessMime(mediaPath));
            const img = await loadImgAsync(dataUrl);
            if (img) ctx.drawImage(img, x, y, w, h);
            editableObjects.push({ kind: 'image', id: uid('img'), x, y, w, h, src: dataUrl });
          }
        }
      } else if (tag === 'sp') {
        const xfrm = findFirstTag(node, 'xfrm');
        const off = findFirstTag(xfrm, 'off');
        const ext = findFirstTag(xfrm, 'ext');
        const x = off ? Number(off.getAttribute('x') || 0) * scaleX : 48;
        const y = off ? Number(off.getAttribute('y') || 0) * scaleY : 48;
        const w = ext ? Math.max(40, Number(ext.getAttribute('cx') || 0) * scaleX) : slideW - 96;
        const h = ext ? Math.max(24, Number(ext.getAttribute('cy') || 0) * scaleY) : 80;

        // Shape fill / stroke
        const spPr = findFirstTag(node, 'spPr');
        const solidFill = spPr ? findFirstTag(spPr, 'solidFill') : null;
        const fillClr = solidFill ? findFirstTag(solidFill, 'srgbClr') : null;
        if (fillClr && fillClr.getAttribute('val')) {
          ctx.fillStyle = '#' + fillClr.getAttribute('val');
          ctx.fillRect(x, y, w, h);
        }
        const ln = spPr ? findFirstTag(spPr, 'ln') : null;
        const lnClr = ln ? findFirstTag(ln, 'srgbClr') : null;
        if (lnClr && lnClr.getAttribute('val')) {
          ctx.strokeStyle = '#' + lnClr.getAttribute('val');
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
        }

        // Text paragraphs
        const txBody = findFirstTag(node, 'txBody');
        if (txBody) {
          const paras = findAllTags(txBody, 'p');
          let curY = y + 10;
          const allLines = [];
          let firstColor = '#0f172a';
          let firstSize = 24;

          for (const p of paras) {
            const runs = findAllTags(p, 'r');
            const pText = runs.map(r => {
              const t = findFirstTag(r, 't');
              return t ? t.textContent : '';
            }).join('');
            if (!pText.trim()) {
              curY += 14;
              continue;
            }
            allLines.push(pText);

            const firstRun = runs[0];
            const rPr = firstRun ? findFirstTag(firstRun, 'rPr') : null;
            const szAttr = rPr ? rPr.getAttribute('sz') : null;
            const fontSize = szAttr ? Math.max(13, Math.min(64, Math.round((Number(szAttr) / 100) * (slideW / 960)))) : 22;
            const bold = rPr && rPr.getAttribute('b') === '1';
            const rFill = rPr ? findFirstTag(rPr, 'solidFill') : null;
            const rClr = rFill ? findFirstTag(rFill, 'srgbClr') : null;
            const color = rClr && rClr.getAttribute('val') ? '#' + rClr.getAttribute('val') : '#0f172a';

            if (allLines.length === 1) {
              firstColor = color;
              firstSize = fontSize;
            }

            ctx.save();
            ctx.fillStyle = color;
            ctx.font = `${bold ? '700 ' : '500 '}${fontSize}px "Segoe UI", sans-serif`;
            ctx.textBaseline = 'top';
            const words = pText.split(/(\s+)/);
            let line = '';
            const maxW = Math.max(40, w - 20);
            for (const word of words) {
              const test = line + word;
              if (ctx.measureText(test).width > maxW && line.trim()) {
                ctx.fillText(line, x + 10, curY);
                line = word.trimStart();
                curY += fontSize * 1.28;
              } else {
                line = test;
              }
            }
            if (line) {
              ctx.fillText(line, x + 10, curY);
              curY += fontSize * 1.32;
            }
            ctx.restore();
          }

          if (allLines.length) {
            editableObjects.push({
              kind: 'text',
              id: uid('txt'),
              x: x + 10,
              y: y + 10,
              w,
              h,
              text: allLines.join('\n'),
              color: firstColor,
              fontSize: firstSize
            });
          }
        }
      }
    }

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width: slideW,
      height: slideH,
      editableObjects
    };
  }

  async function parsePptxMetadata(file) {
    if (typeof window.JSZip === 'undefined') {
      throw new Error('JSZip library not loaded');
    }
    const buf = await file.arrayBuffer();
    const zip = await window.JSZip.loadAsync(buf);
    const presXml = await zip.file('ppt/presentation.xml')?.async('string');
    const presRelsXml = await zip.file('ppt/_rels/presentation.xml.rels')?.async('string');
    if (!presXml) throw new Error('Invalid PPTX structure');

    const presDoc = new DOMParser().parseFromString(presXml, 'application/xml');
    const presRels = parseRelsXml(presRelsXml);
    const sldSz = findFirstTag(presDoc, 'sldSz');
    const emuW = sldSz ? Number(sldSz.getAttribute('cx') || 9144000) : 9144000;
    const emuH = sldSz ? Number(sldSz.getAttribute('cy') || 5143500) : 5143500;
    const slideW = 1280;
    const slideH = Math.round((emuH / emuW) * slideW);

    const sldIds = findAllTags(presDoc, 'sldId');
    let slidePaths = [];
    for (const s of sldIds) {
      const rId = getAttrAny(s, ['r:id', 'id']);
      const target = presRels.get(rId);
      if (target) slidePaths.push(resolveZipPath('ppt/', target));
    }
    if (slidePaths.length === 0) {
      slidePaths = Object.keys(zip.files)
        .filter(k => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
        .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    }
    return { zip, slidePaths, slideW, slideH, emuW, emuH };
  }

  // Fallback text extractor for legacy binary .ppt (1997-2003 OLE2)
  function extractLegacyPptSlides(arrayBuffer, fileName) {
    const bytes = new Uint8Array(arrayBuffer);
    // Scan for readable UTF-16LE / ASCII blocks (heuristic for binary .ppt text)
    const chunks = [];
    let cur = '';
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const lo = bytes[i];
      const hi = bytes[i + 1];
      if (hi === 0 && ((lo >= 32 && lo <= 126) || lo === 13 || lo === 10)) {
        cur += lo === 13 ? '\n' : String.fromCharCode(lo);
      } else {
        if (cur.trim().length >= 8) chunks.push(cur.trim());
        cur = '';
      }
    }
    if (cur.trim().length >= 8) chunks.push(cur.trim());
    const filtered = chunks.filter(t => /[a-zA-Z0-9]{3,}/.test(t) && !/^(PowerPoint|Root Entry|Document|Summary|Times New Roman|Arial|Calibri)/i.test(t));

    // Group into slide-sized chunks
    const slides = [];
    const perSlide = 5;
    for (let i = 0; i < Math.max(1, filtered.length); i += perSlide) {
      const body = filtered.slice(i, i + perSlide).join('\n\n') || `(Legacy binary .ppt "${fileName}" — save as .pptx or .pdf for full slide graphics)`;
      slides.push(body);
    }
    return slides;
  }

  function openDocumentModal(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'pdf') {
      openPdfImportDialog(file);
    } else if (ext === 'pptx') {
      openPptxImportDialog(file);
    } else if (ext === 'ppt') {
      importLegacyPpt(file);
    } else {
      showToast('Unsupported document type. Choose .pdf, .pptx, or .ppt');
    }
  }

  async function openPdfImportDialog(file) {
    if (!configurePdfJs()) {
      showToast('PDF.js failed to load');
      return;
    }

    showToast('Reading PDF...', 1500);
    let pdfDoc;
    try {
      const data = await file.arrayBuffer();
      const opts = { data };
      if (location.protocol === 'file:') opts.disableWorker = true;
      pdfDoc = await window.pdfjsLib.getDocument(opts).promise;
    } catch (err) {
      showToast(`Could not open PDF: ${err.message || err}`);
      return;
    }

    const total = pdfDoc.numPages;
    window.Note3.UI.openModal(`Open PDF — ${file.name}`, (body) => {
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="font-size:13px;color:#cbd5e1;">Detected <strong>${total}</strong> page${total > 1 ? 's' : ''}. Each page opens as a Note 3 slide you can zoom, annotate, and erase on without erasing the PDF.</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label style="font-size:12px;color:#94a3b8;">From Page</label>
              <input id="imp-from" type="number" min="1" max="${total}" value="1" class="dark-input" />
            </div>
            <div>
              <label style="font-size:12px;color:#94a3b8;">To Page</label>
              <input id="imp-to" type="number" min="1" max="${total}" value="${Math.min(total, 20)}" class="dark-input" />
            </div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label style="font-size:12px;color:#94a3b8;">Render Quality</label>
              <select id="imp-scale" class="dark-input">
                <option value="1.5" selected>Standard (1.5x — Fast)</option>
                <option value="2.0">High Resolution (2.0x)</option>
              </select>
            </div>
            <div>
              <label style="font-size:12px;color:#94a3b8;">Import Mode</label>
              <select id="imp-mode" class="dark-input">
                <option value="append" selected>Append to Current Board</option>
                <option value="replace">Open as New Notebook</option>
              </select>
            </div>
          </div>
          <div id="imp-progress" class="hidden" style="font-size:13px;color:#4ade80;font-weight:600;"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button id="imp-cancel" class="btn-secondary">Cancel</button>
            <button id="imp-go" class="btn-primary">Import PDF Pages</button>
          </div>
        </div>
      `;

      body.querySelector('#imp-cancel').addEventListener('click', window.Note3.UI.closeModal);
      body.querySelector('#imp-go').addEventListener('click', async () => {
        const from = Math.max(1, Math.min(total, Number(body.querySelector('#imp-from').value) || 1));
        const to = Math.max(from, Math.min(total, Number(body.querySelector('#imp-to').value) || total));
        const scale = Number(body.querySelector('#imp-scale').value) || 1.5;
        const mode = body.querySelector('#imp-mode').value;
        const prog = body.querySelector('#imp-progress');
        const goBtn = body.querySelector('#imp-go');

        goBtn.disabled = true;
        prog.classList.remove('hidden');

        const importedPages = [];
        for (let pNum = from; pNum <= to; pNum++) {
          prog.textContent = `Rendering page ${pNum} of ${to}...`;
          const pdfPage = await pdfDoc.getPage(pNum);
          const vp = pdfPage.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(vp.width);
          canvas.height = Math.round(vp.height);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;

          const np = createPage('whiteboard');
          np.bgImage = {
            dataUrl: canvas.toDataURL('image/jpeg', 0.9),
            width: canvas.width,
            height: canvas.height
          };
          np.camera = computeFitCamera(canvas.width, canvas.height);
          importedPages.push(np);
        }

        applyImportedPages(importedPages, mode);
        window.Note3.UI.closeModal();
        showToast(`Imported ${importedPages.length} PDF page${importedPages.length > 1 ? 's' : ''}`);
      });
    });
  }

  async function openPptxImportDialog(file) {
    showToast('Reading PowerPoint slides...', 1500);
    let meta;
    try {
      meta = await parsePptxMetadata(file);
    } catch (err) {
      showToast(`Could not open PPTX: ${err.message || err}`);
      return;
    }

    const total = meta.slidePaths.length;
    window.Note3.UI.openModal(`Open PowerPoint — ${file.name}`, (body) => {
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="font-size:13px;color:#cbd5e1;">Detected <strong>${total}</strong> slide${total > 1 ? 's' : ''} (${meta.slideW}&times;${meta.slideH}).</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div>
              <label style="font-size:12px;color:#94a3b8;">Import Mode</label>
              <select id="ppt-mode" class="dark-input">
                <option value="append" selected>Append to Current Board</option>
                <option value="replace">Open as New Notebook</option>
              </select>
            </div>
            <div style="display:flex;align-items:center;gap:8px;padding-top:18px;">
              <input id="ppt-lock" type="checkbox" checked />
              <label for="ppt-lock" style="font-size:12.5px;color:#e2e8f0;cursor:pointer;">Lock slides (eraser only clears your ink)</label>
            </div>
          </div>
          <div id="ppt-progress" class="hidden" style="font-size:13px;color:#4ade80;font-weight:600;"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button id="ppt-cancel" class="btn-secondary">Cancel</button>
            <button id="ppt-go" class="btn-primary">Import ${total} Slide${total > 1 ? 's' : ''}</button>
          </div>
        </div>
      `;

      body.querySelector('#ppt-cancel').addEventListener('click', window.Note3.UI.closeModal);
      body.querySelector('#ppt-go').addEventListener('click', async () => {
        const mode = body.querySelector('#ppt-mode').value;
        const lockBg = body.querySelector('#ppt-lock').checked;
        const prog = body.querySelector('#ppt-progress');
        body.querySelector('#ppt-go').disabled = true;
        prog.classList.remove('hidden');

        const importedPages = [];
        for (let i = 0; i < total; i++) {
          prog.textContent = `Rendering slide ${i + 1} of ${total}...`;
          const sPath = meta.slidePaths[i];
          const sXml = await meta.zip.file(sPath)?.async('string');
          const relPath = sPath.replace('ppt/slides/', 'ppt/slides/_rels/') + '.rels';
          const relXml = await meta.zip.file(relPath)?.async('string');
          const sDoc = new DOMParser().parseFromString(sXml || '<p:sld/>', 'application/xml');
          sDoc._emuW = meta.emuW;
          sDoc._emuH = meta.emuH;
          const rels = parseRelsXml(relXml);

          const rendered = await renderPptxSlideToCanvas(sDoc, rels, meta.zip, meta.slideW, meta.slideH);
          const np = createPage('whiteboard');
          if (lockBg) {
            np.bgImage = { dataUrl: rendered.dataUrl, width: rendered.width, height: rendered.height };
          } else {
            np.objects = rendered.editableObjects;
          }
          np.camera = computeFitCamera(rendered.width, rendered.height);
          importedPages.push(np);
        }

        applyImportedPages(importedPages, mode);
        window.Note3.UI.closeModal();
        showToast(`Imported ${importedPages.length} PPTX slide${importedPages.length > 1 ? 's' : ''}`);
      });
    });
  }

  async function importLegacyPpt(file) {
    const buf = await file.arrayBuffer();
    const slideTexts = extractLegacyPptSlides(buf, file.name);
    const importedPages = slideTexts.map((txt, idx) => {
      const np = createPage('whiteboard');
      np.objects.push({
        kind: 'sticky',
        id: uid('ppt'),
        x: 80,
        y: 60,
        w: 760,
        h: 420,
        bgColor: '#f1f5f9',
        fontSize: 20,
        text: `Slide ${idx + 1} — ${file.name}\n\n${txt}`
      });
      return np;
    });
    applyImportedPages(importedPages, 'append');
    showToast(`Imported ${importedPages.length} legacy .ppt slide(s) (save as .pptx/.pdf for full visuals)`, 3800);
  }

  function applyImportedPages(importedPages, mode) {
    if (!importedPages.length) return;
    if (mode === 'replace') {
      state.pages = importedPages;
      state.currentPageIndex = 0;
    } else {
      const insertAt = state.currentPageIndex + 1;
      state.pages.splice(insertAt, 0, ...importedPages);
      state.currentPageIndex = insertAt;
    }
    state.selectedIds.clear();
    // Auto-select contrasting dark ink on white PDF/PPT slides if pen was white
    if (state.pen.color.toLowerCase() === '#ffffff') {
      state.pen.color = '#0f172a';
      state.shape.strokeColor = '#0f172a';
      state.text.color = '#0f172a';
      const dot = document.getElementById('pen-color-dot');
      if (dot) dot.style.background = '#0f172a';
      document.querySelectorAll('.side-swatch').forEach(sw => {
        sw.classList.toggle('active', sw.dataset.color.toLowerCase() === '#0f172a');
      });
    }
    Renderer.renderAll();
    window.Note3.UI.syncPageUI();
    scheduleAutosave();
  }

  function handleDroppedOrSelectedFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'pdf' || ext === 'pptx' || ext === 'ppt') {
      openDocumentModal(file);
    } else if (ext === 'note3' || ext === 'json') {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          if (loadFromData(JSON.parse(reader.result))) {
            Renderer.renderAll();
            window.Note3.UI.syncPageUI();
            showToast('Notebook loaded');
          }
        } catch (e) {
          showToast('Invalid .note3 file');
        }
      };
      reader.readAsText(file);
    } else if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 480;
          const s = Math.min(1, maxW / img.width);
          const w = Math.round(img.width * s);
          const h = Math.round(img.height * s);
          const page = currentPage();
          pushHistory(page);
          page.objects.push({
            kind: 'image',
            id: uid('img'),
            x: 120,
            y: 80,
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
    }
  }

  window.Note3.Importer = {
    openDocumentModal,
    handleDroppedOrSelectedFile,
    computeFitCamera
  };
})();
