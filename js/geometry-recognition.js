/* Note 3 Smartboard — Smart Shape Recognition & Geometry Math */
(function () {
  window.Note3 = window.Note3 || {};

  function dist(a, b) {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function pointToSegmentDist(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return dist(p, a);
    let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }

  function rdpSimplify(pts, epsilon) {
    if (pts.length < 3) return pts.slice();
    let maxD = 0;
    let idx = 0;
    const end = pts.length - 1;
    for (let i = 1; i < end; i++) {
      const d = pointToSegmentDist(pts[i], pts[0], pts[end]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsilon) {
      const left = rdpSimplify(pts.slice(0, idx + 1), epsilon);
      const right = rdpSimplify(pts.slice(idx), epsilon);
      return left.slice(0, -1).concat(right);
    }
    return [pts[0], pts[end]];
  }

  function getPointsBounds(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      x: minX,
      y: minY,
      w: Math.max(1, maxX - minX),
      h: Math.max(1, maxY - minY)
    };
  }

  /**
   * Recognize rough hand-drawn shape into a clean Note 3 vector shape object.
   * Returns null if it looks like freehand writing/scribble.
   */
  function recognizeShape(points, color, width) {
    if (!points || points.length < 6) return null;
    const box = getPointsBounds(points);
    const diag = Math.hypot(box.w, box.h);
    if (diag < 28) return null;

    let pathLen = 0;
    for (let i = 1; i < points.length; i++) {
      pathLen += dist(points[i - 1], points[i]);
    }
    const start = points[0];
    const end = points[points.length - 1];
    const endGap = dist(start, end);

    // 1. Straight Line (open, very low deviation from chord)
    if (endGap > diag * 0.72) {
      let maxDev = 0;
      for (const p of points) {
        const d = pointToSegmentDist(p, start, end);
        if (d > maxDev) maxDev = d;
      }
      if (maxDev < Math.max(12, diag * 0.07) && pathLen < endGap * 1.18) {
        return {
          kind: 'shape',
          shapeType: 'line',
          x: start.x,
          y: start.y,
          x2: end.x,
          y2: end.y,
          strokeColor: color,
          fillColor: 'transparent',
          width
        };
      }
    }

    // 2. Closed shapes (start and end reasonably close)
    const isClosed = endGap < Math.max(36, diag * 0.28);
    if (!isClosed) return null;

    // Check Circle / Ellipse via radial variance
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const rx = box.w / 2;
    const ry = box.h / 2;
    let radialErr = 0;
    for (const p of points) {
      const nx = (p.x - cx) / rx;
      const ny = (p.y - cy) / ry;
      const r = Math.hypot(nx, ny);
      radialErr += Math.abs(r - 1);
    }
    radialErr /= points.length;

    if (radialErr < 0.16 && pathLen < (Math.PI * (rx + ry)) * 1.35) {
      const aspect = Math.min(box.w, box.h) / Math.max(box.w, box.h);
      if (aspect > 0.82) {
        const size = (box.w + box.h) / 2;
        return {
          kind: 'shape',
          shapeType: 'circle',
          x: cx - size / 2,
          y: cy - size / 2,
          w: size,
          h: size,
          strokeColor: color,
          fillColor: 'transparent',
          width
        };
      }
      return {
        kind: 'shape',
        shapeType: 'ellipse',
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        strokeColor: color,
        fillColor: 'transparent',
        width
      };
    }

    // Simplify polygon to count corners
    const simplified = rdpSimplify(points, Math.max(8, diag * 0.055));
    // Remove closing duplicate vertex
    const verts = simplified.slice();
    if (verts.length > 2 && dist(verts[0], verts[verts.length - 1]) < Math.max(20, diag * 0.2)) {
      verts.pop();
    }

    if (verts.length === 3) {
      return {
        kind: 'shape',
        shapeType: 'triangle',
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        strokeColor: color,
        fillColor: 'transparent',
        width
      };
    }

    if (verts.length === 4 || verts.length === 5) {
      // Check bounding coverage for rectangle
      let edgeErr = 0;
      for (const p of points) {
        const dx = Math.min(Math.abs(p.x - box.x), Math.abs(p.x - (box.x + box.w)));
        const dy = Math.min(Math.abs(p.y - box.y), Math.abs(p.y - (box.y + box.h)));
        edgeErr += Math.min(dx, dy);
      }
      edgeErr /= points.length;
      if (edgeErr < Math.max(14, diag * 0.08)) {
        return {
          kind: 'shape',
          shapeType: 'rect',
          x: box.x,
          y: box.y,
          w: box.w,
          h: box.h,
          strokeColor: color,
          fillColor: 'transparent',
          width
        };
      }
    }

    return null;
  }

  /**
   * Compute axis-aligned bounding box of any canvas object in world coordinates.
   */
  function getObjectBounds(obj) {
    if (!obj) return { x: 0, y: 0, w: 0, h: 0 };
    if (obj.kind === 'stroke') {
      const b = getPointsBounds(obj.points);
      const pad = (obj.width || 4) / 2 + 2;
      return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
    }
    if (obj.kind === 'shape') {
      if (obj.shapeType === 'line' || obj.shapeType === 'arrow' || obj.shapeType === 'doubleArrow' || obj.shapeType === 'dashedLine') {
        const minX = Math.min(obj.x, obj.x2);
        const minY = Math.min(obj.y, obj.y2);
        const maxX = Math.max(obj.x, obj.x2);
        const maxY = Math.max(obj.y, obj.y2);
        return { x: minX - 6, y: minY - 6, w: Math.max(12, maxX - minX + 12), h: Math.max(12, maxY - minY + 12) };
      }
      const x = obj.w < 0 ? obj.x + obj.w : obj.x;
      const y = obj.h < 0 ? obj.y + obj.h : obj.y;
      return { x, y, w: Math.abs(obj.w), h: Math.abs(obj.h) };
    }
    if (obj.kind === 'text' || obj.kind === 'sticky' || obj.kind === 'image' || obj.kind === 'mindmap') {
      return { x: obj.x, y: obj.y, w: obj.w || 160, h: obj.h || 60 };
    }
    return { x: 0, y: 0, w: 40, h: 40 };
  }

  function hitTestObject(obj, wx, wy, tolerance = 10) {
    if (obj.kind === 'stroke') {
      const pts = obj.points;
      const r = Math.max(tolerance, (obj.width || 4) / 2 + 6);
      const b = getObjectBounds(obj);
      if (wx < b.x - r || wx > b.x + b.w + r || wy < b.y - r || wy > b.y + b.h + r) return false;
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) {
          if (Math.hypot(wx - pts[0].x, wy - pts[0].y) <= r) return true;
        } else {
          if (pointToSegmentDist({ x: wx, y: wy }, pts[i - 1], pts[i]) <= r) return true;
        }
      }
      return false;
    }

    if (obj.kind === 'shape' && (obj.shapeType === 'line' || obj.shapeType === 'arrow' || obj.shapeType === 'doubleArrow' || obj.shapeType === 'dashedLine')) {
      return pointToSegmentDist({ x: wx, y: wy }, { x: obj.x, y: obj.y }, { x: obj.x2, y: obj.y2 }) <= Math.max(tolerance, (obj.width || 3) + 6);
    }

    const b = getObjectBounds(obj);
    return wx >= b.x - tolerance && wx <= b.x + b.w + tolerance && wy >= b.y - tolerance && wy <= b.y + b.h + tolerance;
  }

  function rectsIntersect(a, b) {
    return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
  }

  window.Note3.Geometry = {
    dist,
    pointToSegmentDist,
    getPointsBounds,
    recognizeShape,
    getObjectBounds,
    hitTestObject,
    rectsIntersect
  };
})();
