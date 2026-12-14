import { startScript, Script, TORI0, UKE0, V, Qf, F, G, A, W, L, PI } from './common.js';

const solo0 = (o = {}) => ({ tori: Object.assign({ p: [0, 0.9, 0], yaw: 0, pitch: 0, roll: 0, bend: 0, nod: 0, twist: 0, fL: F(0.12, 0), fR: F(-0.12, 0), hL: L(0.22, -0.6, 0.02), hR: L(-0.22, -0.6, 0.02) }, o), uke: { p: [0, -5, 0] } });

// Bow (rei): both bow; hands slide down thighs
export function rei() {
  const s = new Script({ t0: { tori: Object.assign(TORI0(), { hR: L(-0.22, -0.6, 0.02), hL: L(0.22, -0.6, 0.02), p: [0, 0.9, -1.1], fL: F(0.12, -1.1), fR: F(-0.12, -1.1), pitch: 0, bend: 0.02 }),
    uke: Object.assign(UKE0(), { hR: L(-0.22, -0.6, 0.02), hL: L(0.22, -0.6, 0.02), p: [0, 0.9, 1.1], fL: F(-0.12, 1.1), fR: F(0.12, 1.1), pitch: 0, bend: 0.02 }) } });
  s.at(0.5, { tori: { pitch: 0, bend: 0 }, uke: { pitch: 0, bend: 0 } });
  s.at(1.3, { tori: { pitch: 0.12, bend: 0.75, nod: 0.3, hL: L(0.2, -0.5, 0.18), hR: L(-0.2, -0.5, 0.18) }, uke: { pitch: 0.12, bend: 0.75, nod: 0.3, hL: L(0.2, -0.5, 0.18), hR: L(-0.2, -0.5, 0.18) } });
  s.at(1.9, { tori: { bend: 0.75 }, uke: { bend: 0.75 } });
  s.at(2.6, { tori: { pitch: 0, bend: 0, nod: 0 }, uke: { pitch: 0, bend: 0, nod: 0 } });
  return s.build(2.6);
}

// Grip (kumi-kata): hands go from free to lapel & sleeve
export function kumikata() {
  const t = TORI0(), u = UKE0();
  const free = (sx) => ({ hL: L(0.26 * sx, -0.45, 0.2), hR: L(-0.26 * sx, -0.45, 0.2) });
  const s = new Script({ t0: { tori: Object.assign(t, free(1), { p: [0, 0.9, -0.7], fL: F(0.15, -0.8), fR: F(-0.15, -0.55) }), uke: Object.assign(u, free(1), { p: [0, 0.9, 0.7], fL: F(-0.15, 0.8), fR: F(0.15, 0.55) }) } });
  s.at(0.5, { tori: { hR: L(-0.25, 0.0, 0.4) }, uke: {} });
  s.at(1.1, { tori: { p: [0, 0.9, -0.45], hR: A('lapelL'), fL: F(0.15, -0.58), fR: F(-0.15, -0.34) }, uke: { p: [0, 0.9, 0.45], fL: F(-0.15, 0.58), fR: F(0.15, 0.34) } });
  s.at(1.7, { tori: { hL: L(0.3, -0.05, 0.4) } });
  s.at(2.3, { tori: { hL: A('sleeveR') }, uke: {} });
  s.at(2.8, { tori: { hL: A('sleeveR'), hR: A('lapelL') } });
  return s.build(2.8);
}

