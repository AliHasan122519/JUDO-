import { startScript, arcKeys, V, Qf, F, G, A, W, L, qAxis, AX, AY, AZ, PI, D2R, QLIE_UP } from './common.js';

const hang = (s = 0.1) => ({ fR: L(-s, -0.8, -0.05), fL: L(s, -0.8, -0.05) });

// ---------- Forward-rotation throws (hips, shoulders, hands) -----------------------------
export function forwardThrow(o = {}) {
  const d = Object.assign({
    kuzP: [0, 0.89, -0.3], uP: [0, 0.93, 0.3], uPitch: 0.3,
    hip: [0, 0.8, 0.0], tPitch: 0.28, tBend: 0.3, tYaw: PI,
    uLoad: [0, 0.97, 0.27], uLoadPitch: 0.3,
    pivot: [0, 0.84, -0.02], arcEnd: -150, land: [0, -1.05],
    gripR: A('beltBack'), gripL: A('sleeveR'), lift: 0.1, kPitch: 0.62, kBend: 0.5,
    sweep: null,   // {side:'R'|'L', to:[x,y,z], t0, t1}  tori leg action
    block: null,   // {side, pos:[x,y,z]} tori leg block (tai-otoshi)
    feetEnd: { L: F(-0.1, -0.02), R: F(0.14, -0.02) },
  }, o);
  const s = startScript();
  s.at(0.5, { tori: { p: d.kuzP, fR: F(-0.1, -0.2), pitch: 0.12 }, uke: { p: d.uP, pitch: d.uPitch, bend: 0.2, fR: F(0.15, 0.22), fL: F(-0.15, 0.62) } });
  s.at(0.8, { tori: { p: [d.hip[0], d.hip[1] + 0.04, d.hip[2] - 0.12], yaw: PI / 2 + 0.2, pitch: 0.2, fL: G(0.14, 0.0), fR: G(-0.14, 0.0), hR: d.gripR },
    uke: { p: V(d.uLoad[0], d.uLoad[1] - 0.02, d.uLoad[2] + 0.06), pitch: d.uLoadPitch - 0.05 } });
  s.at(1.1, { tori: { p: d.hip, yaw: d.tYaw, pitch: d.tPitch, bend: d.tBend, fL: G(0.12, 0.0), fR: G(-0.12, 0.0), hR: d.gripR, hL: d.gripL },
    uke: { p: d.uLoad, pitch: d.uLoadPitch, bend: 0.3, fR: F(0.14, 0.18), fL: F(-0.14, 0.5) } });
  const piv = V(...d.pivot), p0 = V(...d.uLoad), q0 = Qf(PI, d.uLoadPitch, 0);
  if (d.block) s.at(1.1, { tori: { [d.block.side === 'R' ? 'fR' : 'fL']: W(...d.block.pos) } });
  s.at(1.35, { tori: { p: [d.hip[0], d.hip[1] + d.lift, d.hip[2]], pitch: d.kPitch, bend: d.kBend },
    uke: { p: p0.clone().add(V(0, 0.07, 0)), q: q0, ...hang() } });
  if (d.sweep) {
    const key = d.sweep.side === 'R' ? 'fR' : 'fL';
    s.at(1.1, { tori: { [key]: W(d.sweep.side === 'R' ? -0.12 : 0.12, 0.2, 0.1) } });
    s.at(1.6, { tori: { [key]: W(...d.sweep.to) } });
    s.at(2.0, { tori: { [key]: W(d.sweep.to[0], d.sweep.to[1] * 0.4, d.sweep.to[2] * 0.7) } });
  }
  arcKeys(s, { t0: 1.35, t1: 1.95, steps: 5, pivot: piv, axis: AX, a0: -8 * D2R, a1: d.arcEnd * D2R, p0, q0 });
  s.at(1.95, { uke: { hL: L(-0.2, -0.3, 0.15), hR: L(0.2, -0.3, 0.15) } });
  const qLand = qAxis(AX, -270 * D2R).multiply(q0);
  const qMid = qAxis(AX, (d.arcEnd - 60) * D2R).multiply(q0);
  s.at(2.18, { uke: { p: V(d.land[0], 0.85, d.land[1] * 0.72 + 0.1), q: qMid, hL: W(-0.5, 0.3, d.land[1] + 0.1), hR: W(0.5, 0.3, d.land[1] + 0.1) } }, 'in');
  s.at(2.42, { uke: { p: V(d.land[0], 0.17, d.land[1]), q: qLand, hL: W(-0.58, 0.05, d.land[1] + 0.05), hR: W(0.58, 0.05, d.land[1] + 0.05), fL: L(0.12, -0.84, 0), fR: L(-0.12, -0.84, 0) } }, 'in');
  s.at(2.9, { tori: { p: [0, 0.92, d.hip[2] + 0.02], pitch: 0.05, bend: 0.2, hR: W(-0.35, 1.0, -0.15), hL: A('sleeveR'), fL: G(0.14, 0.0), fR: G(-0.14, 0.0) },
    uke: { p: V(d.land[0], 0.15, d.land[1]), q: qLand } });
  s.landAt = 2.42;
  return s.build(2.9);
}

