// Skeleton solver: poses -> joint positions (FK for torso, 2-bone IK for limbs).
// Axes: world +Y up. Body frame: X = body's LEFT, Y = up, Z = forward.
import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const Qf = (yaw = 0, pitch = 0, roll = 0) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
const AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
export const qAxis = (axis, ang) => new THREE.Quaternion().setFromAxisAngle(axis, ang);
export { AX, AY, AZ };

export const DIM = {
  spine: 0.50, shoulderHalf: 0.19, hipHalf: 0.10,
  headUp: 0.27, upperArm: 0.29, foreArm: 0.31, thigh: 0.43, shin: 0.42,
};
export const GROUND_FOOT = 0.075;

// ---- spec constructors -------------------------------------------------------
// hands: W world | L local-to-shoulder (chest frame) | A anchor on partner
// feet : W world ankle pos | L local-to-hip (body frame) | G grounded, relative to pelvis in yaw frame | A anchor
export const W = (x, y, z) => ({ t: 'w', v: V(x, y, z) });
export const L = (x, y, z) => ({ t: 'l', v: V(x, y, z) });
export const G = (x, z) => ({ t: 'g', v: V(x, 0, z) });
export const F = (x, z) => ({ t: 'w', v: V(x, GROUND_FOOT, z) });
export const A = (n, ox = 0, oy = 0, oz = 0) => ({ t: 'a', n, v: V(ox, oy, oz) });
export const S = (n, ox = 0, oy = 0, oz = 0) => ({ t: 's', n, v: V(ox, oy, oz) }); // anchor on OWN body

export function newPose() {
  return {
    p: V(0, 0.9, 0), q: new THREE.Quaternion(), bend: 0.1, nod: 0, twist: 0,
    h: [L(0.12, -0.5, 0.2), L(-0.12, -0.5, 0.2)],
    f: [G(0.12, 0), G(-0.12, 0)],
  };
}
export function clonePose(a) {
  return { p: a.p.clone(), q: a.q.clone(), bend: a.bend, nod: a.nod, twist: a.twist,
    h: [a.h[0], a.h[1]], f: [a.f[0], a.f[1]] };
}

// ---- torso FK ----------------------------------------------------------------
export function torso(pose) {
  const q = pose.q;
  const qc = q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.bend, pose.twist, 0, 'YXZ')));
  const P = pose.p;
  const chest = P.clone().add(V(0, DIM.spine, 0).applyQuaternion(qc));
  const sh = [
    chest.clone().add(V(DIM.shoulderHalf, -0.04, 0).applyQuaternion(qc)),
    chest.clone().add(V(-DIM.shoulderHalf, -0.04, 0).applyQuaternion(qc)),
  ];
  const hip = [
    P.clone().add(V(DIM.hipHalf, -0.04, 0).applyQuaternion(q)),
    P.clone().add(V(-DIM.hipHalf, -0.04, 0).applyQuaternion(q)),
  ];
  const qh = qc.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.nod, 0, 0)));
  const neck = chest.clone().add(V(0, 0.10, 0.01).applyQuaternion(qc));
  const head = chest.clone().add(V(0, DIM.headUp, 0.02).applyQuaternion(qh));
  return { P: P.clone(), q, qc, qh, chest, sh, hip, neck, head, up: V(0, 1, 0).applyQuaternion(q), fwd: V(0, 0, 1).applyQuaternion(q) };
}

