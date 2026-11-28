// Funciones puras para los trazos (coordenadas de flujo).
import getStroke from 'perfect-freehand';
import type { StrokePoint } from '../types';

export const MAX_POINTS = 2000;

/** Convierte puntos de un trazo en el atributo `d` del polígono que genera perfect-freehand. */
export function strokePath(points: StrokePoint[], width: number, complete: boolean): string {
  const outline = getStroke(points, {
    size: width,
    thinning: 0.5,
    smoothing: 0.5,
    streamline: 0.35,
    // El ratón registra presión constante; el lápiz, la real.
    simulatePressure: false,
    last: complete,
  });
  const first = outline[0];
  if (!first) return '';
  let d = `M ${first[0].toFixed(2)} ${first[1].toFixed(2)} Q`;
  for (let i = 0; i < outline.length; i++) {
    const [x0, y0] = outline[i]!;
    const [x1, y1] = outline[(i + 1) % outline.length]!;
    d += ` ${x0.toFixed(2)} ${y0.toFixed(2)} ${((x0 + x1) / 2).toFixed(2)} ${((y0 + y1) / 2).toFixed(2)}`;
  }
  return `${d} Z`;
}

function thin(points: StrokePoint[], minDistance: number): StrokePoint[] {
  if (points.length <= 2) return points;
  const result: StrokePoint[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!;
    const prev = result[result.length - 1]!;
    if (Math.hypot(p[0] - prev[0], p[1] - prev[1]) >= minDistance) result.push(p);
  }
  result.push(points[points.length - 1]!);
  return result;
}

/** Descarta puntos demasiado juntos hasta no superar MAX_POINTS. */
export function simplify(points: StrokePoint[], minDistance: number): StrokePoint[] {
  let tolerance = minDistance;
  let result = thin(points, tolerance);
  while (result.length > MAX_POINTS) {
    tolerance *= 1.5;
    result = thin(result, tolerance);
  }
  return result;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Resta el origen (esquina de la tarjeta o 0,0) y redondea. */
export function toStored(points: StrokePoint[], originX: number, originY: number): StrokePoint[] {
  return points.map(([x, y, p]): StrokePoint => [round1(x - originX), round1(y - originY), round1(p)]);
}

type XY = { x: number; y: number };

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

function segmentsCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const side = (p: XY, q: XY, r: XY) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** ¿El movimiento del borrador de `from` a `to` pasa a menos de `radius` del trazo? */
export function strokeHit(
  points: StrokePoint[],
  offset: XY,
  from: XY,
  to: XY,
  radius: number,
): boolean {
  const a = { x: from.x - offset.x, y: from.y - offset.y };
  const b = { x: to.x - offset.x, y: to.y - offset.y };
  for (let i = 0; i < points.length; i++) {
    const [cx, cy] = points[i]!;
    const [dx, dy] = points[i + 1] ?? points[i]!;
    if (
      distanceToSegment(a.x, a.y, cx, cy, dx, dy) <= radius ||
      distanceToSegment(b.x, b.y, cx, cy, dx, dy) <= radius ||
      distanceToSegment(cx, cy, a.x, a.y, b.x, b.y) <= radius ||
      distanceToSegment(dx, dy, a.x, a.y, b.x, b.y) <= radius ||
      segmentsCross(a, b, { x: cx, y: cy }, { x: dx, y: dy })
    ) {
      return true;
    }
  }
  return false;
}
