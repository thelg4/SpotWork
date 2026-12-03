import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PCOL, pitchInk, commandColor, commandInk } from '../renderer/colors.js';
import { TCOL } from '../renderer/scoring.js';
import { AVATAR_COLORS, HUD, MIN_CLIP, initials, avatarColor, toolState, clipFor, nextSelection, welcomeDue, overlayPitches, OVERLAYS, nextOverlay } from '../renderer/ui-logic.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const pt = t => ({x: 0, y: 0, t});
const noDraft = {glove: null, manual: null, loc: null};

test('initials take the first and last word, uppercased', () => {
  assert.equal(initials('Sam Ortiz'), 'SO');
});

test('initials of a single word use its first letter only', () => {
  assert.equal(initials('  cher '), 'C');
});

test('initials of a long name still use only the first and last word', () => {
  assert.equal(initials('Mary Jo Van Dyke'), 'MD');
});

test('initials of a blank name are a question mark', () => {
  assert.equal(initials(''), '?');
});

test('avatarColor is stable for the same name and comes from the palette', () => {
  assert.equal(avatarColor('Sam Ortiz'), avatarColor('Sam Ortiz'));
  assert.ok(AVATAR_COLORS.includes(avatarColor('Sam Ortiz')));
});

test('with no zone drawn, the zone tool is active', () => {
  assert.deepStrictEqual(
    toolState({mode: 'zone', hasZone: false, hasVideo: true, draft: noDraft, selected: null, editField: null}),
    {active: 'zone', catchEnabled: false, hud: HUD.zone});
});

test('target mode activates the target tool without catch', () => {
  assert.deepStrictEqual(
    toolState({mode: 'target', hasZone: true, hasVideo: true, draft: noDraft, selected: null, editField: null}),
    {active: 'target', catchEnabled: false, hud: HUD.target});
});

test('location mode with a glove placed activates catch', () => {
  assert.deepStrictEqual(
    toolState({mode: 'location', hasZone: true, hasVideo: true, draft: {...noDraft, glove: pt(1)}, selected: null, editField: null}),
    {active: 'catch', catchEnabled: true, hud: HUD.catch});
});

test('manual mode activates the manual tool', () => {
  const s = toolState({mode: 'manual', hasZone: true, hasVideo: true, draft: noDraft, selected: null, editField: null});
  assert.equal(s.active, 'manual');
  assert.equal(s.hud, HUD.manual);
});

test('auto mode activates the auto tool and says when the model is still looking', () => {
  const st = {mode: 'auto', hasZone: true, hasVideo: true, draft: noDraft, selected: null, editField: null};
  assert.deepStrictEqual(toolState(st), {active: 'auto', catchEnabled: false, hud: HUD.auto});
  assert.equal(toolState({...st, finding: 2}).hud, HUD.finding);
  assert.equal(toolState({...st, hasZone: false}).active, 'zone');
});

test('editing the location of a selected pitch activates catch with an editing HUD', () => {
  const s = toolState({mode: 'location', hasZone: true, hasVideo: true, draft: noDraft, selected: {n: 4}, editField: 'loc'});
  assert.equal(s.active, 'catch');
  assert.equal(s.hud, 'Editing #4');
});

test('re-marking the location enables catch even when the mode is not location', () => {
  const s = toolState({mode: 'target', hasZone: true, hasVideo: true, draft: noDraft, selected: {n: 4}, editField: 'loc'});
  assert.equal(s.active, 'catch');
  assert.equal(s.catchEnabled, true);
});

test('editing the glove of a selected pitch activates target', () => {
  const s = toolState({mode: 'location', hasZone: true, hasVideo: true, draft: noDraft, selected: {n: 4}, editField: 'glove'});
  assert.equal(s.active, 'target');
  assert.equal(s.hud, 'Editing #4');
});

test('editing the manual target of a selected pitch activates manual', () => {
  const s = toolState({mode: 'location', hasZone: true, hasVideo: true, draft: noDraft, selected: {n: 4}, editField: 'manual'});
  assert.equal(s.active, 'manual');
  assert.equal(s.hud, 'Editing #4');
});

