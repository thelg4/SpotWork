// Tracing the catcher's mitt from the target to the catch. Pure functions (no DOM), so they run in tests too; the
// tracer (session/tracer.js) reads the frames and runs the detector.
// The mitt detector sees the mitt in most frames between the show and the catch, but not all: it loses the closed
// mitt riding at the knee now and then, and some frames rank another box first (his hand, gear in the background).
// So each sample keeps its few best boxes, and linkMitt picks one box or none per sample so the path runs from the
// target mark to the catch mark with the least travel: a box far off the path costs more than skipping the frame.

export const MITT_HZ = 30;        // mitt samples a second between the target and the catch
export const MITT_FIT = 2;        // bump to retrace stored mitt paths after the linking changes
export const MAX_SPAN_S = 6;      // a target shown longer before the catch is traced over only the last this long
export const MAX_CANDS = 3;       // boxes kept per sample
const STEP_ZONES = 0.7;           // farthest the mitt moves in one sample (about 12" in 1/30 s), in zone widths
const SKIP_COST = 0.4;            // the cost of skipping a sample, in zone widths of travel
const JUMP_COST = 2;              // a step of d zone widths costs d + JUMP_COST·d², so flicking to a box beside the mitt and back costs more than skipping it
const MAX_GAP = 45;               // longest run of skipped samples (1.5 s)

const r1 = v => +v.toFixed(1), r4 = v => +v.toFixed(4);

// The sample times for a pitch's mitt trace, from the target (or MAX_SPAN_S before the catch) to the catch.
export function mittTimes(glove, loc){
  const from = Math.max(glove.t, loc.t - MAX_SPAN_S), n = Math.floor((loc.t - from)*MITT_HZ + 1e-6);
  return Array.from({length: n + 1}, (_, k) => r4(from + k/MITT_HZ));
}

// Whether a pitch's mitt should be (re)traced: it has a target before its catch, and no stored trace made by this
// fit from this target to this catch (a re-marked target or catch makes the old trace stale).
export function needsMitt(p){
  if(!p.glove || !p.loc || p.glove.t >= p.loc.t) return false;
  const m = p.mitt;
  return !m || m.fit !== MITT_FIT || m.from?.t !== p.glove.t || m.from.x !== p.glove.x || m.from.y !== p.glove.y
    || m.to?.t !== p.loc.t || m.to.x !== p.loc.x || m.to.y !== p.loc.y;
}

// The mitt's path [[t, x, y]…] in frame pixels from `start` (the target mark) to `end` (the catch mark), from
// `samples` [{t, cands: [{x, y, score}]}] in time order. A shortest path over the boxes: a step of d (in zone widths)
// costs d + JUMP_COST·d², skipping a sample costs SKIP_COST, and no step may cover more than STEP_ZONES a sample.
export function linkMitt(samples, start, end, zone){
  const zw = zone.w, n = samples.length;
  // Nodes by sample index: -1 is the start, n the end.
  const nodes = [{k: -1, t: start.t, x: start.x, y: start.y, cost: 0, prev: null}];
  const byK = new Map([[-1, [nodes[0]]]]);
  const link = (j) => {
    let best = null;
    for(let g = 1; g <= MAX_GAP + 1; g++){
      for(const i of byK.get(j.k - g) ?? []){
        const d = Math.hypot(j.x - i.x, j.y - i.y)/zw;
        if(d > STEP_ZONES*g) continue;
        const c = i.cost + d + JUMP_COST*d*d/g + SKIP_COST*(g - 1);
        if(!best || c < best.cost) best = {cost: c, prev: i};
      }
    }
    return best;
  };
  for(let k = 0; k < n; k++){
    if(samples[k].t <= start.t + 1e-6 || samples[k].t >= end.t - 1e-6) continue; // the marks stand for these
    const here = [];
    for(const c of samples[k].cands){
      const j = {k, t: samples[k].t, x: c.x, y: c.y}, b = link(j);
      if(b){ Object.assign(j, b); here.push(j); }
    }
    if(here.length) byK.set(k, here);
  }
  const fin = {k: n, t: end.t, x: end.x, y: end.y};
  const b = link(fin) ?? {cost: 0, prev: nodes[0]}; // unreachable only if the marks are far apart with no mitt seen
  fin.prev = b.prev;
  const chain = []; for(let p = fin; p; p = p.prev) chain.unshift(p);
  // Smoothing of the measured points (the marks stay put): a 1-2-3-2-1 weighted mean over up to two neighbours a side.
  const W = [1, 2, 3, 2, 1], last = chain.length - 1;
  const pts = chain.map((p, i) => {
    if(i === 0 || i === last) return [p.t, p.x, p.y];
    let sx = 0, sy = 0, sw = 0;
    for(let o = -2; o <= 2; o++){ const q = chain[i + o]; if(!q) continue; sx += W[o+2]*q.x; sy += W[o+2]*q.y; sw += W[o+2]; }
    return [p.t, sx/sw, sy/sw];
  });
  return pts.map(([t, x, y]) => [r4(t), r1(x), r1(y)]);
}
