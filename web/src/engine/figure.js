// Mannequin figure (three.js meshes) driven by solved skeleton.
import * as THREE from 'three';
import { V } from './solver.js';

const up = new THREE.Vector3(0, 1, 0);
const tmpQ = new THREE.Quaternion();

function mat(color, rough = 0.85, metal = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export class Figure {
  constructor({ cloth = 0xf3f1ea, belt = 0xffffff, skin = 0xcf9a73, trim = 0xd9d6cc } = {}) {
    this.group = new THREE.Group();
    this.mCloth = mat(cloth, 0.95);
    this.mClothDark = mat(new THREE.Color(cloth).multiplyScalar(0.8).getHex(), 0.95);
    this.mSkin = mat(skin, 0.7);
    this.mBelt = mat(belt, 0.6);
    this.mHair = mat(0x1a1410, 0.9);
    this.mTrim = mat(trim, 0.9);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
    const sph = new THREE.SphereGeometry(1, 20, 14);
    this.cyl = cyl; this.sph = sph;
    const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = false; this.group.add(o); return o; };
    this.chest = add(sph, this.mCloth); this.pelvisM = add(sph, this.mClothDark);
    this.neckM = add(cyl, this.mSkin); this.head = add(sph, this.mSkin); this.hair = add(sph, this.mHair);
    this.belt = add(new THREE.TorusGeometry(1, 0.045, 8, 28), this.mBelt);
    this.knot = add(new THREE.BoxGeometry(0.07, 0.07, 0.05), this.mBelt);
    this.tail1 = add(new THREE.BoxGeometry(0.035, 0.22, 0.012), this.mBelt);
    this.tail2 = add(new THREE.BoxGeometry(0.035, 0.2, 0.012), this.mBelt);
    this.lap1 = add(new THREE.BoxGeometry(0.03, 0.36, 0.012), this.mTrim);
    this.lap2 = add(new THREE.BoxGeometry(0.03, 0.36, 0.012), this.mTrim);
    this.arm = [0, 1].map(() => ({
      up: add(cyl, this.mCloth), lo: add(cyl, this.mCloth), skin: add(cyl, this.mSkin),
      sh: add(sph, this.mCloth), el: add(sph, this.mCloth), hand: add(sph, this.mSkin),
    }));
    this.leg = [0, 1].map(() => ({
      th: add(cyl, this.mClothDark), sh: add(cyl, this.mClothDark), skinLeg: add(cyl, this.mSkin), kn: add(sph, this.mClothDark),
      hp: add(sph, this.mClothDark), foot: add(new THREE.BoxGeometry(1, 1, 1), this.mSkin),
    }));
    this.eyeL = add(sph, mat(0x111111)); this.eyeR = add(sph, mat(0x111111));
  }
  setColors({ cloth, belt }) {
    if (cloth !== undefined) { this.mCloth.color.set(cloth); this.mClothDark.color.set(new THREE.Color(cloth).multiplyScalar(0.8)); }
    if (belt !== undefined) this.mBelt.color.set(belt);
  }
  seg(mesh, a, b, r) {
    const d = b.clone().sub(a); const len = Math.max(d.length(), 1e-4);
    mesh.position.copy(a).addScaledVector(d, 0.5);
    mesh.quaternion.setFromUnitVectors(up, d.divideScalar(len));
    mesh.scale.set(r, len, r);
  }
  ball(mesh, p, r, sx = 1, sy = 1, sz = 1) { mesh.position.copy(p); mesh.scale.set(r * sx, r * sy, r * sz); }

  update(sk, limbs) {
    const { P, q, qc, qh, chest, neck, head } = sk;
    // chest & pelvis ellipsoids
    const cc = chest.clone().add(V(0, -0.1, 0.0).applyQuaternion(qc));
    this.ball(this.chest, cc, 0.16, 1.28, 1.35, 0.92); this.chest.quaternion.copy(qc);
    const pp = P.clone().add(V(0, 0.05, 0).applyQuaternion(q));
    this.ball(this.pelvisM, pp, 0.15, 1.2, 1.05, 0.95); this.pelvisM.quaternion.copy(q);
    this.seg(this.neckM, neck.clone().add(V(0, -0.05, 0).applyQuaternion(qc)), head.clone().add(V(0, -0.1, 0).applyQuaternion(qh)), 0.052);
    this.ball(this.head, head, 0.112, 0.92, 1.08, 1.0); this.head.quaternion.copy(qh);
    this.ball(this.hair, head.clone().add(V(0, 0.022, -0.018).applyQuaternion(qh)), 0.118, 0.95, 1.02, 1.0); this.hair.quaternion.copy(qh);
    const eye = (m, s) => { this.ball(m, head.clone().add(V(s * 0.04, 0.012, 0.1).applyQuaternion(qh)), 0.014); };
    eye(this.eyeL, 1); eye(this.eyeR, -1);
    // belt
    const bp = P.clone().add(V(0, 0.07, 0).applyQuaternion(q));
    this.belt.position.copy(bp); this.belt.quaternion.copy(q).multiply(tmpQ.setFromAxisAngle(V(1, 0, 0), Math.PI / 2));
    this.belt.scale.set(0.162, 0.142, 1.1);
    this.knot.position.copy(bp.clone().add(V(0.0, 0, 0.145).applyQuaternion(q))); this.knot.quaternion.copy(q);
    this.tail1.position.copy(bp.clone().add(V(0.03, -0.12, 0.15).applyQuaternion(q))); this.tail1.quaternion.copy(q).multiply(tmpQ.setFromEuler(new THREE.Euler(0.1, 0, 0.12)));
    this.tail2.position.copy(bp.clone().add(V(-0.03, -0.11, 0.15).applyQuaternion(q))); this.tail2.quaternion.copy(q).multiply(tmpQ.setFromEuler(new THREE.Euler(0.1, 0, -0.14)));
    // lapels (V on chest, crossing)
    const lp = chest.clone().add(V(0, -0.1, 0.135).applyQuaternion(qc));
    this.lap1.position.copy(lp.clone().add(V(0.035, 0, 0).applyQuaternion(qc))); this.lap1.quaternion.copy(qc).multiply(tmpQ.setFromEuler(new THREE.Euler(0, 0, 0.42)));
    this.lap2.position.copy(lp.clone().add(V(-0.035, 0, 0).applyQuaternion(qc))); this.lap2.quaternion.copy(qc).multiply(tmpQ.setFromEuler(new THREE.Euler(0, 0, -0.42)));
    // arms
    for (let i = 0; i < 2; i++) {
      const A = this.arm[i], L = limbs.h[i];
      const mid = L.elbow.clone().lerp(L.hand, 0.62);
      this.seg(A.up, L.shoulder, L.elbow, 0.062);
      this.seg(A.lo, L.elbow, mid, 0.056);
      this.seg(A.skin, mid, L.hand, 0.037);
      this.ball(A.sh, L.shoulder, 0.07); this.ball(A.el, L.elbow, 0.058); this.ball(A.hand, L.hand, 0.047, 1, 1.15, 0.8);
    }
    // legs
    for (let i = 0; i < 2; i++) {
      const Lg = this.leg[i], L = limbs.f[i];
      const mid = L.knee.clone().lerp(L.ankle, 0.72);
      this.seg(Lg.th, L.hip, L.knee, 0.082);
      this.seg(Lg.sh, L.knee, mid, 0.062);
      this.seg(Lg.skinLeg, mid, L.ankle, 0.042);
      this.ball(Lg.kn, L.knee, 0.066); this.ball(Lg.hp, L.hip, 0.09);
      // foot: box from ankle to toe
      const d = L.toe.clone().sub(L.ankle); const len = d.length();
      Lg.foot.position.copy(L.ankle).addScaledVector(d, 0.45).add(V(0, -0.02, 0));
      const z = d.clone().normalize();
      const x = V(0, 1, 0).cross(z).normalize(); if (x.lengthSq() < 0.5) x.set(1, 0, 0);
      const y = z.clone().cross(x).normalize();
      Lg.foot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      Lg.foot.scale.set(0.095, 0.055, len * 1.15);
    }
  }
}
