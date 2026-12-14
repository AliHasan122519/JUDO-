import * as THREE from 'three';
import { Choreo, V, Qf, F, G, A, W, L, qAxis, AX, AY, AZ } from '../engine/solver.js';
export { Choreo, V, Qf, F, G, A, W, L, qAxis, AX, AY, AZ };
export const PI = Math.PI, D2R = Math.PI / 180;

// Standard kumi-kata stance (tori at -z facing +z, uke at +z facing -z)
export const TORI0 = () => ({ p: [0, 0.9, -0.45], yaw: 0, pitch: 0.08, roll: 0, bend: 0.12, nod: 0, twist: 0,
  fL: F(0.15, -0.58), fR: F(-0.15, -0.34), hR: A('lapelL'), hL: A('sleeveR') });
export const UKE0 = () => ({ p: [0, 0.9, 0.45], yaw: PI, pitch: 0.08, roll: 0, bend: 0.12, nod: 0, twist: 0,
  fL: F(-0.15, 0.58), fR: F(0.15, 0.34), hR: A('lapelL'), hL: A('sleeveR') });

// Events may be added in any order; build() sorts them and produces the Choreo.
export class Script {
  constructor(opts = {}) { this.ev = []; this.solo = !!opts.solo; this.t0 = opts.t0 || { tori: TORI0(), uke: UKE0() }; this.landAt = null; }
  at(t, o = {}, ease = 'smooth') { this.ev.push({ t, o, ease, i: this.ev.length }); return this; }
  build(dur) {
    const c = new Choreo({ solo: this.solo });
    c.key(0, this.t0);
    const evs = this.ev.slice().sort((a, b) => a.t - b.t || a.i - b.i);
    for (const e of evs) c.key(e.t, e.o, e.ease);
    c.dur = dur || evs[evs.length - 1].t;
    c.landAt = this.landAt;
    return c;
  }
}
export const startScript = (opts) => new Script(opts);

// Uke follows an arc about a fixed world pivot.
export function arcKeys(s, { t0, t1, steps, pivot, axis, a0, a1, p0, q0, ease = 'lin', extra = null, minY = 0.15 }) {
  const r0 = p0.clone().sub(pivot);
  for (let i = 1; i <= steps; i++) {
    const f = i / steps, t = t0 + (t1 - t0) * f, a = a0 + (a1 - a0) * f;
    const pos = pivot.clone().add(r0.clone().applyAxisAngle(axis, a));
    pos.y = Math.max(pos.y, minY);
    const o = { p: pos, q: qAxis(axis, a).multiply(q0) };
    if (extra) Object.assign(o, extra(f));
    s.at(t, { uke: o }, ease);
  }
}
// lying orientations
export const QLIE_UP = (yaw = 0) => Qf(yaw, -PI / 2, 0);   // face up, head toward local -Z rotated by yaw
export const QLIE_DOWN = (yaw = 0) => Qf(yaw, PI / 2, 0);  // face down, head toward local +Z rotated by yaw
