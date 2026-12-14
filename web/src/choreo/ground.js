import { Script, TORI0, UKE0, V, Qf, F, G, A, W, L, PI, QLIE_UP, QLIE_DOWN } from './common.js';

// Ground control (osaekomi, shime-waza, kansetsu-waza): uke lies, tori approaches then settles into the hold.
const lieUke = (extra = {}) => Object.assign({ p: [0, 0.17, 0.2], q: QLIE_UP(PI), hL: W(0.45, 0.1, -0.1), hR: W(-0.45, 0.1, -0.1), fL: L(0.12, -0.84, 0.0), fR: L(-0.12, -0.84, 0.0), bend: 0, nod: 0.1 }, extra);
export function groundHold(o = {}) {
  const d = Object.assign({
    uke: {}, ukeEnd: null,
    toriStart: { p: [0.9, 0.9, 0.0], yaw: -PI / 2, pitch: 0.05, bend: 0, fL: F(0.9, 0.12), fR: F(0.9, -0.12), hR: L(-0.22, -0.6, 0.02), hL: L(0.22, -0.6, 0.02) },
    toriMid: { p: [0.6, 0.5, 0.0], yaw: -PI / 2, pitch: 0.5, bend: 0.4, fL: F(0.8, 0.3), fR: F(0.8, -0.3) },
    toriEnd: { p: [0.3, 0.3, 0.1], yaw: -PI / 2, pitch: 1.2, bend: 0.2 },
    toriFin: null,
  }, o);
  const s = new Script({ t0: { tori: Object.assign(TORI0(), d.toriStart), uke: lieUke(d.uke) } });
  s.at(0.7, { tori: d.toriMid });
  s.at(1.6, { tori: d.toriEnd, uke: d.ukeEnd1 || {} });
  s.at(2.3, { tori: d.toriFin || d.toriEnd, uke: d.ukeEnd || {} });
  s.at(2.9, { tori: d.toriFin || d.toriEnd });
  s.landAt = 1.6;
  return s.build(2.9);
}

// Standard holds: keys by type; hands anchor on uke body
export const HOLDS = {
  kesa: () => groundHold({
    toriMid: { p: [0.65, 0.5, 0.15], yaw: -PI / 2.4, pitch: 0.6, bend: 0.4, fL: F(0.85, 0.4), fR: F(0.7, -0.1) },
    toriEnd: { p: [0.3, 0.3, 0.2], yaw: -PI / 2.2, pitch: 1.15, bend: 0.25, fL: F(0.95, 0.75), fR: F(0.7, 0.15), hR: A('neck'), hL: A('sleeveR') },
  }),
  yoko: () => groundHold({
    toriMid: { p: [0.65, 0.45, 0.0], yaw: -PI / 2, pitch: 0.8, bend: 0.3, fL: F(0.8, 0.5), fR: F(0.8, -0.5) },
    toriEnd: { p: [0.35, 0.3, 0.2], yaw: -PI / 2, pitch: 1.3, bend: 0.2, fL: F(0.85, 0.65), fR: F(0.85, -0.2), hR: A('beltBack'), hL: A('sleeveL') },
  }),
  kami: () => groundHold({
    toriStart: { p: [0, 0.9, -0.9], yaw: 0, pitch: 0.05, bend: 0, fL: F(0.12, -0.9), fR: F(-0.12, -0.9) },
    toriMid: { p: [0, 0.5, -0.9], yaw: 0, pitch: 0.6, bend: 0.3, fL: F(0.3, -0.7), fR: F(-0.3, -0.7) },
    toriEnd: { p: [0, 0.3, -0.7], yaw: 0, pitch: 1.2, bend: 0.2, fL: F(0.4, -0.35), fR: F(-0.4, -0.35), hR: A('beltL'), hL: A('beltR') },
  }),
  tate: () => groundHold({
    toriStart: { p: [0, 0.9, -0.9], yaw: 0, pitch: 0.05, bend: 0, fL: F(0.12, -0.9), fR: F(-0.12, -0.9) },
    toriMid: { p: [0, 0.55, -0.7], yaw: 0, pitch: 0.7, bend: 0.3, fL: F(0.45, -0.5), fR: F(-0.45, -0.5) },
    toriEnd: { p: [0, 0.38, -0.2], yaw: 0, pitch: 1.2, bend: 0.2, fL: F(0.6, -0.15), fR: F(-0.6, -0.15), hR: A('collarBack'), hL: A('beltL') },
  }),
  choke: () => groundHold({
    uke: { q: QLIE_DOWN(PI), p: [0, 0.17, 0.35] },
    toriStart: { p: [0, 0.9, -0.2], yaw: 0, pitch: 0.05, bend: 0, fL: F(0.12, -0.2), fR: F(-0.12, -0.2) },
    toriMid: { p: [0, 0.6, -0.1], yaw: 0, pitch: 0.7, bend: 0.3, fL: F(0.3, -0.2), fR: F(-0.3, -0.2) },
    toriEnd: { p: [0, 0.38, 0.35], yaw: 0, pitch: 1.1, bend: 0.2, fL: F(0.35, -0.1), fR: F(-0.35, -0.1), hR: A('collarBack'), hL: A('neck') },
  }),
  arm: () => groundHold({
    toriMid: { p: [0.6, 0.5, 0.2], yaw: -PI / 2, pitch: 0.7, bend: 0.3, fL: F(0.75, 0.55), fR: F(0.75, -0.1) },
    toriEnd: { p: [0.4, 0.35, 0.25], yaw: -PI / 2, pitch: 1.0, bend: 0.2, fL: F(0.6, 0.75), fR: F(0.7, -0.05), hR: A('wristR'), hL: A('sleeveR') },
    
  }),
};