function torsoAnchors(s) {
  const { P, q, qc, chest } = s;
  const a = {};
  const c = (v) => chest.clone().add(v.applyQuaternion(qc));
  const p = (v) => P.clone().add(v.applyQuaternion(q));
  a.lapelL = c(V(0.09, -0.07, 0.12)); a.lapelR = c(V(-0.09, -0.07, 0.12));
  a.lapelLow = c(V(0, -0.2, 0.13));
  a.collarBack = c(V(0, 0.03, -0.12));
  a.collarL = c(V(0.10, 0.04, 0.0)); a.collarR = c(V(-0.10, 0.04, 0.0));
  a.shoulderL = s.sh[0].clone(); a.shoulderR = s.sh[1].clone();
  a.armpitL = s.sh[0].clone().add(V(-0.03, -0.1, 0).applyQuaternion(qc));
  a.armpitR = s.sh[1].clone().add(V(0.03, -0.1, 0).applyQuaternion(qc));
  a.chest = c(V(0, -0.08, 0.14)); a.upperBack = c(V(0, -0.08, -0.14));
  a.neck = s.neck.clone(); a.head = s.head.clone();
  a.belt = p(V(0, 0.04, 0.14)); a.beltBack = p(V(0, 0.04, -0.14));
  a.beltL = p(V(0.17, 0.04, 0.0)); a.beltR = p(V(-0.17, 0.04, 0.0));
  a.pelvis = P.clone(); a.hipL = p(V(0.16, 0, 0)); a.hipR = p(V(-0.16, 0, 0));
  a.hipBack = p(V(0, -0.02, -0.12)); a.belly = p(V(0, 0.12, 0.12));
  a.waist = p(V(0, 0.12, 0));
  a.backL = c(V(0.1, -0.12, -0.13)); a.backR = c(V(-0.1, -0.12, -0.13));
  // approximate limb anchors (refined after IK)
  a.sleeveL = s.sh[0].clone().add(V(0.12, -0.27, 0.06).applyQuaternion(qc));
  a.sleeveR = s.sh[1].clone().add(V(-0.12, -0.27, 0.06).applyQuaternion(qc));
  a.wristL = a.sleeveL.clone(); a.wristR = a.sleeveR.clone();
  a.upperArmL = s.sh[0].clone().add(V(0.08, -0.14, 0.03).applyQuaternion(qc));
  a.upperArmR = s.sh[1].clone().add(V(-0.08, -0.14, 0.03).applyQuaternion(qc));
  a.thighL = s.hip[0].clone().add(V(0.0, -0.22, 0.05).applyQuaternion(q)); a.thighR = s.hip[1].clone().add(V(0.0, -0.22, 0.05).applyQuaternion(q));
  a.kneeL = s.hip[0].clone().add(V(0, -0.42, 0.06).applyQuaternion(q)); a.kneeR = s.hip[1].clone().add(V(0, -0.42, 0.06).applyQuaternion(q));
  a.ankleL = s.hip[0].clone().add(V(0, -0.8, 0).applyQuaternion(q)); a.ankleR = s.hip[1].clone().add(V(0, -0.8, 0).applyQuaternion(q));
  a.calfL = a.ankleL.clone(); a.calfR = a.ankleR.clone();
  a.ground = V(P.x, 0.0, P.z);
  return a;
}

// ---- 2-bone IK ---------------------------------------------------------------
export function ik2(root, target, l1, l2, pole) {
  const d = target.clone().sub(root);
  let D = d.length();
  const dir = D > 1e-5 ? d.clone().divideScalar(D) : V(0, -1, 0);
  const maxR = l1 + l2 - 1e-3, minR = Math.abs(l1 - l2) + 1e-3;
  const Dc = Math.min(Math.max(D, minR), maxR);
  const x = (l1 * l1 - l2 * l2 + Dc * Dc) / (2 * Dc);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (perp.lengthSq() < 1e-6) perp = V(0, 0, 1).sub(dir.clone().multiplyScalar(dir.z));
  perp.normalize();
  const mid = root.clone().add(dir.clone().multiplyScalar(x)).add(perp.multiplyScalar(h));
  const end = root.clone().add(dir.clone().multiplyScalar(Dc));
  return { mid, end };
}

function yawOf(q) {
  const f = V(0, 0, 1).applyQuaternion(q);
  // if body is lying (forward vertical), use up vector heading
  let hx = f.x, hz = f.z;
  if (Math.hypot(hx, hz) < 0.35) { const u = V(0, 1, 0).applyQuaternion(q); hx = -u.x; hz = -u.z; }
  return Math.atan2(hx, hz);
}