test('a selected pitch with no edit field has no active tool', () => {
  const s = toolState({mode: 'location', hasZone: true, hasVideo: true, draft: noDraft, selected: {n: 4}, editField: null});
  assert.equal(s.active, null);
  assert.equal(s.hud, 'Editing #4');
});

test('without a loaded video no tool is active and the HUD asks for one', () => {
  assert.deepStrictEqual(
    toolState({mode: 'zone', hasZone: false, hasVideo: false, draft: noDraft, selected: null, editField: null}),
    {active: null, catchEnabled: false, hud: HUD.noVideo});
});

test('a glove released before the catch makes a clip from release to catch', () => {
  const c = clipFor({glove: pt(1), manual: null, loc: pt(1.5)}, 10);
  near(c.left, 0.1); near(c.width, 0.05); assert.equal(c.marker, false);
});

test('a pitch with no glove is a marker centred on the catch', () => {
  const c = clipFor({glove: null, manual: {x: 0, y: 0, t: 5}, loc: pt(5)}, 10);
  near(c.left, 0.5 - MIN_CLIP / 2); near(c.width, MIN_CLIP); assert.equal(c.marker, true);
});

test('a glove released after the catch is a fixed-width marker centred on the catch', () => {
  const c = clipFor({glove: pt(2), manual: null, loc: pt(1.5)}, 10);
  near(c.left, 0.15 - MIN_CLIP / 2); near(c.width, MIN_CLIP); assert.equal(c.marker, true);
});

test('a glove released at the same time as the catch is a marker centred on the catch', () => {
  const c = clipFor({glove: pt(1.5), manual: null, loc: pt(1.5)}, 10);
  near(c.left, 0.15 - MIN_CLIP / 2); near(c.width, MIN_CLIP); assert.equal(c.marker, true);
});

test('a clip shorter than the minimum is widened to MIN_CLIP', () => {
  const c = clipFor({glove: pt(1.00), manual: null, loc: pt(1.05)}, 10);
  near(c.width, MIN_CLIP);
});

test('a marker near the end of the video stays inside the track', () => {
  const c = clipFor({glove: null, manual: null, loc: pt(9.999)}, 10);
  assert.ok(c.left + c.width <= 1 + 1e-9);
});

test('nextSelection picks the item after the removed one', () => {
  assert.equal(nextSelection([1, 2, 3], 2), 3);
});

test('nextSelection picks the previous item when the last one is removed', () => {
  assert.equal(nextSelection([1, 2, 3], 3), 2);
});

test('nextSelection is null when the only item is removed', () => {
  assert.equal(nextSelection([5], 5), null);
});

