const PI = 3.141592653589793, TAU = 6.283185307179586, HALF = 1.5707963267948966;
export const hypot = (x, y) => Math.sqrt(x * x + y * y);
export const sq = (x) => x * x;
export function sin(x) {
  x = x - TAU * Math.round(x / TAU);
  if (x > HALF) x = PI - x;
  else if (x < -HALF) x = -PI - x;
  const x2 = x * x;
  return x * (1 + x2 * (-1 / 6 + x2 * (1 / 120 + x2 * (-1 / 5040 + x2 * (1 / 362880 + x2 * (-1 / 39916800 + x2 * (1 / 6227020800 + x2 * (-1 / 1307674368000))))))));
}
export const cos = (x) => sin(x + HALF);
const T12 = 0.2679491924311227;
const R3 = 0.5773502691896257;
function atanSmall(x) {
  const x2 = x * x;
  let s = 0;
  for (let k = 12; k >= 0; k--) s = (k % 2 ? -1 : 1) / (2 * k + 1) + x2 * s;
  return x * s;
}
export function atan(x) {
  let sign = 1;
  if (x < 0) { sign = -1; x = -x; }
  let inv = false;
  if (x > 1) { x = 1 / x; inv = true; }
  let r;
  if (x > T12) r = PI / 6 + atanSmall((x - R3) / (1 + x * R3));
  else r = atanSmall(x);
  if (inv) r = HALF - r;
  return sign * r;
}
export function atan2(y, x) {
  if (x > 0) return atan(y / x);
  if (x < 0) return y >= 0 ? atan(y / x) + PI : atan(y / x) - PI;
  if (y > 0) return HALF;
  if (y < 0) return -HALF;
  return 0;
}
export function ipow(b, e) {
  let r = 1;
  for (let i = 0; i < e; i++) r *= b;
  return r;
}