export function ukemiBack() {
  const s = new Script({ solo: true, t0: solo0() });
  s.at(0.5, { tori: { p: [0, 0.78, 0], bend: 0.35, pitch: 0.12, hL: W(0.2, 1.0, 0.45), hR: W(-0.2, 1.0, 0.45), nod: 0.4 } });
  s.at(1.0, { tori: { p: [0, 0.5, -0.25], bend: 0.7, pitch: -0.1, nod: 0.9, fL: F(0.12, 0.0), fR: F(-0.12, 0.0), hL: W(0.25, 0.75, 0.2), hR: W(-0.25, 0.75, 0.2) } });
  s.at(1.5, { tori: { p: [0, 0.4, -0.55], q: Qf(0, -1.0, 0), nod: 1.0, fL: L(0.12, -0.8, 0.3), fR: L(-0.12, -0.8, 0.3), hL: W(0.4, 0.4, -0.2), hR: W(-0.4, 0.4, -0.2) } }, 'in');
  s.at(1.9, { tori: { p: [0, 0.17, -0.85], q: Qf(0, -PI / 2, 0), nod: 0.9, fL: L(0.12, -0.84, 0.0), fR: L(-0.12, -0.84, 0.0), hL: W(0.62, 0.05, -0.8), hR: W(-0.62, 0.05, -0.8), bend: 0.0 } }, 'in');
  s.at(2.6, { tori: { nod: 0.9 } });
  s.landAt = 1.9;
  return s.build(2.6);
}

export function ukemiSide() {
  const s = new Script({ solo: true, t0: solo0() });
  s.at(0.5, { tori: { p: [0, 0.78, 0], bend: 0.3, roll: 0.1, hL: W(0.2, 1.0, 0.4), hR: W(-0.2, 1.0, 0.4) } });
  s.at(1.0, { tori: { p: [-0.1, 0.55, 0], roll: 0.55, bend: 0.4, hR: W(-0.4, 0.6, 0.0), hL: W(0.15, 0.9, 0.3), fL: F(0.2, 0.0), fR: F(-0.25, 0.0) } });
  s.at(1.5, { tori: { p: [-0.35, 0.32, 0], roll: 1.2, bend: 0.2, hR: W(-0.75, 0.15, 0.1), fL: L(0.15, -0.8, 0.1), fR: L(-0.1, -0.8, 0.0) } }, 'in');
  s.at(1.9, { tori: { p: [-0.48, 0.2, 0], q: Qf(0, 0, PI / 2), bend: 0.0, hR: W(-1.1, 0.05, 0.1), hL: W(-0.2, 0.55, 0.3), fL: L(0.12, -0.84, 0.0), fR: L(-0.12, -0.84, 0.0) } }, 'in');
  s.at(2.6, { tori: { } });
  s.landAt = 1.9;
  return s.build(2.6);
}

export function ukemiFront() {
  const s = new Script({ solo: true, t0: solo0() });
  s.at(0.5, { tori: { p: [0, 0.75, 0.0], bend: 0.45, pitch: 0.25, hL: W(0.2, 0.9, 0.45), hR: W(-0.2, 0.9, 0.45), fL: F(0.15, -0.05), fR: F(-0.15, -0.05) } });
  s.at(1.1, { tori: { p: [0, 0.65, 0.3], pitch: 0.7, hL: W(0.22, 0.4, 0.75), hR: W(-0.22, 0.4, 0.75), fL: F(0.15, -0.1), fR: F(-0.15, -0.1) } });
  s.at(1.6, { tori: { p: [0, 0.4, 0.55], q: Qf(0, 1.15, 0), hL: W(0.22, 0.15, 0.9), hR: W(-0.22, 0.15, 0.9), fL: F(0.12, -0.2), fR: F(-0.12, -0.2) } }, 'in');
  s.at(2.0, { tori: { p: [0, 0.2, 0.8], q: Qf(0, PI / 2, 0), hL: W(0.2, 0.08, 1.25), hR: W(-0.2, 0.08, 1.25), fL: L(0.1, -0.84, 0), fR: L(-0.1, -0.84, 0), nod: -0.3 } }, 'in');
  s.at(2.6, { tori: { nod: -0.3 } });
  s.landAt = 2.0;
  return s.build(2.6);
}