test('display colors cover every pitch type with a distinct dark-mode hue', () => {
  assert.deepEqual(Object.keys(PCOL).sort(), Object.keys(TCOL).sort());
  assert.equal(new Set(Object.values(PCOL)).size, Object.keys(PCOL).length);
  for(const t of Object.keys(PCOL)) assert.match(pitchInk(t), /^#(000|fff)$/);
});

test('the welcome shows the first time a version runs, then only when asked for at every launch', () => {
  assert.equal(welcomeDue({}, '0.2.1'), true);
  assert.equal(welcomeDue({seen: '0.2.0'}, '0.2.1'), true);
  assert.equal(welcomeDue({seen: '0.2.1'}, '0.2.1'), false);
  assert.equal(welcomeDue({seen: '0.2.1', always: true}, '0.2.1'), true);
  assert.equal(welcomeDue({seen: '0.2.1', always: false}, '0.2.1'), false);
});

// Overlay modes: All draws every pitch, Timeline only those caught by the playhead, Single just one.
const P = (id, t) => ({id, loc: {x: 0, y: 0, t}});
const L = [P(1, 2), P(2, 5), P(3, 9)];
const ids = o => ({faint: o.faint.map(p => p.id).sort(), bright: o.bright?.id ?? null});

test('All draws every pitch faint and the selected one bright, wherever the playhead is', () => {
  assert.deepEqual(ids(overlayPitches(L, {mode: 'all', t: 0, selectedId: 2})), {faint: [1, 3], bright: 2});
  assert.deepEqual(ids(overlayPitches(L, {mode: 'all', t: 0, selectedId: null})), {faint: [1, 2, 3], bright: null});
});

test('Timeline builds up: only pitches caught by the playhead, the latest one bright', () => {
  assert.deepEqual(ids(overlayPitches(L, {mode: 'timeline', t: 1, selectedId: null})), {faint: [], bright: null});
  assert.deepEqual(ids(overlayPitches(L, {mode: 'timeline', t: 2, selectedId: null})), {faint: [], bright: 1});
  assert.deepEqual(ids(overlayPitches(L, {mode: 'timeline', t: 6, selectedId: null})), {faint: [1], bright: 2});
  assert.deepEqual(ids(overlayPitches(L, {mode: 'timeline', t: 99, selectedId: null})), {faint: [1, 2], bright: 3});
});

test('Timeline keeps the selected pitch bright', () => {
  assert.deepEqual(ids(overlayPitches(L, {mode: 'timeline', t: 99, selectedId: 1})), {faint: [2, 3], bright: 1});
});

test('Single shows the selected pitch, else the latest caught one, and nothing else', () => {
  assert.deepEqual(ids(overlayPitches(L, {mode: 'single', t: 6, selectedId: 3})), {faint: [], bright: 3});
  assert.deepEqual(ids(overlayPitches(L, {mode: 'single', t: 6, selectedId: null})), {faint: [], bright: 2});
  assert.deepEqual(ids(overlayPitches(L, {mode: 'single', t: 1, selectedId: null})), {faint: [], bright: null});
});

test('Timeline counts a pitch caught on the playhead frame even when its stored time rounds up', () => {
  assert.equal(overlayPitches([P(1, 2.0004)], {mode: 'timeline', t: 2, selectedId: null}).bright?.id, 1);
});

test('the overlay modes cycle All, Timeline, Single', () => {
  assert.deepEqual(OVERLAYS, ['all', 'timeline', 'single']);
  assert.equal(nextOverlay('all'), 'timeline');
  assert.equal(nextOverlay('timeline'), 'single');
  assert.equal(nextOverlay('single'), 'all');
  assert.equal(nextOverlay('bogus'), 'all');
});

test('command colors follow the score tones: green 70+, orange 50-69, red under 50', () => {
  assert.equal(commandColor(70), '#30d158');
  assert.equal(commandColor(100), '#30d158');
  assert.equal(commandColor(69), '#ff9f0a');
  assert.equal(commandColor(50), '#ff9f0a');
  assert.equal(commandColor(49), '#ff453a');
  assert.equal(commandColor(0), '#ff453a');
  for(const s of [0, 60, 90]) assert.match(commandInk(s), /^#(000|fff)$/);
});

// A pitch is live from the moment the catcher shows the glove until the catch: in Timeline and Single it is the
// pitch in question, drawn with its target but without its catch yet.
const G = (id, g, t) => ({id, glove: {x: 0, y: 0, t: g}, loc: {x: 0, y: 0, t}});
const LG = [G(1, 1, 2), G(2, 4, 5), G(3, 8, 9)];

test('Timeline and Single switch to the next pitch once its target is shown, holding back its catch', () => {
  for(const mode of ['timeline', 'single']){
    const o = overlayPitches(LG, {mode, t: 4.5, selectedId: null});
    assert.equal(o.bright.id, 2, mode);
    assert.equal(o.bright.loc, null, `${mode}: the catch is not drawn before it happens`);
    assert.ok(o.bright.glove, mode);
    assert.deepEqual(o.faint.map(p => p.id), mode === 'timeline' ? [1] : [], mode);
  }
});

test('a selected pitch stays the pitch in question while another is live', () => {
  assert.equal(overlayPitches(LG, {mode: 'single', t: 4.5, selectedId: 1}).bright.loc.t, 2);
});

test('All is not affected by a live pitch', () => {
  assert.equal(overlayPitches(LG, {mode: 'all', t: 4.5, selectedId: null}).bright, null);
});
