/* Note 3 Smartboard — High-FPS Multi-Layer Canvas Renderer */
(function () {
  window.Note3 = window.Note3 || {};
  const { THEMES, state, currentPage, Geometry } = window.Note3;

  const bgCanvas = document.getElementById('bg-canvas');
  const mainCanvas = document.getElementById('main-canvas');
  const activeCanvas = document.getElementById('active-canvas');
  const bgCtx = bgCanvas.getContext('2d');
  const mainCtx = mainCanvas.getContext('2d');
  const activeCtx = activeCanvas.getContext('2d');

  const imageCache = new Map();
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resizeCanvases() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const c of [bgCanvas, mainCanvas, activeCanvas]) {
      c.width = Math.floor(viewW * dpr);
      c.height = Math.floor(viewH * dpr);
      c.style.width = `${viewW}px`;
      c.style.height = `${viewH}px`;
    }
    renderAll();
  }

  function getCachedImage(src, onLoad) {
    if (!src) return null;
    if (imageCache.has(src)) {
      const entry = imageCache.get(src);
      return entry.loaded ? entry.img : null;
    }
    const img = new Image();
    const entry = { img, loaded: false };
    imageCache.set(src, entry);
    img.onload = () => {
      entry.loaded = true;
      if (onLoad) onLoad();
    };
    img.src = src;
    return null;
  }

  function renderBackground(ctx = bgCtx, page = currentPage(), width = viewW, height = viewH, scaleDpr = dpr) {
    const theme = THEMES[page.theme] || THEMES.greenboard;
    const cam = page.camera;

    ctx.save();
    ctx.setTransform(scaleDpr, 0, 0, scaleDpr, 0, 0);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle board vignette on greenboard/blackboard for Note 3 feel
    if (page.theme === 'greenboard' || page.theme === 'blackboard') {
      const grad = ctx.createRadialGradient(
        width * 0.5, height * 0.45, Math.min(width, height) * 0.15,
        width * 0.5, height * 0.5, Math.max(width, height) * 0.78
      );
      grad.addColorStop(0, 'rgba(255,255,255,0.03)');
      grad.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // World-space patterns
    ctx.save();
    ctx.translate(cam.x, cam.y);
    ctx.scale(cam.zoom, cam.zoom);

    const worldLeft = -cam.x / cam.zoom;
    const worldTop = -cam.y / cam.zoom;
    const worldRight = worldLeft + width / cam.zoom;
    const worldBottom = worldTop + height / cam.zoom;

    if (theme.pattern === 'grid') {
      const step = 36;
      const startX = Math.floor(worldLeft / step) * step;
      const startY = Math.floor(worldTop / step) * step;
      ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.08)';
      ctx.lineWidth = 1 / cam.zoom;
      ctx.beginPath();
      for (let x = startX; x <= worldRight; x += step) {
        ctx.moveTo(x, worldTop);
        ctx.lineTo(x, worldBottom);
      }
      for (let y = startY; y <= worldBottom; y += step) {
        ctx.moveTo(worldLeft, y);
        ctx.lineTo(worldRight, y);
      }
      ctx.stroke();

      // Major grid lines every 5 cells
      const major = step * 5;
      ctx.strokeStyle = theme.dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.16)';
      ctx.beginPath();
      for (let x = Math.floor(worldLeft / major) * major; x <= worldRight; x += major) {
        ctx.moveTo(x, worldTop);
        ctx.lineTo(x, worldBottom);
      }
      for (let y = Math.floor(worldTop / major) * major; y <= worldBottom; y += major) {
        ctx.moveTo(worldLeft, y);
        ctx.lineTo(worldRight, y);
      }
      ctx.stroke();
    } else if (theme.pattern === 'ruled') {
      const step = 42;
      const startY = Math.floor(worldTop / step) * step;
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.22)';
      ctx.lineWidth = 1 / cam.zoom;
      ctx.beginPath();
      for (let y = startY; y <= worldBottom; y += step) {
        ctx.moveTo(worldLeft, y);
        ctx.lineTo(worldRight, y);
      }
      ctx.stroke();
      // Left margin red line
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.beginPath();
      ctx.moveTo(96, worldTop);
      ctx.lineTo(96, worldBottom);
      ctx.stroke();
    } else if (theme.pattern === 'english') {
      const groupH = 96;
      const lineGap = 16;
      const startY = Math.floor(worldTop / groupH) * groupH;
      for (let y = startY; y <= worldBottom; y += groupH) {
        for (let i = 0; i < 4; i++) {
          ctx.strokeStyle = i === 2 ? 'rgba(239, 68, 68, 0.45)' : 'rgba(59, 130, 246, 0.32)';
          ctx.lineWidth = (i === 2 ? 1.4 : 1) / cam.zoom;
          ctx.setLineDash(i === 1 ? [6 / cam.zoom, 5 / cam.zoom] : []);
          ctx.beginPath();
          ctx.moveTo(worldLeft, y + i * lineGap);
          ctx.lineTo(worldRight, y + i * lineGap);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    } else if (theme.pattern === 'dots') {
      const step = 30;
      const startX = Math.floor(worldLeft / step) * step;
      const startY = Math.floor(worldTop / step) * step;
      ctx.fillStyle = 'rgba(100, 116, 139, 0.42)';
      const r = 1.4 / cam.zoom;
      for (let x = startX; x <= worldRight; x += step) {
        for (let y = startY; y <= worldBottom; y += step) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (theme.pattern === 'music') {
      const groupH = 110;
      const gap = 12;
      const startY = Math.floor(worldTop / groupH) * groupH;
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.35)';
      ctx.lineWidth = 1 / cam.zoom;
      ctx.beginPath();
      for (let y = startY; y <= worldBottom; y += groupH) {
        for (let i = 0; i < 5; i++) {
          ctx.moveTo(worldLeft, y + i * gap);
          ctx.lineTo(worldRight, y + i * gap);
        }
      }
      ctx.stroke();
    }

    if (page.bgImage && page.bgImage.dataUrl) {
      const img = getCachedImage(page.bgImage.dataUrl, () => renderAll());
      if (img) {
        ctx.drawImage(img, 0, 0, page.bgImage.width || img.width, page.bgImage.height || img.height);
      }
    }

    ctx.restore();
    ctx.restore();
  }

  // Soft Pen variable-width ribbon builder
  function drawSoftPenStroke(ctx, pts, baseWidth, color) {
    if (pts.length === 0) return;
    ctx.fillStyle = color;

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, Math.max(0.8, (baseWidth * (pts[0].p || 0.7)) / 2), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    // Build smooth midline samples & left/right outlines
    const leftPts = [];
    const rightPts = [];
    const n = pts.length;

    for (let i = 0; i < n; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[Math.min(n - 1, i + 1)];
      let tx = p2.x - p0.x;
      let ty = p2.y - p0.y;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      const nx = -ty;
      const ny = tx;

      // Natural taper at very start and very end
      let taper = 1;
      if (i === 0) taper = 0.55;
      else if (i === n - 1) taper = 0.45;
      else if (i === n - 2) taper = 0.78;

      const pressure = p1.p !== undefined ? p1.p : 0.75;
      const r = Math.max(0.65, (baseWidth * (0.45 + 0.72 * pressure) * taper) / 2);
      leftPts.push({ x: p1.x + nx * r, y: p1.y + ny * r });
      rightPts.push({ x: p1.x - nx * r, y: p1.y - ny * r });
    }

    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i < leftPts.length - 1; i++) {
      const mx = (leftPts[i].x + leftPts[i + 1].x) / 2;
      const my = (leftPts[i].y + leftPts[i + 1].y) / 2;
      ctx.quadraticCurveTo(leftPts[i].x, leftPts[i].y, mx, my);
    }
    const lastL = leftPts[leftPts.length - 1];
    ctx.lineTo(lastL.x, lastL.y);

    // Round end cap
    const endP = pts[n - 1];
    const endR = Math.max(0.65, (baseWidth * (endP.p || 0.7) * 0.45) / 2);
    ctx.arc(endP.x, endP.y, endR, Math.atan2(lastL.y - endP.y, lastL.x - endP.x), Math.atan2(rightPts[n - 1].y - endP.y, rightPts[n - 1].x - endP.x));

    for (let i = rightPts.length - 2; i >= 1; i--) {
      const mx = (rightPts[i].x + rightPts[i - 1].x) / 2;
      const my = (rightPts[i].y + rightPts[i - 1].y) / 2;
      ctx.quadraticCurveTo(rightPts[i].x, rightPts[i].y, mx, my);
    }
    ctx.lineTo(rightPts[0].x, rightPts[0].y);
    ctx.closePath();
    ctx.fill();
  }

  function drawSmoothLineStroke(ctx, pts, width, color, alpha = 1, lineCap = 'round') {
    if (pts.length === 0) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = lineCap;
    ctx.lineJoin = 'round';

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, width / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) / 2;
      const my = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.stroke();
    ctx.restore();
  }

  function drawChalkStroke(ctx, pts, width, color) {
    drawSmoothLineStroke(ctx, pts, width, color, 0.84, 'round');
    // Subtle chalk grain highlight
    ctx.save();
    ctx.globalAlpha *= 0.28;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, width * 0.45);
    ctx.setLineDash([2, 3]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const ox = ((i * 7) % 3) - 1;
      const oy = ((i * 13) % 3) - 1;
      if (i === 0) ctx.moveTo(pts[i].x + ox, pts[i].y + oy);
      else ctx.lineTo(pts[i].x + ox, pts[i].y + oy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawStroke(ctx, obj) {
    const style = obj.style || 'soft';
    if (style === 'highlighter') {
      drawSmoothLineStroke(ctx, obj.points, obj.width, obj.color, 0.36, 'round');
    } else if (style === 'chalk') {
      drawChalkStroke(ctx, obj.points, obj.width, obj.color);
    } else if (style === 'marker' || style === 'smart') {
      drawSmoothLineStroke(ctx, obj.points, obj.width, obj.color, 1, 'round');
    } else {
      drawSoftPenStroke(ctx, obj.points, obj.width, obj.color);
    }
  }

  function drawArrowHead(ctx, fromX, fromY, toX, toY, size) {
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const len = Math.max(10, size * 3.5);
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - len * Math.cos(angle - Math.PI / 7), toY - len * Math.sin(angle - Math.PI / 7));
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - len * Math.cos(angle + Math.PI / 7), toY - len * Math.sin(angle + Math.PI / 7));
    ctx.stroke();
  }

  function drawPolygon(ctx, cx, cy, rx, ry, sides, rot = -Math.PI / 2) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rot + (i * Math.PI * 2) / sides;
      const px = cx + rx * Math.cos(a);
      const py = cy + ry * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawShape(ctx, obj) {
    ctx.save();
    ctx.strokeStyle = obj.strokeColor || '#ffffff';
    ctx.lineWidth = obj.width || 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const hasFill = obj.fillColor && obj.fillColor !== 'transparent';
    if (hasFill) ctx.fillStyle = obj.fillColor;

    const type = obj.shapeType;
    if (type === 'line' || type === 'dashedLine' || type === 'arrow' || type === 'doubleArrow') {
      if (type === 'dashedLine') ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(obj.x, obj.y);
      ctx.lineTo(obj.x2, obj.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (type === 'arrow' || type === 'doubleArrow') {
        drawArrowHead(ctx, obj.x, obj.y, obj.x2, obj.y2, obj.width || 3);
      }
      if (type === 'doubleArrow') {
        drawArrowHead(ctx, obj.x2, obj.y2, obj.x, obj.y, obj.width || 3);
      }
      ctx.restore();
      return;
    }

    const x = obj.w < 0 ? obj.x + obj.w : obj.x;
    const y = obj.h < 0 ? obj.y + obj.h : obj.y;
    const w = Math.abs(obj.w);
    const h = Math.abs(obj.h);
    const cx = x + w / 2;
    const cy = y + h / 2;

    if (type === 'rect') {
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'roundRect') {
      const r = Math.min(18, w * 0.2, h * 0.2);
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'circle' || type === 'ellipse') {
      const rx = type === 'circle' ? Math.max(w, h) / 2 : w / 2;
      const ry = type === 'circle' ? Math.max(w, h) / 2 : h / 2;
      ctx.beginPath();
      ctx.ellipse(x + rx, y + ry, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'rightTriangle') {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(x + w, cy);
      ctx.lineTo(cx, y + h);
      ctx.lineTo(x, cy);
      ctx.closePath();
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'pentagon') {
      drawPolygon(ctx, cx, cy, w / 2, h / 2, 5);
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'hexagon') {
      drawPolygon(ctx, cx, cy, w / 2, h / 2, 6);
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'star') {
      ctx.beginPath();
      const outerR = Math.min(w, h) / 2;
      const innerR = outerR * 0.42;
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (hasFill) ctx.fill();
      ctx.stroke();
    } else if (type === 'axes') {
      ctx.beginPath();
      ctx.moveTo(x, cy);
      ctx.lineTo(x + w, cy);
      ctx.moveTo(cx, y + h);
      ctx.lineTo(cx, y);
      ctx.stroke();
      drawArrowHead(ctx, x, cy, x + w, cy, obj.width || 3);
      drawArrowHead(ctx, cx, y + h, cx, y, obj.width || 3);
      // Ticks
      ctx.lineWidth = Math.max(1, (obj.width || 3) * 0.6);
      ctx.beginPath();
      for (let tx = cx + 30; tx < x + w - 16; tx += 30) {
        ctx.moveTo(tx, cy - 4);
        ctx.lineTo(tx, cy + 4);
      }
      for (let tx = cx - 30; tx > x + 12; tx -= 30) {
        ctx.moveTo(tx, cy - 4);
        ctx.lineTo(tx, cy + 4);
      }
      for (let ty = cy + 30; ty < y + h - 12; ty += 30) {
        ctx.moveTo(cx - 4, ty);
        ctx.lineTo(cx + 4, ty);
      }
      for (let ty = cy - 30; ty > y + 16; ty -= 30) {
        ctx.moveTo(cx - 4, ty);
        ctx.lineTo(cx + 4, ty);
      }
      ctx.stroke();
    } else if (type === 'cuboid') {
      const dx = Math.min(w * 0.28, 48);
      const dy = Math.min(h * 0.25, 42);
      const fw = w - dx;
      const fh = h - dy;
      // Front face
      ctx.strokeRect(x, y + dy, fw, fh);
      // Back visible edges
      ctx.beginPath();
      ctx.moveTo(x, y + dy);
      ctx.lineTo(x + dx, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + fh);
      ctx.lineTo(x + fw, y + h);
      ctx.moveTo(x + fw, y + dy);
      ctx.lineTo(x + w, y);
      ctx.stroke();
      // Dashed hidden edges
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(x + dx, y);
      ctx.lineTo(x + dx, y + fh);
      ctx.lineTo(x, y + h);
      ctx.moveTo(x + dx, y + fh);
      ctx.lineTo(x + w, y + fh);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (type === 'cylinder') {
      const ry = Math.min(h * 0.16, 28);
      const rx = Math.max(2, w / 2);
      ctx.beginPath();
      ctx.ellipse(cx, y + ry, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y + ry);
      ctx.lineTo(x, y + h - ry);
      ctx.moveTo(x + w, y + ry);
      ctx.lineTo(x + w, y + h - ry);
      ctx.stroke();
      // Bottom front solid, back dashed
      ctx.beginPath();
      ctx.ellipse(cx, y + h - ry, rx, ry, 0, 0, Math.PI);
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, y + h - ry, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (type === 'cone') {
      const ry = Math.min(h * 0.16, 26);
      const rx = Math.max(2, w / 2);
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(x, y + h - ry);
      ctx.moveTo(cx, y);
      ctx.lineTo(x + w, y + h - ry);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, y + h - ry, rx, ry, 0, 0, Math.PI);
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, y + h - ry, rx, ry, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (type === 'sphere') {
      const r = Math.max(4, Math.min(w, h) / 2);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.34, 0, 0, Math.PI);
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.34, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (type === 'pyramid') {
      const apex = { x: cx, y };
      const bl = { x, y: y + h - h * 0.15 };
      const br = { x: x + w * 0.72, y: y + h };
      const back = { x: x + w, y: y + h * 0.72 };
      ctx.beginPath();
      ctx.moveTo(apex.x, apex.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(apex.x, apex.y);
      ctx.moveTo(br.x, br.y);
      ctx.lineTo(back.x, back.y);
      ctx.lineTo(apex.x, apex.y);
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(bl.x, bl.y);
      ctx.lineTo(back.x, back.y);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (type === 'prism') {
      const offX = w * 0.32;
      const offY = h * 0.22;
      const fw = w - offX;
      ctx.beginPath();
      ctx.moveTo(x + fw / 2, y + offY);
      ctx.lineTo(x + fw, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + fw / 2, y + offY);
      ctx.lineTo(x + fw / 2 + offX, y);
      ctx.lineTo(x + w, y + h - offY);
      ctx.lineTo(x + fw, y + h);
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + offX, y + h - offY);
      ctx.lineTo(x + w, y + h - offY);
      ctx.moveTo(x + offX, y + h - offY);
      ctx.lineTo(x + fw / 2 + offX, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  function drawTextObj(ctx, obj) {
    ctx.save();
    const fontSize = obj.fontSize || 26;
    ctx.font = `${obj.bold ? '700 ' : ''}${fontSize}px "Segoe UI", sans-serif`;
    ctx.fillStyle = obj.color || '#ffffff';
    ctx.textBaseline = 'top';
    const lines = String(obj.text || '').split('\n');
    const lineH = fontSize * 1.32;
    let maxW = 40;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], obj.x, obj.y + i * lineH);
      maxW = Math.max(maxW, ctx.measureText(lines[i]).width);
    }
    obj.w = Math.max(maxW + 8, obj.w || 80);
    obj.h = Math.max(lines.length * lineH + 6, 36);
    ctx.restore();
  }

  function drawStickyObj(ctx, obj) {
    ctx.save();
    const w = obj.w || 210;
    const h = obj.h || 170;
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = obj.bgColor || '#fef08a';
    ctx.beginPath();
    ctx.roundRect(obj.x, obj.y, w, h, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // Top tape/header bar
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect(obj.x, obj.y, w, 22);

    ctx.fillStyle = '#1e293b';
    const fontSize = obj.fontSize || 18;
    ctx.font = `500 ${fontSize}px "Segoe UI", sans-serif`;
    ctx.textBaseline = 'top';
    const pad = 12;
    const maxLineW = w - pad * 2;
    const words = String(obj.text || '').split(/(\s+)/);
    let line = '';
    let ly = obj.y + 30;
    const lineH = fontSize * 1.35;
    for (const part of words) {
      if (part === '\n') {
        ctx.fillText(line, obj.x + pad, ly);
        line = '';
        ly += lineH;
        continue;
      }
      const test = line + part;
      if (ctx.measureText(test).width > maxLineW && line.trim()) {
        ctx.fillText(line, obj.x + pad, ly);
        line = part.trimStart();
        ly += lineH;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, obj.x + pad, ly);
    ctx.restore();
  }

  function drawImageObj(ctx, obj) {
    const img = getCachedImage(obj.src, () => renderAll());
    if (img) {
      ctx.drawImage(img, obj.x, obj.y, obj.w, obj.h);
    } else {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.strokeRect(obj.x, obj.y, obj.w, obj.h);
      ctx.restore();
    }
  }

  function drawMindMapObj(ctx, obj) {
    // Node-based Mind Map stored as { root, nodes: [{id, text, x, y, w, h, parentId, color}] }
    const nodes = obj.nodes || [];
    const byId = new Map(nodes.map(n => [n.id, n]));
    ctx.save();
    // Draw curved branches
    for (const node of nodes) {
      if (!node.parentId) continue;
      const parent = byId.get(node.parentId);
      if (!parent) continue;
      const px = parent.x + parent.w / 2;
      const py = parent.y + parent.h / 2;
      const nx = node.x + node.w / 2;
      const ny = node.y + node.h / 2;
      ctx.strokeStyle = node.color || '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.bezierCurveTo((px + nx) / 2, py, (px + nx) / 2, ny, nx, ny);
      ctx.stroke();
    }
    // Draw nodes
    for (const node of nodes) {
      ctx.fillStyle = node.parentId ? '#1e293b' : '#0f766e';
      ctx.strokeStyle = node.color || '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(node.x, node.y, node.w, node.h, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = `${node.parentId ? '600 14px' : '700 16px'} "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(node.text, node.x + node.w / 2, node.y + node.h / 2);
    }
    ctx.restore();
    // Update overall bounding box
    if (nodes.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const n of nodes) {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + n.w);
        maxY = Math.max(maxY, n.y + n.h);
      }
      obj.x = minX;
      obj.y = minY;
      obj.w = maxX - minX;
      obj.h = maxY - minY;
    }
  }

  function drawObject(ctx, obj) {
    if (obj.kind === 'stroke') drawStroke(ctx, obj);
    else if (obj.kind === 'shape') drawShape(ctx, obj);
    else if (obj.kind === 'text') drawTextObj(ctx, obj);
    else if (obj.kind === 'sticky') drawStickyObj(ctx, obj);
    else if (obj.kind === 'image') drawImageObj(ctx, obj);
    else if (obj.kind === 'mindmap') drawMindMapObj(ctx, obj);
  }

  function drawSelectionOverlay(ctx, page) {
    if (state.selectedIds.size === 0) return;
    const cam = page.camera;
    ctx.save();
    for (const obj of page.objects) {
      if (!state.selectedIds.has(obj.id)) continue;
      const b = Geometry.getObjectBounds(obj);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8 / cam.zoom;
      ctx.setLineDash([6 / cam.zoom, 4 / cam.zoom]);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.setLineDash([]);

      // Draw 4 corner handles when single selection
      if (state.selectedIds.size === 1) {
        const hs = 9 / cam.zoom;
        const corners = [
          [b.x, b.y],
          [b.x + b.w, b.y],
          [b.x + b.w, b.y + b.h],
          [b.x, b.y + b.h]
        ];
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.8 / cam.zoom;
        for (const [cx, cy] of corners) {
          ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
          ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
        }
      }
    }
    ctx.restore();
  }

  function renderMain() {
    const page = currentPage();
    const cam = page.camera;
    mainCtx.save();
    mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mainCtx.clearRect(0, 0, viewW, viewH);

    mainCtx.translate(cam.x, cam.y);
    mainCtx.scale(cam.zoom, cam.zoom);

    for (const obj of page.objects) {
      drawObject(mainCtx, obj);
    }
    drawSelectionOverlay(mainCtx, page);
    mainCtx.restore();

    renderMinimap();
  }

  // Active transient layer (live pen stroke, shape preview, marquee box, laser trail)
  let transientState = {
    stroke: null,
    shape: null,
    marquee: null,
    laserTrail: [] // [{x, y, t}]
  };

  function renderActive() {
    const page = currentPage();
    const cam = page.camera;
    activeCtx.save();
    activeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    activeCtx.clearRect(0, 0, viewW, viewH);

    activeCtx.translate(cam.x, cam.y);
    activeCtx.scale(cam.zoom, cam.zoom);

    if (transientState.stroke) {
      drawStroke(activeCtx, transientState.stroke);
    }
    if (transientState.shape) {
      drawShape(activeCtx, transientState.shape);
    }
    if (transientState.marquee) {
      const m = transientState.marquee;
      activeCtx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      activeCtx.strokeStyle = '#38bdf8';
      activeCtx.lineWidth = 1.5 / cam.zoom;
      activeCtx.fillRect(m.x, m.y, m.w, m.h);
      activeCtx.strokeRect(m.x, m.y, m.w, m.h);
    }

    // Laser pointer glowing trail
    if (transientState.laserTrail.length > 1) {
      const now = performance.now();
      const alive = transientState.laserTrail.filter(p => now - p.t < 750);
      transientState.laserTrail = alive;
      if (alive.length > 1) {
        activeCtx.save();
        activeCtx.lineCap = 'round';
        activeCtx.lineJoin = 'round';
        for (let i = 1; i < alive.length; i++) {
          const age = (now - alive[i].t) / 750;
          const alpha = Math.max(0, 1 - age);
          activeCtx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.9})`;
          activeCtx.shadowColor = '#ef4444';
          activeCtx.shadowBlur = 14;
          activeCtx.lineWidth = (6 * alpha + 2) / cam.zoom;
          activeCtx.beginPath();
          activeCtx.moveTo(alive[i - 1].x, alive[i - 1].y);
          activeCtx.lineTo(alive[i].x, alive[i].y);
          activeCtx.stroke();
        }
        const tip = alive[alive.length - 1];
        activeCtx.fillStyle = '#ffffff';
        activeCtx.beginPath();
        activeCtx.arc(tip.x, tip.y, 4.5 / cam.zoom, 0, Math.PI * 2);
        activeCtx.fill();
        activeCtx.restore();
      }
    }

    activeCtx.restore();
  }

  let laserLoopRunning = false;
  function startLaserLoop() {
    if (laserLoopRunning) return;
    laserLoopRunning = true;
    function tick() {
      if (transientState.laserTrail.length === 0) {
        laserLoopRunning = false;
        renderActive();
        return;
      }
      renderActive();
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function renderMinimap() {
    const box = document.getElementById('minimap-box');
    const zoomBadge = document.getElementById('zoom-badge');
    const page = currentPage();
    const cam = page.camera;
    const isTransformed = Math.abs(cam.zoom - 1) > 0.02 || Math.abs(cam.x) > 10 || Math.abs(cam.y) > 10;

    if (zoomBadge) {
      zoomBadge.classList.toggle('hidden', !isTransformed);
      zoomBadge.textContent = `${Math.round(cam.zoom * 100)}%`;
    }
    if (!box) return;
    box.classList.toggle('hidden', !isTransformed);
    if (!isTransformed) return;

    const mc = document.getElementById('minimap-canvas');
    const mctx = mc.getContext('2d');
    const theme = THEMES[page.theme] || THEMES.greenboard;
    mctx.fillStyle = theme.bg;
    mctx.fillRect(0, 0, mc.width, mc.height);

    // Compute world bounds including current viewport
    let minX = -cam.x / cam.zoom;
    let minY = -cam.y / cam.zoom;
    let maxX = minX + viewW / cam.zoom;
    let maxY = minY + viewH / cam.zoom;
    for (const o of page.objects) {
      const b = Geometry.getObjectBounds(o);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    const pad = 120;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    const spanW = Math.max(1, maxX - minX);
    const spanH = Math.max(1, maxY - minY);
    const s = Math.min(mc.width / spanW, mc.height / spanH);

    mctx.save();
    mctx.scale(s, s);
    mctx.translate(-minX, -minY);
    for (const o of page.objects) {
      if (o.kind === 'stroke') drawSmoothLineStroke(mctx, o.points, Math.max(3, o.width), o.color, 0.9);
      else drawObject(mctx, o);
    }
    mctx.restore();

    const vp = document.getElementById('minimap-viewport');
    const vx = ((-cam.x / cam.zoom) - minX) * s;
    const vy = ((-cam.y / cam.zoom) - minY) * s;
    const vw = (viewW / cam.zoom) * s;
    const vh = (viewH / cam.zoom) * s;
    vp.style.left = `${Math.max(0, vx)}px`;
    vp.style.top = `${Math.max(0, vy)}px`;
    vp.style.width = `${Math.min(mc.width, vw)}px`;
    vp.style.height = `${Math.min(mc.height, vh)}px`;
  }

  function renderPageThumbnail(page, w = 220, h = 128) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const scale = Math.min(w / Math.max(viewW, 1280), h / Math.max(viewH, 720));
    const theme = THEMES[page.theme] || THEMES.greenboard;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(page.camera.x, page.camera.y);
    ctx.scale(page.camera.zoom, page.camera.zoom);
    for (const obj of page.objects) {
      drawObject(ctx, obj);
    }
    ctx.restore();
    return c.toDataURL('image/png');
  }

  function renderAll() {
    renderBackground();
    renderMain();
    renderActive();
  }

  window.Note3.Renderer = {
    resizeCanvases,
    renderAll,
    renderBackground,
    renderMain,
    renderActive,
    transientState,
    startLaserLoop,
    renderPageThumbnail,
    drawObject,
    getViewSize: () => ({ width: viewW, height: viewH })
  };
})();