// ---------- Throws where uke falls backwards (reaping/hooking: osoto-gari family) ---------
export function backThrow(o = {}) {
  const d = Object.assign({
    side: 1,                      // +1: tori steps to +x (his left)
    stepFoot: 'L',                // support foot placed beside uke
    atk: 'R',                     // attacking leg
    reap: [[0.95, [-0.05, 0.55, -0.15]], [1.25, [0.12, 0.55, 0.42]], [1.6, [0.2, 0.95, 0.9]]],
    hip: [0.1, 0.9, -0.02], tPitch: 0.3,
    uTilt: -0.35, land: [0, 1.0], ukeYaw: PI, twist: 0, uRoll: 0,
    hips: false, lowEntry: 0,
  }, o);
  const sx = d.side;
  const atkKey = d.atk === 'R' ? 'fR' : 'fL', supKey = d.atk === 'R' ? 'fL' : 'fR';
  const s = startScript();
  s.at(0.45, { tori: { p: [0, 0.9, -0.3], pitch: 0.12 }, uke: { p: [0, 0.9, 0.55], pitch: -0.2, bend: 0.05, fR: F(0.15, 0.36), fL: F(-0.15, 0.62) } });
  s.at(0.95, { tori: { p: [d.hip[0], d.hip[1] - d.lowEntry, d.hip[2] - 0.1], pitch: d.tPitch, [supKey]: F(sx * 0.22, 0.2) }, uke: { p: [0, 0.88, 0.58], pitch: -0.3, fR: F(0.15, 0.38) } });
  d.reap.forEach(([t, pos]) => s.at(t, { tori: { [atkKey]: W(...pos) } }));
  s.at(1.25, { tori: { p: d.hip, pitch: d.tPitch + 0.1 }, uke: { p: [0, 0.82, 0.62], pitch: d.uTilt, roll: d.uRoll * 0.4, fR: L(0.1, -0.7, 0.2), hL: L(-0.2, -0.3, 0.2), hR: L(0.2, -0.3, 0.2) } });
  s.at(1.6, { tori: { p: [d.hip[0] + 0.05, d.hip[1] - 0.02, d.hip[2] + 0.15], pitch: d.tPitch + 0.15 }, uke: { p: [0, 0.55, d.land[1] * 0.75], q: Qf(d.ukeYaw, -0.95, d.uRoll * 0.7), ...hang(0.1), fR: L(0.1, -0.4, 0.5) } });
  s.at(2.0, { uke: { p: V(d.land[0], 0.17, d.land[1]), q: Qf(d.ukeYaw, -PI / 2, d.uRoll), hL: W(0.58 + d.land[0], 0.05, d.land[1] - 0.15), hR: W(-0.58 + d.land[0], 0.05, d.land[1] - 0.15), fL: L(0.12, -0.84, 0), fR: L(-0.12, -0.84, 0) } }, 'in');
  s.at(2.5, { tori: { p: [d.hip[0], 0.92, d.hip[2] + 0.2], pitch: 0.1, hR: W(-0.3, 1.0, 0.15), hL: A('sleeveR'), [atkKey]: F(d.atk === 'R' ? -0.15 : 0.15, d.hip[2] + 0.1), [supKey]: F(sx * 0.2, d.hip[2] + 0.35) },
    uke: { p: V(d.land[0], 0.15, d.land[1]), q: Qf(d.ukeYaw, -PI / 2, d.uRoll) } });
  s.landAt = 2.0;
  return s.build(2.5);
}

