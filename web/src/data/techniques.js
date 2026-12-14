import { BELTS, RAW } from './catalog.js';
import { forwardThrow, backThrow, sweepThrow, sutemiBack, sutemiSide } from '../choreo/throws.js';
import { rei, kumikata, ukemiBack, ukemiSide, ukemiFront, forwardRoll, taiSabaki } from '../choreo/basics.js';
import { HOLDS } from '../choreo/ground.js';
import { A } from '../choreo/common.js';
import narrShort from '../../../content/narration_white.json';
import narrLong from '../../../content/narration_long_white.json';
import audioMeta from '../../../content/audio_meta.json';

const FACT = {
  rei, kumikata, ukemiBack, ukemiSide, ukemiFront, forwardRoll, taiSabaki,
  forwardThrow: (p) => forwardThrow({ ...p, gripR: p.gripR && A(p.gripR), gripL: p.gripL && A(p.gripL) }),
  backThrow, sweepThrow, sutemiBack, sutemiSide,
  kesa: () => HOLDS.kesa(), yoko: () => HOLDS.yoko(), kami: () => HOLDS.kami(), tate: () => HOLDS.tate(), choke: () => HOLDS.choke(), arm: () => HOLDS.arm(),
};

// Camera plan per pass (fast / slow / slower / slowest): wide -> hands -> feet -> finish
const CAMS = {
  throw: [
    { yaw: 100, pitch: 12, dist: 5.4, fov: 42, focus: 'pair' },
    { yaw: 25, pitch: 18, dist: 3.3, fov: 36, focus: 'hands' },
    { yaw: -70, pitch: 26, dist: 3.6, fov: 36, focus: 'feet' },
    { yaw: 150, pitch: 20, dist: 5.0, fov: 44, focus: 'pair' },
  ],
  ground: [
    { yaw: 60, pitch: 42, dist: 5.2, fov: 42, focus: 'pair' },
    { yaw: 20, pitch: 52, dist: 3.4, fov: 36, focus: 'hands' },
    { yaw: -60, pitch: 36, dist: 3.8, fov: 38, focus: 'feet' },
    { yaw: 130, pitch: 32, dist: 4.4, fov: 44, focus: 'pair' },
  ],
  solo: [
    { yaw: 80, pitch: 12, dist: 4.8, fov: 42, focus: 'tori' },
    { yaw: 20, pitch: 15, dist: 3.4, fov: 36, focus: 'hands' },
    { yaw: -60, pitch: 24, dist: 3.4, fov: 36, focus: 'feet' },
    { yaw: 140, pitch: 18, dist: 4.6, fov: 42, focus: 'tori' },
  ],
};
CAMS.sweep = CAMS.throw;

export { BELTS };
export const TECHS = RAW.map((r, i) => {
  const [id, belt, ar, jp, kind, fn, p, narr] = r;
  const m = audioMeta[id];
  return {
    id, belt, ar, jp, kind, order: i,
    get choreo() { return (this._c ||= FACT[fn](p)); },
    cams: CAMS[kind],
    narr: narrShort[id] || narr,
    narrLong: narrLong[id] ? (Array.isArray(narrLong[id]) ? narrLong[id] : narrLong[id].sections) : null,
    audio: m ? { short: m.short, long: m.long } : null,
  };
});