function resolveSpec(spec, kind, side, own, partner, pAnch, oAnch) {
  switch (spec.t) {
    case 'w': return spec.v.clone();
    case 'l':
      if (kind === 'h') return own.sh[side].clone().add(spec.v.clone().applyQuaternion(own.qc));
      return own.hip[side].clone().add(spec.v.clone().applyQuaternion(own.q));
    case 'g': {
      const yaw = yawOf(own.q);
      const v = spec.v.clone().applyAxisAngle(AY, yaw);
      return V(own.P.x + v.x, GROUND_FOOT, own.P.z + v.z);
    }
    case 'a': {
      const base = pAnch && pAnch[spec.n];
      if (!base) return own.P.clone();
      return base.clone().add(spec.v.clone().applyQuaternion(partner ? partner.q : new THREE.Quaternion()));
    }
    case 's': {
      const base = oAnch[spec.n];
      return base.clone().add(spec.v.clone().applyQuaternion(own.q));
    }
  }
  return own.P.clone();
}

// Solve one figure's limbs. `tg` = {h:[p,p], f:[p,p]} world targets.
function solveLimbs(sk, tg) {
  const out = { h: [], f: [] };
  for (let i = 0; i < 2; i++) {
    const sd = i === 0 ? 1 : -1;
    const polePole = V(sd * 0.55, -0.75, -0.35).applyQuaternion(sk.qc);
    const r = ik2(sk.sh[i], tg.h[i], DIM.upperArm, DIM.foreArm, polePole);
    out.h.push({ shoulder: sk.sh[i], elbow: r.mid, hand: r.end });
    const kp = V(sd * 0.18, -0.05, 1).applyQuaternion(sk.q);
    const t = tg.f[i].clone();
    const lr = ik2(sk.hip[i], t, DIM.thigh, DIM.shin, kp);
    // toe direction
    const s = lr.end.clone().sub(lr.mid).normalize();
    let f = V(0, 0, 1).applyQuaternion(sk.q);
    let toeDir;
    if (lr.end.y < 0.13) { toeDir = V(f.x, 0, f.z); if (toeDir.lengthSq() < 0.05) { const u = V(0, 1, 0).applyQuaternion(sk.q); toeDir = V(-u.x, 0, -u.z); } toeDir.normalize(); }
    else { toeDir = f.sub(s.clone().multiplyScalar(f.dot(s))); if (toeDir.lengthSq() < 1e-4) toeDir = V(0, 0, 1); toeDir.normalize(); }
    const toe = lr.end.clone().add(toeDir.multiplyScalar(0.2));
    out.f.push({ hip: sk.hip[i], knee: lr.mid, ankle: lr.end, toe });
  }
  return out;
}

function limbAnchors(a, sk, limbs) {
  a.sleeveL = limbs.h[0].elbow.clone(); a.sleeveR = limbs.h[1].elbow.clone();
  a.wristL = limbs.h[0].hand.clone(); a.wristR = limbs.h[1].hand.clone();
  a.upperArmL = sk.sh[0].clone().lerp(limbs.h[0].elbow, 0.5); a.upperArmR = sk.sh[1].clone().lerp(limbs.h[1].elbow, 0.5);
  a.thighL = limbs.f[0].hip.clone().lerp(limbs.f[0].knee, 0.55); a.thighR = limbs.f[1].hip.clone().lerp(limbs.f[1].knee, 0.55);
  a.kneeL = limbs.f[0].knee.clone(); a.kneeR = limbs.f[1].knee.clone();
  a.calfL = limbs.f[0].knee.clone().lerp(limbs.f[0].ankle, 0.5); a.calfR = limbs.f[1].knee.clone().lerp(limbs.f[1].ankle, 0.5);
  a.ankleL = limbs.f[0].ankle.clone(); a.ankleR = limbs.f[1].ankle.clone();
  a.footL = limbs.f[0].toe.clone(); a.footR = limbs.f[1].toe.clone();
}