// ---------- Sweeps/foot techniques: uke topples sideways (de-ashi-barai, hiza-guruma ...) ------
export function sweepThrow(o = {}) {
  const d = Object.assign({
    dir: -1,                         // uke falls toward world x*dir
    foot: 'L',                       // tori's sweeping foot
    sweep: [[0.75, [0.3, 0.12, 0.2]], [1.1, [0.2, 0.2, 0.52]], [1.4, [-0.15, 0.25, 0.55]]],
    hip: [0, 0.88, -0.25], tPitch: 0.2, uRoll: 1.5, land: [-0.55, 0.45],
    tStep: null, moving: true, high: 0,
  }, o);
  const fk = d.foot === 'L' ? 'fL' : 'fR';
  const s = startScript();
  s.at(0.45, { tori: { p: [0, 0.9, -0.5], pitch: 0.06 }, uke: { p: [0, 0.9, 0.38], pitch: 0.12, fR: F(0.15, 0.22), fL: F(-0.15, 0.62) } });
  s.at(0.8, { tori: { p: d.hip, pitch: d.tPitch }, uke: { p: [0, 0.9, 0.3], pitch: 0.15, fR: F(0.15, 0.1) } });
  d.sweep.forEach(([t, pos]) => s.at(t, { tori: { [fk]: W(...pos) } }));
  s.at(1.1, { tori: { p: [d.hip[0], d.hip[1], d.hip[2] + 0.12], pitch: d.tPitch + 0.1 }, uke: { p: [d.dir * 0.05, 0.9 + d.high, 0.3], pitch: 0.1, roll: d.dir * 0.15, fR: F(0.15 + d.dir * 0.2, 0.08) } });
  s.at(1.4, { uke: { p: [d.dir * 0.2, 0.85 + d.high * 1.4, 0.32], pitch: 0.0, roll: -d.dir * 0.9, fR: L(0.1, -0.8, 0.05), fL: L(-0.1, -0.8, 0.0), hL: L(-0.25, -0.3, 0.2), hR: L(0.25, -0.3, 0.2) } });
  s.at(1.75, { uke: { p: [d.land[0] * 0.6, 0.5, d.land[1] - 0.05], q: Qf(PI, -0.5, -d.dir * 1.2), } }, 'in');
  s.at(2.05, { uke: { p: V(d.land[0], 0.17, d.land[1]), q: Qf(PI, -PI / 2, 0).premultiply(qAxis(AZ, d.dir * 0.28)), hL: W(d.land[0] + 0.55, 0.05, d.land[1]), hR: W(d.land[0] - 0.55, 0.05, d.land[1]), fL: L(0.12, -0.84, 0), fR: L(-0.12, -0.84, 0) } }, 'in');
  s.at(2.5, { tori: { p: [d.hip[0], 0.92, d.hip[2] + 0.2], pitch: 0.1, hR: W(-0.3, 1.0, 0.1), hL: A('sleeveR'), [fk]: F(d.foot === 'L' ? 0.15 : -0.15, d.hip[2] + 0.1) },
    uke: { p: V(d.land[0], 0.15, d.land[1]) } });
  s.landAt = 2.05;
  return s.build(2.5);
}

