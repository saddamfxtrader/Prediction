/*
 * Geometry of the meter's two triangles, shared by the dashboard's Master Meter (SVG,
 * src/ui/masterMeter.js) and the phone's floating window (canvas, src/ui/pipDraw.js): where a
 * triangle drawn with an outline reaches, so the R / S badges step down exactly as far as a
 * triangle reaches into their corner, and no further. Pure: no DOM.
 */

/** Corners of a path "Mx yLx yhdxz" (the dashboard's triangle markup). */
export function pathPoints(d) {
  const m = d.match(/^M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)h([\d.]+)z$/);
  if (!m) throw new Error(`not a triangle path: ${d}`);
  const [x1, y1, x2, y2, dx] = m.slice(1).map(Number);
  return [[x1, y1], [x2, y2], [x2 + dx, y2]];
}

/**
 * The outer edge of a convex polygon stroked `2 × half` wide with mitred joins: each corner
 * moved out along its bisector by half / sin(corner angle / 2).
 */
export function mitreOutline(pts, half) {
  return pts.map((p, i) => {
    const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
    const unit = (q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
    const [ux, uy] = unit(a), [vx, vy] = unit(b);
    const theta = Math.acos(Math.max(-1, Math.min(1, ux * vx + uy * vy)));
    const bx = -(ux + vx), by = -(uy + vy), bl = Math.hypot(bx, by) || 1;
    const k = half / Math.sin(theta / 2);
    return [p[0] + (bx / bl) * k, p[1] + (by / bl) * k];
  });
}

/** The points turned by `deg` degrees (clockwise on screen) about (cx, cy). */
export function rotateAbout(pts, deg, cx, cy) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}

/**
 * The lowest point (largest y) that any of the shapes ({ pts, pad }: convex polygons and how far
 * their outline reaches beyond them) has between x0 and x1; -Infinity when none is there.
 */
export function lowestIn(shapes, x0, x1) {
  let low = -Infinity;
  for (const { pts, pad = 0 } of shapes) {
    const a = x0 - pad, b = x1 + pad;
    const ys = pts.filter(([x]) => x >= a && x <= b).map(([, y]) => y);
    pts.forEach(([px, py], i) => {
      const [qx, qy] = pts[(i + 1) % pts.length];
      for (const x of [a, b]) {
        if ((x - px) * (x - qx) <= 0 && px !== qx) ys.push(py + ((x - px) / (qx - px)) * (qy - py));
      }
    });
    if (ys.length) low = Math.max(low, Math.max(...ys) + pad);
  }
  return low;
}
