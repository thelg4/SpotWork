import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MITT_HZ, MITT_FIT, MAX_SPAN_S, mittTimes, needsMitt, linkMitt } from '../renderer/mitttrack.js';

const zone = {x: 900, y: 2200, w: 100, h: 120};
const glove = {x: 1000, y: 2200, t: 1}, loc = {x: 1000, y: 2200, t: 2};
const at = (pts, t) => pts.find(p => Math.abs(p[0] - t) < 1e-6);

test('the mitt is sampled MITT_HZ times a second from the target to the catch', () => {
  const ts = mittTimes(glove, loc);
  assert.equal(ts[0], 1); assert.ok(Math.abs(ts[ts.length - 1] - 2) < 1e-6);
  assert.equal(ts.length, MITT_HZ + 1);
});

test('a long wait before the catch is cut to the last MAX_SPAN_S', () => {
  const ts = mittTimes({...glove, t: 0}, {...loc, t: 20});
  assert.ok(Math.abs(ts[0] - (20 - MAX_SPAN_S)) < 1e-6);
});

test('a pitch needs a mitt trace until one matches its target and catch', () => {
  const p = {glove, loc};
  assert.equal(needsMitt(p), true);
  const mitt = {fit: MITT_FIT, from: {...glove}, to: {...loc}, pts: []};
  assert.equal(needsMitt({...p, mitt}), false);
  assert.equal(needsMitt({...p, mitt: {...mitt, fit: MITT_FIT - 1}}), true, 'an older fit');
  assert.equal(needsMitt({...p, loc: {...loc, x: 990}, mitt}), true, 'a re-marked catch');
  assert.equal(needsMitt({...p, glove: {...glove, t: 1.2}, mitt}), true, 'a re-marked target');
  assert.equal(needsMitt({glove: null, loc}), false, 'no target to start from');
  assert.equal(needsMitt({glove: {...glove, t: 3}, loc}), false, 'target after the catch');
});

// The mitt rides down a zone width and comes back up for the catch.
const ride = t => ({x: 1000, y: 2200 + 100*Math.sin(Math.PI*(t - 1))});

test('the path follows the mitt from the target to the catch, starting and ending on the marks', () => {
  const samples = mittTimes(glove, loc).map(t => ({t, cands: [{...ride(t), score: .5}]}));
  const pts = linkMitt(samples, glove, loc, zone);
  assert.deepEqual(pts[0], [1, 1000, 2200]);
  assert.deepEqual(pts[pts.length - 1], [2, 1000, 2200]);
  const mid = at(pts, samples[15].t);
  assert.ok(mid && Math.abs(mid[2] - ride(samples[15].t).y) < 10, `mid ${mid}`);
});

test('a stronger box somewhere else (a hand, someone else\'s glove) is passed over for the mitt', () => {
  const samples = mittTimes(glove, loc).map((t, k) => ({t, cands: [
    ...(k % 4 === 2 ? [{x: 1140, y: 2140, score: .9}] : []), {...ride(t), score: .3}]}));
  const pts = linkMitt(samples, glove, loc, zone);
  assert.ok(pts.every(([, x]) => x < 1030), 'never jumps to the other box');
});

test('frames where the mitt is lost are skipped and the path joins across them', () => {
  const samples = mittTimes(glove, loc).map((t, k) => ({t, cands: k > 8 && k < 14 ? [] : [{...ride(t), score: .5}]}));
  const pts = linkMitt(samples, glove, loc, zone);
  assert.equal(at(pts, samples[10].t), undefined);
  assert.ok(at(pts, samples[16].t));
  for(let i = 1; i < pts.length; i++) assert.ok(pts[i][0] > pts[i-1][0], 'time order');
});

test('with no detections at all the path is just the target and the catch', () => {
  const samples = mittTimes(glove, loc).map(t => ({t, cands: []}));
  assert.deepEqual(linkMitt(samples, glove, {...loc, x: 1010}, zone), [[1, 1000, 2200], [2, 1010, 2200]]);
});