// Solve a frame for 1 or 2 figures. interp = {tori, uke?} each {pose-like with hA,hB,fA,fB,e}
export function solveFrame(ip, hasUke = true) {
  const figs = hasUke ? ['tori', 'uke'] : ['tori'];
  const sk = {}, an = {};
  for (const k of figs) { sk[k] = torso(ip[k]); an[k] = torsoAnchors(sk[k]); }
  const other = (k) => (k === 'tori' ? 'uke' : 'tori');
  let limbs = {};
  for (let iter = 0; iter < 3; iter++) {
    for (const k of figs) {
      const pi = ip[k];
      const tg = { h: [], f: [] };
      for (let i = 0; i < 2; i++) {
        const o = hasUke ? other(k) : null;
        const ra = resolveSpec(pi.hA[i], 'h', i, sk[k], o && sk[o], o && an[o], an[k]);
        const rb = resolveSpec(pi.hB[i], 'h', i, sk[k], o && sk[o], o && an[o], an[k]);
        const h = ra.lerp(rb, pi.e); h.y = Math.max(h.y, 0.045); tg.h.push(h);
        const fa = resolveSpec(pi.fA[i], 'f', i, sk[k], o && sk[o], o && an[o], an[k]);
        const fb = resolveSpec(pi.fB[i], 'f', i, sk[k], o && sk[o], o && an[o], an[k]);
        const ff = fa.lerp(fb, pi.e); ff.y = Math.max(ff.y, GROUND_FOOT); tg.f.push(ff);
      }
      limbs[k] = solveLimbs(sk[k], tg);
    }
    for (const k of figs) limbAnchors(an[k], sk[k], limbs[k]);
  }
  return { sk, an, limbs };
}

// ---- keyframes ---------------------------------------------------------------
const smooth = (x) => x * x * (3 - 2 * x);
const EASE = {
  smooth, lin: (x) => x, in: (x) => x * x, out: (x) => 1 - (1 - x) * (1 - x),
  inout: (x) => (x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x)),
  hold: (x) => (x >= 1 ? 1 : 0),
};

export class Choreo {
  constructor(opts = {}) {
    this.keys = [];
    this.solo = !!opts.solo;
    this.cur = { tori: newPose(), uke: newPose() };
    this.euler = { tori: [0, 0, 0], uke: [0, 0, 0] };
  }
  // o.tori / o.uke partial: {p:[x,y,z], yaw, pitch, roll, q, bend, nod, twist, hL,hR,fL,fR}
  key(t, o = {}, ease = 'smooth') {
    for (const who of ['tori', 'uke']) {
      const s = o[who]; if (!s) continue;
      const c = this.cur[who];
      if (s.p) c.p = Array.isArray(s.p) ? V(...s.p) : s.p.clone();
      if (s.q) c.q = s.q.clone();
      else if (s.yaw !== undefined || s.pitch !== undefined || s.roll !== undefined) {
        const e = this.euler[who];
        if (s.yaw !== undefined) e[0] = s.yaw; if (s.pitch !== undefined) e[1] = s.pitch; if (s.roll !== undefined) e[2] = s.roll;
        c.q = Qf(e[0], e[1], e[2]);
      }
      if (s.bend !== undefined) c.bend = s.bend;
      if (s.nod !== undefined) c.nod = s.nod;
      if (s.twist !== undefined) c.twist = s.twist;
      if (s.hL) c.h[0] = s.hL; if (s.hR) c.h[1] = s.hR;
      if (s.fL) c.f[0] = s.fL; if (s.fR) c.f[1] = s.fR;
    }
    this.keys.push({ t, ease, tori: clonePose(this.cur.tori), uke: clonePose(this.cur.uke) });
    this.dur = Math.max(this.dur || 0, t);
    return this;
  }
  sample(t) {
    const ks = this.keys;
    t = Math.min(Math.max(t, ks[0].t), ks[ks.length - 1].t);
    let i = 0;
    while (i < ks.length - 2 && t > ks[i + 1].t) i++;
    const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
    const span = Math.max(1e-6, b.t - a.t);
    const u = Math.min(1, Math.max(0, (t - a.t) / span));
    const e = (EASE[b.ease] || smooth)(u);
    const out = {};
    for (const who of ['tori', 'uke']) {
      const pa = a[who], pb = b[who];
      out[who] = {
        p: pa.p.clone().lerp(pb.p, e), q: pa.q.clone().slerp(pb.q, e),
        bend: pa.bend + (pb.bend - pa.bend) * e, nod: pa.nod + (pb.nod - pa.nod) * e, twist: pa.twist + (pb.twist - pa.twist) * e,
        hA: pa.h, hB: pb.h, fA: pa.f, fB: pb.f, e,
      };
    }
    return out;
  }
}