export function forwardRoll() {
  const s = new Script({ solo: true, t0: solo0() });
  s.at(0.5, { tori: { p: [0, 0.7, 0.1], bend: 0.55, pitch: 0.55, hL: W(0.15, 0.4, 0.7), hR: W(-0.2, 0.4, 0.7), fL: F(0.15, 0), fR: F(-0.15, 0) } });
  s.at(0.9, { tori: { p: [0, 0.4, 0.45], q: Qf(0, 1.3, 0), hL: W(0.15, 0.1, 0.75), hR: W(-0.2, 0.15, 0.7), nod: 1.0 } });
  const a = [[1.25, 2.3, 0.7, 0.55], [1.6, 3.4, 0.8, 0.6], [1.95, 4.5, 0.55, 0.9]];
  a.forEach(([t, ang, z, y]) => s.at(t, { tori: { p: [0, y, z + 0.2], q: Qf(0, ang, 0), nod: 0.9, hL: L(0.2, -0.3, 0.1), hR: L(-0.2, -0.3, 0.1), fL: L(0.1, -0.5, 0.1), fR: L(-0.1, -0.5, 0.1) } }, 'lin'));
  s.at(2.3, { tori: { p: [0, 0.55, 1.15], q: Qf(0, 5.7, 0), nod: 0.4, bend: 0.5, fL: F(0.15, 1.1), fR: F(-0.15, 1.05), hL: W(0.25, 0.5, 1.4), hR: W(-0.25, 0.5, 1.4) } });
  s.at(2.9, { tori: { p: [0, 0.88, 1.3], q: Qf(0, 2 * PI, 0), bend: 0, nod: 0, hL: L(0.22, -0.6, 0.02), hR: L(-0.22, -0.6, 0.02), fL: F(0.12, 1.3), fR: F(-0.12, 1.3) } });
  return s.build(2.9);
}

export function taiSabaki() {
  const s = new Script({ solo: true, t0: solo0({ hR: L(-0.2, -0.1, 0.35), hL: L(0.2, -0.1, 0.35), pitch: 0.06 }) });
  s.at(0.6, { tori: { p: [0, 0.9, 0.1], fR: F(-0.2, 0.25), fL: F(0.15, -0.3) } });
  s.at(1.3, { tori: { p: [-0.1, 0.88, 0.2], yaw: -PI / 2, fR: F(-0.25, 0.25), fL: F(0.0, 0.0) } });
  s.at(2.0, { tori: { p: [-0.25, 0.88, 0.25], yaw: -PI, fL: F(-0.25, 0.1), fR: F(-0.4, 0.3) } });
  s.at(2.6, { tori: { p: [-0.25, 0.9, 0.25], yaw: -PI, fL: F(-0.25, 0.1), fR: F(-0.4, 0.3) } });
  return s.build(2.6);
}

// Movement/footwork: walk in a line (ayumi-ashi / tsugi-ashi) with a partner holding
export function footwork(o = {}) {
  const d = Object.assign({ steps: 3, dist: 0.7, tsugi: false }, o);
  const s = new Script();
  let z = 0, side = 0;
  for (let i = 0; i < d.steps; i++) {
    const t = 0.5 + i * 0.7;
    const f0 = i % 2 === 0 ? 'fR' : 'fL';
    const x = i % 2 === 0 ? -0.15 : 0.15;
    z += d.dist / d.steps;
    s.at(t, { tori: { p: [0, 0.9, -0.45 + z * 0.8], [f0]: F(x, -0.45 + z + 0.1) }, uke: { p: [0, 0.9, 0.45 + z * 0.8 + 0.1 * (i % 2)], fR: F(0.15, 0.45 + z + 0.1), fL: F(-0.15, 0.45 + z - 0.1) } });
    s.at(t + 0.35, { tori: { p: [0, 0.9, -0.45 + z * 0.8], [f0 === 'fR' ? 'fL' : 'fR']: F(-x, -0.45 + z * 0.9 - 0.05) } });
  }
  return s.build(0.5 + d.steps * 0.7 + 0.4);
}
