// three.js stage: tatami floor, lights, two figures, markers (red hands / yellow feet), cinematic camera.
import * as THREE from 'three';
import { Figure } from './figure.js';
import { solveFrame, V } from './solver.js';

export const BELT_COLORS = { white: 0xf5f5f5, yellow: 0xf2c200, orange: 0xf08a00, green: 0x2e9b4a, blue: 0x2a62d6, brown: 0x7a4a26, black: 0x151515 };

const ANCHOR_LABEL = {
  lapelL: 'ياقة الخصم', lapelR: 'ياقة الخصم', lapelLow: 'ياقة الخصم', collarBack: 'ظهر ياقة الخصم', collarL: 'ياقة الخصم', collarR: 'ياقة الخصم',
  sleeveL: 'كمّ الخصم', sleeveR: 'كمّ الخصم', wristL: 'معصم الخصم', wristR: 'معصم الخصم', upperArmL: 'ذراع الخصم', upperArmR: 'ذراع الخصم',
  belt: 'حزام الخصم', beltBack: 'حزام الخصم', beltL: 'حزام الخصم', beltR: 'حزام الخصم', shoulderL: 'كتف الخصم', shoulderR: 'كتف الخصم',
  thighL: 'فخذ الخصم', thighR: 'فخذ الخصم', kneeL: 'ركبة الخصم', kneeR: 'ركبة الخصم', ankleL: 'كاحل الخصم', ankleR: 'كاحل الخصم',
  calfL: 'ساق الخصم', calfR: 'ساق الخصم', neck: 'عنق الخصم', head: 'رأس الخصم', chest: 'صدر الخصم', upperBack: 'ظهر الخصم', backL: 'ظهر الخصم', backR: 'ظهر الخصم',
  armpitL: 'إبط الخصم', armpitR: 'إبط الخصم', hipL: 'ورك الخصم', hipR: 'ورك الخصم', hipBack: 'ورك الخصم', pelvis: 'خصر الخصم', waist: 'خصر الخصم', belly: 'بطن الخصم', footL: 'قدم الخصم', footR: 'قدم الخصم',
};