// ---------- Sacrifice throws (tori falls) ------------------------------------------------
export function sutemiBack(o = {}) {
  const d = Object.assign({ footTarget: 'belly', ukeEnd: [0, -1.35], pivot: [0, 0.35, -0.15], arc: -270 }, o);
  const s = startScript();
  s.at(0.5, { tori: { p: [0, 0.82, -0.35], bend: 0.25, hR: A('lapelL'), hL: A('lapelR') }, uke: { p: [0, 0.92, 0.38], pitch: 0.25, fR: F(0.15, 0.25), fL: F(-0.15, 0.55) } });
  s.at(0.95, { tori: { p: [0, 0.6, -0.5], pitch: -0.5, bend: 0.1, fR: A('belly'), fL: G(0.15, 0.0) }, uke: { p: [0, 0.97, 0.22], pitch: 0.45, bend: 0.3, fR: F(0.15, 0.14), fL: F(-0.15, 0.4) } });
  s.at(1.3, { tori: { p: [0, 0.28, -0.7], q: Qf(0, -1.25, 0), fR: A('belly'), fL: L(0.12, -0.5, 0.2) }, uke: { p: [0, 1.0, 0.18], pitch: 0.5, ...hang() } });
  const p0 = V(0, 1.0, 0.18), q0 = Qf(PI, 0.5, 0);
  arcKeys(s, { t0: 1.3, t1: 1.95, steps: 5, pivot: V(...d.pivot), axis: AX, a0: -5 * D2R, a1: -170 * D2R, p0, q0, extra: () => ({ hL: L(-0.2, -0.3, 0.15), hR: L(0.2, -0.3, 0.15) }) });
  s.at(1.65, { tori: { p: [0, 0.2, -0.78], q: Qf(0, -PI / 2, 0), fR: L(0.1, -0.5, 0.35), fL: L(-0.1, -0.84, 0) } });
  const qLand = qAxis(AX, -270 * D2R).multiply(q0);
  s.at(2.2, { uke: { p: V(d.ukeEnd[0], 0.17, d.ukeEnd[1]), q: qLand, hL: W(-0.58, 0.05, d.ukeEnd[1] + 0.05), hR: W(0.58, 0.05, d.ukeEnd[1] + 0.05), fL: L(0.12, -0.84, 0), fR: L(-0.12, -0.84, 0) } }, 'in');
  s.at(2.7, { tori: { p: [0, 0.18, -0.78] }, uke: { p: V(d.ukeEnd[0], 0.15, d.ukeEnd[1]), q: qLand } });
  s.landAt = 2.2;
  return s.build(2.7);
}

// ---------- Side sacrifice (yoko-sutemi): tori drops to the side, uke rolls over -----------
export function sutemiSide(o = {}) {
  const d = Object.assign({ dir: 1, ukeEnd: [0.55, 0.55], toriEnd: [0.15, 0.3] }, o);
  const s = startScript();
  s.at(0.5, { tori: { p: [0, 0.86, -0.32], bend: 0.2 }, uke: { p: [0, 0.9, 0.35], pitch: 0.18, fR: F(0.15, 0.22), fL: F(-0.15, 0.55) } });
  s.at(1.0, { tori: { p: [d.dir * 0.05, 0.6, -0.12], pitch: 0.1, roll: d.dir * -0.5, fR: F(-0.2, 0.12), fL: F(0.25, -0.35) }, uke: { p: [0, 0.95, 0.25], pitch: 0.3, fR: F(0.15, 0.2), fL: F(-0.15, 0.5) } });
  s.at(1.45, { tori: { p: [d.dir * 0.3, 0.3, 0.02], q: Qf(0, -1.0, d.dir * -0.5), fR: L(0.1, -0.6, 0.2), fL: L(-0.1, -0.8, 0) }, uke: { p: [d.dir * 0.1, 1.02, 0.2], pitch: 0.55, roll: d.dir * -0.3, ...hang() } });
  s.at(1.9, { uke: { p: [d.dir * 0.4, 0.5, d.ukeEnd[1] * 0.7], q: Qf(PI, -0.7, d.dir * 0.8), hL: L(-0.2, -0.3, 0.2), hR: L(0.2, -0.3, 0.2) } }, 'in');
  s.at(2.3, { uke: { p: V(d.ukeEnd[0], 0.17, d.ukeEnd[1]), q: Qf(PI, -PI / 2, 0), hL: W(d.ukeEnd[0] + 0.5, 0.05, d.ukeEnd[1] - 0.1), hR: W(d.ukeEnd[0] - 0.5, 0.05, d.ukeEnd[1] - 0.1), fL: L(0.12, -0.84, 0), fR: L(-0.12, -0.84, 0) } }, 'in');
  s.at(2.75, { tori: { p: [d.dir * 0.3, 0.2, 0.0] } });
  s.landAt = 2.3;
  return s.build(2.75);
}