function ringTexture(color) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const col = '#' + new THREE.Color(color).getHexString();
  const grad = g.createRadialGradient(64, 64, 20, 64, 64, 62);
  grad.addColorStop(0, col + '33'); grad.addColorStop(0.6, col + '22'); grad.addColorStop(1, col + '00');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.lineWidth = 9; g.strokeStyle = col; g.beginPath(); g.arc(64, 64, 44, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(64, 64, 49, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function tatamiTexture(dark) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const base = dark ? '#3c6b57' : '#7aa77d';
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  // weave
  for (let y = 0; y < 512; y += 4) { g.fillStyle = `rgba(0,0,0,${0.035 + (y % 8 ? 0 : 0.02)})`; g.fillRect(0, y, 512, 1.6); }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.045})`; g.fillRect(Math.random() * 512, Math.random() * 512, 6, 1); }
  // mat seams: 2m x 1m tiles over 4m texture -> seams every 256px / 128px
  g.strokeStyle = dark ? '#1c3329' : '#456b4c'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(512, 0); g.moveTo(0, 256); g.lineTo(512, 256); g.moveTo(0, 128); g.lineTo(512, 128); g.moveTo(0, 384); g.lineTo(512, 384); g.stroke();
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 512); g.moveTo(256, 0); g.lineTo(256, 512); g.stroke();
  g.strokeStyle = dark ? '#2b4a3b' : '#5a8461'; g.lineWidth = 1.5;
  for (let r = 0; r < 4; r++) for (let cc = 0; cc < 2; cc++) { g.strokeRect(cc * 256 + 6, r * 128 + 6, 244, 116); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Stage {
  constructor(canvas, { dark = false } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
    this.hemi = new THREE.HemisphereLight(0xdfe9ff, 0x4b6b50, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1de, 2.3); this.sun.position.set(3.2, 6.5, 2.4); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); const sc = this.sun.shadow.camera; sc.left = -3.2; sc.right = 3.2; sc.top = 3.2; sc.bottom = -3.2; sc.near = 1; sc.far = 18;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.rim = new THREE.DirectionalLight(0x9fc6ff, 0.8); this.rim.position.set(-4, 3, -3); this.scene.add(this.rim);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; this.scene.add(this.floor);
    // contest-area border (red band)
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.85, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: 0xc43b3b, transparent: true, opacity: 0.55 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; ring.scale.set(1.414, 1.414, 1); this.border = ring; this.scene.add(ring);
    this.tori = new Figure({ cloth: 0xf3f1ea, belt: 0xffffff });
    this.uke = new Figure({ cloth: 0x2347a8, belt: 0xffffff, trim: 0x1b3a8a });
    this.scene.add(this.tori.group); this.scene.add(this.uke.group);
    this.ringTex = { red: ringTexture(0xff2b2b), yellow: ringTexture(0xffd21f), orange: ringTexture(0xff8a00) };
    this.markers = [];
    const mk = (kind) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ringTex[kind], transparent: true, depthTest: false, depthWrite: false })); m.renderOrder = 999; m.visible = false; m.userData.kind = kind; this.scene.add(m); return m; };
    this.hMarks = [mk('red'), mk('red')]; this.fMarks = [mk('yellow'), mk('yellow')]; this.cMarks = [mk('orange'), mk('orange'), mk('orange')];
    this.cam = { yaw: 30, pitch: 18, dist: 4, fov: 45, tx: 0, ty: 0.9, tz: 0, user: { yaw: 0, pitch: 0, zoom: 1 } };
    this.camTarget = { ...this.cam };
    this.setTheme(dark);
    this.solo = false; this.labels = [];
    this.resize();
  }
  setTheme(dark) {
    this.dark = dark;
    const bg = dark ? 0x0d1117 : 0xd8e4ee;
    this.scene.background = new THREE.Color(bg);
    this.scene.fog = new THREE.Fog(bg, 9, 22);
    const old = this.floor.material.map; if (old) old.dispose();
    this.floor.material.map = tatamiTexture(dark); this.floor.material.needsUpdate = true;
    this.hemi.intensity = dark ? 0.55 : 0.95; this.sun.intensity = dark ? 1.7 : 2.3;
    this.border.material.opacity = dark ? 0.4 : 0.55;
  }
  setTechnique(tech) {
    this.tech = tech; this.solo = !!tech.choreo.solo;
    this.uke.group.visible = !this.solo;
    this.tori.setColors({ belt: BELT_COLORS[tech.belt] ?? 0xffffff });
    this.uke.setColors({ belt: BELT_COLORS.white });
  }
  resize() {
    const w = this.canvas.clientWidth || 360, h = this.canvas.clientHeight || 360;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.w = w; this.h = h;
  }
  // camera preset: {yaw,pitch,dist,fov,focus:'pair'|'hands'|'feet'|'tori'|'uke'|'hip'|'contact'|'lift', dy}
  setCameraTarget(p) { this.camTarget = { ...this.camTarget, ...p }; }
  snapCamera() { Object.assign(this.cam, this.camTarget, { user: this.cam.user }); }

  focusPoint(kind, fr) {
    const sk = fr.sk, lm = fr.limbs;
    const t = sk.tori, u = sk.uke;
    switch (kind) {
      case 'hands': { const a = lm.tori.h[0].hand, b = lm.tori.h[1].hand; return a.clone().add(b).multiplyScalar(0.5); }
      case 'feet': { const a = lm.tori.f[0].ankle, b = lm.tori.f[1].ankle; const m = a.clone().add(b).multiplyScalar(0.5); if (u) m.lerp(lm.uke.f[0].ankle.clone().add(lm.uke.f[1].ankle).multiplyScalar(0.5), 0.35); return m; }
      case 'tori': return t.P.clone().add(V(0, 0.2, 0));
      case 'uke': return u ? u.P.clone() : t.P.clone();
      case 'hip': return t.P.clone();
      case 'contact': return u ? t.P.clone().lerp(u.P, 0.5) : t.P.clone();
      case 'lift': { const m = u ? t.P.clone().lerp(u.P, 0.5) : t.P.clone(); m.y = Math.max(m.y, 0.6); return m; }
      default: return u ? t.P.clone().lerp(u.P, 0.5).setY(0.75) : t.P.clone().setY(0.8);
    }
  }
  // solve choreo at time, update meshes, markers, camera, render. Returns labels.
  frame(tAnim, dt = 1 / 60, opts = {}) {
    const ip = this.tech.choreo.sample(tAnim);
    const fr = solveFrame(ip, !this.solo);
    fr.sk.tori && this.tori.update(fr.sk.tori, fr.limbs.tori);
    if (!this.solo) this.uke.update(fr.sk.uke, fr.limbs.uke);
    this.updateMarkers(ip, fr, opts);
    this.updateCamera(fr, dt, opts);
    this.renderer.render(this.scene, this.camera);
    this.fr = fr; this.ip = ip;
    return this.projectLabels(opts);
  }
  updateMarkers(ip, fr, opts) {
    const emph = opts.emphasis || 'all'; // 'hands' | 'feet' | 'all'
    const pulse = 1 + 0.14 * Math.sin(performance.now() / 150);
    this.labelData = [];
    const t = fr.limbs.tori, ipT = ip.tori;
    const show = opts.markers !== false;
    for (let i = 0; i < 2; i++) {
      const hm = this.hMarks[i], fm = this.fMarks[i];
      // hands
      const wa = (ipT.hA[i].t === 'a' ? 1 - ipT.e : 0) + (ipT.hB[i].t === 'a' ? ipT.e : 0);
      const wl = (ipT.hA[i].t === 'w' && ipT.hA[i].mark ? 1 - ipT.e : 0) + (ipT.hB[i].t === 'w' && ipT.hB[i].mark ? ipT.e : 0);
      const wh = Math.min(1, wa + wl);
      const hp = t.h[i].hand;
      hm.visible = show && wh > 0.35 && emph !== 'feet';
      hm.position.copy(hp); const sz = 0.3 * pulse * (emph === 'hands' ? 1.15 : 1); hm.scale.set(sz, sz, 1); hm.material.opacity = Math.min(1, wh * 1.3);
      if (hm.visible) {
        const spec = ipT.e < 0.5 ? ipT.hA[i] : ipT.hB[i];
        const base = spec.t === 'a' ? (ANCHOR_LABEL[spec.n] || 'الخصم') : (spec.label || '');
        if (base) this.labelData.push({ pos: hp.clone(), text: (i === 0 ? 'يدك اليسرى: ' : 'يدك اليمنى: ') + base, color: '#ff4040' });
      }
      // feet
      const fp = t.f[i].ankle;
      const planted = Math.min(1, Math.max(0, (0.17 - fp.y) / 0.08));
      const fa = (ipT.fA[i].t === 'a' ? 1 - ipT.e : 0) + (ipT.fB[i].t === 'a' ? ipT.e : 0);
      const wf = Math.max(planted, fa);
      const bp = fp.clone(); if (planted > 0.5) bp.y = 0.02; else bp.y = fp.y;
      fm.visible = show && wf > 0.4 && emph !== 'hands';
      fm.position.copy(bp); const fs = 0.32 * pulse * (emph === 'feet' ? 1.15 : 1); fm.scale.set(fs, fs, 1); fm.material.opacity = Math.min(1, wf * 1.2);
      if (fm.visible) {
        const spec = ipT.e < 0.5 ? ipT.fA[i] : ipT.fB[i];
        const txt = spec.t === 'a' ? (ANCHOR_LABEL[spec.n] || 'الخصم') : (spec.label || 'قدمك');
        this.labelData.push({ pos: bp.clone(), text: (i === 0 ? 'قدمك اليسرى' : 'قدمك اليمنى') + (spec.t === 'a' ? ': ' + txt : ''), color: '#ffd21f' });
      }
    }
    // contact markers declared by technique: [{who,anchor,label,t0,t1}]
    const cs = this.tech.contacts || [];
    for (let k = 0; k < this.cMarks.length; k++) {
      const m = this.cMarks[k], c = cs[k];
      if (!c || !show) { m.visible = false; continue; }
      const tt = opts.tAnim ?? 0;
      const a = c.t0 ?? 0, b = c.t1 ?? 99;
      const vis = tt >= a && tt <= b;
      const pos = fr.an[c.who || 'tori'] && fr.an[c.who || 'tori'][c.anchor];
      m.visible = vis && !!pos;
      if (m.visible) { m.position.copy(pos); const s = 0.3 * pulse; m.scale.set(s, s, 1); m.material.opacity = 1; this.labelData.push({ pos: pos.clone(), text: c.label, color: '#ff9a1f' }); }
    }
  }
  updateCamera(fr, dt, opts) {
    const c = this.cam, tg = this.camTarget;
    const k = 1 - Math.pow(0.0015, dt); // smoothing
    const fp = this.focusPoint(tg.focus || 'pair', fr);
    fp.y += tg.dy || 0;
    c.tx += (fp.x - c.tx) * k; c.ty += (fp.y - c.ty) * k; c.tz += (fp.z - c.tz) * k;
    let dyaw = tg.yaw - c.yaw; dyaw = ((dyaw + 540) % 360) - 180;
    c.yaw += dyaw * k; c.pitch += (tg.pitch - c.pitch) * k; c.dist += (tg.dist - c.dist) * k; c.fov += (tg.fov - c.fov) * k;
    const orbit = (opts.orbit || 0) * (opts.clock || 0);
    const yaw = THREE.MathUtils.degToRad(c.yaw + c.user.yaw + orbit), pitch = THREE.MathUtils.degToRad(Math.min(85, Math.max(2, c.pitch + c.user.pitch)));
    const asp = this.w / this.h; const d = c.dist * c.user.zoom * (asp < 1.3 ? 1.32 : 1);
    this.camera.fov = c.fov; this.camera.updateProjectionMatrix();
    this.camera.position.set(c.tx + Math.sin(yaw) * Math.cos(pitch) * d, Math.max(0.12, c.ty + Math.sin(pitch) * d), c.tz + Math.cos(yaw) * Math.cos(pitch) * d);
    this.camera.lookAt(c.tx, c.ty, c.tz);
    this.sun.target.position.set(c.tx, 0, c.tz); this.sun.position.set(c.tx + 3.2, 6.5, c.tz + 2.4);
  }
  projectLabels() {
    const out = [];
    for (const l of this.labelData) {
      const p = l.pos.clone().project(this.camera);
      if (p.z > 1) continue;
      out.push({ x: (p.x * 0.5 + 0.5) * this.w, y: (-p.y * 0.5 + 0.5) * this.h, text: l.text, color: l.color });
    }
    return out;
  }
}
