// HOW AN ESCALATOR WORKS: the machine (stage.js) driven by one number, the chain's travel (kin.js), under a light console
// (panels read the same model that poses the parts) with captions and callouts. The film is a pure function of t.
import {runSim} from 'teardown-kit/runtime.js';
import {createStage, COL} from './stage.js';
import {at, K, L, M, NSTEP, PITCH, RC, SLIP, XE, XS, rearWheel, riser, setSpeedKeys, stateOf, tau, tread, treadTop, yRun, yWalk} from './kin.js';

export const DURATION = 120;
export const DEFAULTS = {duration: DURATION, fps: 30, theme: 'light', hud: {enabled: false, title: 'escalator', subtitle: ''}, director: {enabled: false}, watermark: ''};

const D2R = Math.PI / 180;
const ss = (a, b, t) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const lerp = (a, b, k) => a + (b - a) * k;

// the tracked step enters the top run at E; the machine runs at 1x except where the film slows or lapses time
export const E = 14;
export const SPEED = [[0, 1], [15, 1], [18, 1.7], [25.5, 1.7], [26.5, 0.8], [28.5, 0.45], [38, 0.45], [40, 1], [120, 1]];
setSpeedKeys(SPEED, DURATION + 6);
const sTrack = (t) => (tau(t) - tau(E)) * K.v;
const sNow = (t) => tau(t) * K.v;

// ------------------------------------------------------------ chapters and captions
export const CH = [
  [0, 'A LOOP OF STEPS'],
  [13, 'ONE STEP, ONE LAP'],
  [30, 'COMB & TURNAROUND'],
  [42, 'THE DRIVE'],
  [58, 'THE HANDRAILS'],
  [70, 'RETURN & TENSION'],
  [82, 'SAFETY'],
  [98, 'THE NUMBERS'],
];
export const CAP = [
  [0.4, 'An escalator is a staircase bent into a loop.'],
  [5, '65 steps hang from one endless chain: up on top, upside down underneath.'],
  [10, 'Follow the orange step for one lap.'],
  [13.4, 'At the landing it is flat: just a floor plate that moves.'],
  [16.2, 'Each step has two pairs of wheels. The front pair rides the chain rail, the rear pair a second rail.'],
  [20.2, 'On the slope the rails are offset, so the steps stagger by 200 mm. Each tread stays level.'],
  [24.4, 'Only the riser, the gap between neighbours, opens and closes.'],
  [27.6, 'At the top the rails bring the steps level again and the staircase folds flat.'],
  [30.4, 'Comb plates reach into grooves in the treads, so nothing can catch at the landing.'],
  [34.4, 'The step slips under the floor. Its rear rail breaks away from the chain rail and tips it over.'],
  [39.6, 'Half a turn later it is upside down, heading back along the underside.'],
  [42.4, 'One 7.5 kW motor does all the work. It turns at 1,450 rpm.'],
  [47.2, 'A 31:1 reducer, then a 5:1 chain drive: 9.4 rpm at the main shaft.'],
  [52.6, 'Two 24-tooth sprockets on that shaft haul the step chains round at 0.50 m/s.'],
  [58.4, 'The handrails are driven too: a chain from the same shaft turns a wheel that pinches the belt.'],
  [63.6, 'Gearing sets the handrail 0.4 % faster than the steps, so nobody gets pulled forward or held back.'],
  [70.4, 'Underneath, empty steps ride back upside down on the return run.'],
  [75.6, 'At the bottom a spring pushes the lower sprocket away, keeping the chain taut as it wears.'],
  [82.4, 'If something jams a comb plate, a switch trips and the motor stops.'],
  [86.8, 'A 4 mm gap along each skirt is guarded: brushes and a switch watch it.'],
  [91.2, 'A brake on the motor shaft stops the load, within a metre.'],
  [95.2, 'Handrail inlets are guarded too: a switch stops the machine if something is dragged in.'],
  [98.4, 'At 0.5 m/s, 1.25 steps pass every second: 4,500 an hour.'],
  [103, 'With about one and a third people on each, that is close to 6,000 people an hour.'],
  [107.5, 'Lifting them 4 m takes 4.9 kW. The 7.5 kW motor covers the friction.'],
  [112, 'One loop of steps, one chain, one motor. A staircase that never ends.'],
];

// ------------------------------------------------------------ the camera (degrees in, radians out)
const trkTarget = (t, dx = 0, dy = 0, dz = 0) => {
  const q = at(sTrack(t));
  const T = treadTop(q);
  return {tx: T.x + dx, ty: T.y + dy, tz: dz};
};
export const VIEW = {
  hero: (u) => ({tx: 3.6, ty: 1.9, tz: 0, az: 38 + 0.7 * u, el: 13, d: 23.5, sx: 30}),
  heroOpen: (u) => ({tx: 3.6, ty: 1.4, tz: 0, az: 34 + 0.7 * u, el: 9, d: 22, sx: 30}),
  follow: (u, t) => ({...trkTarget(t, 0.5, 0.2), az: 16 + 0.5 * u, el: 9, d: 9.0}),
  followFlat: (u, t) => ({...trkTarget(t, 0.5, 0.15), az: 22 + 0.5 * u, el: 14, d: 7.4}),
  followSlope: (u, t) => ({...trkTarget(t, 0.3, 0.3), az: 8 + 0.6 * u, el: 6, d: 10.5}),
  comb: (u) => ({tx: XE - 0.45, ty: K.H + 0.25, tz: 0, az: 26 + 0.7 * u, el: 22, d: 5.2}),
  turn: (u) => ({tx: XE - 0.15, ty: K.H - 0.45, tz: 0, az: 12 + 0.8 * u, el: 6, d: 7.0}),
  drive: (u) => ({tx: XE + 0.55, ty: K.H - 0.95, tz: 0.15, az: 38 + 0.8 * u, el: 11, d: 6.9}),
  driveWide: (u) => ({tx: XE + 0.3, ty: K.H - 0.9, tz: 0.2, az: 40 + 0.8 * u, el: 12, d: 8.6}),
  sprockets: (u) => ({tx: XE - 0.1, ty: K.H - 0.55, tz: 0.1, az: 22 + 0.8 * u, el: 8, d: 6.0}),
  handWide: (u) => ({tx: 3.6, ty: 2.5, tz: 0.4, az: 32 + 0.7 * u, el: 11, d: 16.5, sx: 20}),
  handDrive: (u) => ({tx: XE - 0.2, ty: K.H + 0.3, tz: 0.5, az: 45 + 0.7 * u, el: 12, d: 6.2}),
  under: (u) => ({tx: 4.0, ty: 0.9, tz: 0, az: 24 + 0.8 * u, el: -3, d: 13.5}),
  bottom: (u) => ({tx: XS - 0.45, ty: -0.45, tz: 0.1, az: 30 + 0.8 * u, el: 8, d: 8.0}),
  skirt: (u) => ({tx: 1.2, ty: 0.8, tz: 0.4, az: 52 + 0.8 * u, el: 14, d: 6.0}),
  hand2: (u) => ({tx: XE + 0.2, ty: K.H + 0.7, tz: 0.6, az: 48 + 0.7 * u, el: 14, d: 6.0}),
  heroEnd: (u) => ({tx: 3.6, ty: 1.9, tz: 0, az: 38 + 0.8 * u, el: 13, d: 23.5, sx: 30}),
};
const BEATS = [
  [0, 'hero'],
  [4.6, 'heroOpen'],
  [13, 'followFlat'],
  [17.2, 'followSlope'],
  [26.2, 'follow'],
  [30, 'comb'],
  [34, 'turn'],
  [42, 'driveWide'],
  [47, 'drive'],
  [52.4, 'sprockets'],
  [58, 'handWide'],
  [63.4, 'handDrive'],
  [70, 'under'],
  [75.4, 'bottom'],
  [82, 'comb'],
  [86.6, 'skirt'],
  [91, 'drive'],
  [95, 'hand2'],
  [98, 'heroEnd'],
];
const blend = (a, b, k) => {
  const o = {};
  for (const key of Object.keys(b)) o[key] = key === 'az' ? a.az + ((((b.az - a.az + 540) % 360) - 180) * k) : lerp(a[key], b[key], k);
  const dist = Math.hypot(b.tx - a.tx, b.ty - a.ty, b.tz - a.tz);
  o.d += Math.max(0, Math.max(a.d, b.d) * 0 + Math.min(4, dist * 0.18) - 0) * Math.sin(Math.PI * k);
  return o;
};
const V = (name, u, t) => ({sx: 0, ...VIEW[name](u, t)});
export const camAt = (t) => {
  let i = 0;
  while (i < BEATS.length - 1 && BEATS[i + 1][0] <= t) i++;
  const cur = V(BEATS[i][1], t - BEATS[i][0], t);
  let o = cur;
  if (i > 0) {
    const k = ss(BEATS[i][0], BEATS[i][0] + 2.2, t);
    if (k < 1) o = blend(V(BEATS[i - 1][1], t - BEATS[i - 1][0], t), cur, k);
  }
  return o;
};

// ------------------------------------------------------------ display switches, eased
const RAMP = {
  clad: [[0, 1], [4.4, 0]],
  glass: [[0, 1], [13, 0.25], [97.5, 1]],
  truss: [[0, 1], [13, 0.18], [30, 0.5], [42, 1], [69, 0.4], [98, 1]],
  steps: [[0, 1], [13, 0.28], [41, 1], [57, 0.45], [70, 0.55], [75, 0.5], [82, 1]],
  hand: [[0, 1], [13, 0.1], [58, 1], [70, 0.1], [94.5, 1]],
  riders: [[0, 1], [12, 0], [96, 0], [98, 1]],
  rails: [[0, 1]],
  chain: [[0, 1]],
};
// eased: value at t blends from the previous key to the current one over `dur` seconds
const disp = (list, t, dur = 1.2) => {
  let cur = list[0][1];
  let prev = cur;
  let t0 = -99;
  for (const [tk, v] of list) {
    if (tk <= t) {
      prev = cur;
      cur = v;
      t0 = tk;
    }
  }
  return lerp(prev, cur, ss(t0, t0 + dur, t));
};

// ------------------------------------------------------------ the console
const C = {ink: '#23282d', mute: '#7b8794', faint: '#cdd5dc', line: '#dfe5ea', panel: 'rgba(250,252,253,.94)', ac: COL.accent, steel: '#5d6b78'};
const CSS = `
#app{font-family:Inter,system-ui,sans-serif;color:${C.ink};-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
.ui{position:absolute;inset:0;pointer-events:none}
.mo{font-family:'JetBrains Mono',ui-monospace,monospace}
.cp{position:absolute;background:${C.panel};border:1px solid ${C.line};border-radius:8px;box-shadow:0 2px 14px rgba(40,60,80,.10)}
.ph{position:absolute;display:flex;align-items:center;gap:9px;font:700 13px 'JetBrains Mono',monospace;letter-spacing:2px;color:${C.ink}}
.ph i{display:block;width:4px;height:15px;background:${C.faint}}
.lb{position:absolute;font:500 12px 'JetBrains Mono',monospace;letter-spacing:1.4px;color:${C.mute};white-space:nowrap}
.vl{position:absolute;font:600 17px 'JetBrains Mono',monospace;color:${C.ink};white-space:nowrap;text-align:right}
.big{position:absolute;font:700 54px Inter,sans-serif;letter-spacing:-1.5px;line-height:1;white-space:nowrap}
.call{position:absolute;white-space:nowrap;opacity:0}
.call b{display:block;font:700 15px 'JetBrains Mono',monospace;letter-spacing:1.4px;color:${C.ink};background:rgba(255,255,255,.92);padding:5px 9px 4px;border-left:4px solid ${C.ac};border-radius:3px}
.call span{display:block;font:500 12px 'JetBrains Mono',monospace;letter-spacing:1.1px;color:${C.steel};background:rgba(255,255,255,.92);padding:2px 9px 5px 13px;border-radius:0 0 3px 3px}
.dot{position:absolute;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:50%;background:${C.ac};border:2px solid #fff;box-shadow:0 0 0 1px ${C.ac};opacity:0}
`;
const el = (h) => {
  const d = document.createElement('div');
  d.innerHTML = h.trim();
  return d.firstElementChild;
};
const fix = (n, d = 0) => Number(n).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});

const PW = 264; // right column width
const PX = 1600 - 24 - PW;
function createConsole(app) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const ui = el(`<div class="ui"></div>`);
  app.appendChild(ui);
  const add = (h, parent = ui) => {
    const n = el(h);
    parent.appendChild(n);
    return n;
  };
  // title block
  add(`<div style="position:absolute;left:28px;top:24px;width:12px;height:56px;background:${C.ac};border-radius:2px"></div>`);
  add(`<div class="mo" style="position:absolute;left:54px;top:22px;font-size:13px;letter-spacing:3px;color:${C.mute};font-weight:600">TEARDOWN</div>`);
  add(`<div style="position:absolute;left:53px;top:40px;font-size:36px;font-weight:700;letter-spacing:-1px;line-height:1.05">How an escalator<br>works</div>`);
  // chapter list
  const chapEls = CH.map(([t, name], i) => {
    const y = 176 + i * 31;
    const row = add(`<div style="position:absolute;left:28px;top:${y}px;width:250px;height:26px;display:flex;align-items:center;gap:10px"><div class="mo n" style="font-size:12px;font-weight:700;letter-spacing:1px;width:22px;color:${C.mute}">${String(i + 1).padStart(2, '0')}</div><div class="mo t" style="font-size:12.5px;font-weight:700;letter-spacing:1.4px;color:${C.mute}">${name}</div></div>`);
    const bar = add(`<div style="position:absolute;left:18px;top:${y + 4}px;width:4px;height:18px;background:${C.ac};border-radius:2px;opacity:0"></div>`);
    return {row, bar, n: row.querySelector('.n'), t: row.querySelector('.t')};
  });
  add(`<div class="mo" style="position:absolute;left:28px;top:${176 + 8 * 31 + 14}px;font-size:11.5px;letter-spacing:1.3px;color:${C.mute};line-height:1.6">REAL DIMENSIONS<br>ONE MODEL DRIVES THE PARTS,<br>THE GAUGES AND THE SOUND</div>`);

  // right panels
  const panel = (y, h, title) => {
    const p = add(`<div class="cp" style="left:${PX}px;top:${y}px;width:${PW}px;height:${h}px"></div>`);
    const hd = add(`<div class="ph" style="left:${PX + 16}px;top:${y + 14}px"><i></i>${title}</div>`);
    return {p, hd, i: hd.querySelector('i'), y};
  };
  const lab = (x, y, txt) => add(`<div class="lb" style="left:${PX + x}px;top:${y}px">${txt}</div>`);
  const val = (xr, y, w = 120) => add(`<div class="vl" style="left:${PX + xr - w}px;top:${y}px;width:${w}px"></div>`);

  const P1 = panel(24, 150, 'STEP SPEED');
  const bigV = add(`<div class="big" style="left:${PX + 16}px;top:${P1.y + 46}px"></div>`);
  const bigU = add(`<div class="mo" style="position:absolute;left:${PX + 190}px;top:${P1.y + 68}px;font-size:17px;font-weight:700;color:${C.mute}">m/s</div>`);
  lab(16, P1.y + 112, 'STEPS PER SECOND');
  const v1a = val(PW - 16, P1.y + 109, 70);
  lab(16, P1.y + 130, 'TIME');
  const v1b = val(PW - 16, P1.y + 127, 110);

  const P2 = panel(186, 262, 'TRACKED STEP');
  const stateT = add(`<div class="mo" style="position:absolute;left:${PX + 16}px;top:${P2.y + 40}px;font-size:14px;font-weight:700;letter-spacing:1.2px;color:${C.ac};white-space:nowrap"></div>`);
  const svg = add(`<svg style="position:absolute;left:${PX + 12}px;top:${P2.y + 66}px" width="${PW - 24}" height="108" viewBox="0 0 ${PW - 24} 108"></svg>`);
  const sx0 = XS - 0.9;
  const sx1 = XE + 0.9;
  const sc = (PW - 24) / (sx1 - sx0);
  const gx = (x) => ((x - sx0) * sc).toFixed(1);
  const gy = (y) => (96 - (y + RC + 0.3) * sc).toFixed(1);
  {
    let d = '';
    for (let i = 0; i <= 140; i++) {
      const q = at((i / 140) * L);
      d += `${i ? 'L' : 'M'}${gx(q.x)} ${gy(q.y)} `;
    }
    svg.innerHTML = `<path d="${d}Z" fill="none" stroke="${C.faint}" stroke-width="3" stroke-linejoin="round"/><circle id="trkd" r="6.5" fill="${C.ac}" stroke="#fff" stroke-width="2"/>`;
  }
  const trkd = svg.querySelector('#trkd');
  lab(16, P2.y + 184, 'HEIGHT');
  const v2a = val(PW - 16, P2.y + 181, 90);
  lab(16, P2.y + 206, 'RISER');
  const v2b = val(PW - 16, P2.y + 203, 90);
  lab(16, P2.y + 228, 'TREAD TILT');
  const v2c = val(PW - 16, P2.y + 225, 90);

  const P3 = panel(460, 186, 'DRIVE TRAIN');
  const rows = [
    ['MOTOR', 'rpm'],
    ['REDUCER 31:1', 'rpm'],
    ['CHAIN 5:1', 'rpm'],
    ['STEP CHAIN', 'm/s'],
    ['HANDRAIL', 'm/s'],
  ];
  const dRows = rows.map(([n, u], i) => {
    const y = P3.y + 44 + i * 27;
    lab(16, y + 3, n);
    const v = val(PW - 42, y, 90);
    add(`<div class="lb" style="left:${PX + PW - 38}px;top:${y + 3}px">${u}</div>`);
    const mark = add(`<div style="position:absolute;left:${PX + 8}px;top:${y + 2}px;width:3px;height:20px;background:${C.ac};border-radius:2px;opacity:0"></div>`);
    return {v, mark};
  });

  const P4 = panel(658, 142, 'LOAD');
  lab(16, P4.y + 44, 'PEOPLE PER HOUR');
  const v4a = val(PW - 16, P4.y + 41, 90);
  lab(16, P4.y + 68, 'LIFTING POWER');
  const v4b = val(PW - 16, P4.y + 65, 90);
  lab(16, P4.y + 92, 'MOTOR RATING');
  const v4c = val(PW - 16, P4.y + 89, 90);
  add(`<div style="position:absolute;left:${PX + 16}px;top:${P4.y + 120}px;width:${PW - 32}px;height:6px;background:${C.line};border-radius:3px"></div>`);
  const loadBar = add(`<div style="position:absolute;left:${PX + 16}px;top:${P4.y + 120}px;width:0;height:6px;background:${C.steel};border-radius:3px"></div>`);

  // caption
  const cap = add(`<div class="cp" style="left:318px;top:788px;width:940px;height:84px;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 28px;box-sizing:border-box"><div class="ct" style="font-size:25px;font-weight:600;letter-spacing:-.2px;line-height:1.25"></div></div>`);
  const capT = cap.querySelector('.ct');
  const bar = add(`<div style="position:absolute;left:0;bottom:0;height:5px;width:0;background:${C.ac}"></div>`);
  const tag = add(`<div class="mo" style="position:absolute;left:318px;top:756px;font-size:13px;font-weight:700;letter-spacing:2px;padding:5px 10px;border-radius:4px;background:${C.ac};color:#fff;opacity:0"></div>`);

  // callouts
  const callEls = [];
  for (let i = 0; i < 6; i++) {
    const svgL = add(`<svg style="position:absolute;left:0;top:0;opacity:0" width="1600" height="900"><line stroke="${C.ac}" stroke-width="2"/></svg>`);
    const dot = add(`<div class="dot"></div>`);
    const c = add(`<div class="call"><b></b><span></span></div>`);
    callEls.push({svgL, line: svgL.querySelector('line'), dot, c, b: c.querySelector('b'), sp: c.querySelector('span')});
  }

  return {
    update(s) {
      // chapters
      CH.forEach((c, i) => {
        const on = i === s.chapter;
        const e = chapEls[i];
        e.bar.style.opacity = on ? 1 : 0;
        e.t.style.color = on ? C.ink : i < s.chapter ? '#98a4b0' : C.mute;
        e.n.style.color = on ? C.ac : i < s.chapter ? '#98a4b0' : C.mute;
      });
      // panels' focus
      const focus = [s.chapter <= 1 || s.chapter === 3, s.chapter >= 1 && s.chapter <= 2 || s.chapter === 5, s.chapter === 3 || s.chapter === 4, s.chapter >= 6];
      [P1, P2, P3, P4].forEach((P, i) => {
        P.p.style.opacity = focus[i] ? 1 : 0.62;
        P.i.style.background = focus[i] ? C.ac : C.faint;
      });
      bigV.textContent = fix(K.v, 3);
      v1a.textContent = fix(M.stepsPerS, 2);
      v1b.textContent = s.k < 0.98 ? 'SLOW ' + fix(s.k, 2) + 'x' : s.k > 1.02 ? 'FAST ' + fix(s.k, 1) + 'x' : 'REAL TIME';
      v1b.style.color = s.k < 0.98 || s.k > 1.02 ? C.ac : C.ink;
      tag.style.opacity = s.k < 0.98 || s.k > 1.02 ? 1 : 0;
      tag.textContent = s.k < 0.98 ? 'SLOW MOTION ' + fix(s.k, 2) + 'x' : 'TIME LAPSE ' + fix(s.k, 1) + 'x';
      // tracked step
      stateT.textContent = s.state;
      trkd.setAttribute('cx', gx(s.q.x));
      trkd.setAttribute('cy', gy(s.q.y));
      v2a.textContent = fix(s.height, 2) + ' m';
      v2b.textContent = fix(s.riserMm, 0) + ' mm';
      v2c.textContent = fix(s.tilt, 0) + '°';
      // drive
      const vals = [M.rpmMotor, M.rpmMotor / K.reducer, M.rpmSprocket, K.v, M.vHand];
      const dig = [0, 1, 2, 3, 3];
      dRows.forEach((r, i) => {
        r.v.textContent = fix(vals[i], dig[i]);
        r.mark.style.opacity = s.driveRow === i ? 1 : 0;
      });
      v4a.textContent = fix(Math.round(M.peopleH / 10) * 10, 0);
      v4b.textContent = fix(M.liftKW, 1) + ' kW';
      v4c.textContent = fix(K.motorKW, 1) + ' kW';
      loadBar.style.width = `${((PW - 32) * M.liftKW) / K.motorKW}px`;
      // caption + progress
      if (capT.textContent !== s.caption) capT.textContent = s.caption;
      cap.style.opacity = s.captionO;
      bar.style.width = `${(s.t / DURATION) * 1600}px`;
      // callouts
      callEls.forEach((e, i) => {
        const c = s.callouts[i];
        if (!c) {
          e.c.style.opacity = 0;
          e.dot.style.opacity = 0;
          e.svgL.style.opacity = 0;
          return;
        }
        if (e.b.textContent !== c.name) e.b.textContent = c.name;
        if (e.sp.textContent !== c.sub) e.sp.textContent = c.sub;
        const [ax, ay] = c.at;
        const lx = ax + c.dx;
        const ly = ay + c.dy;
        e.c.style.left = `${lx}px`;
        e.c.style.top = `${ly}px`;
        e.c.style.opacity = c.o;
        e.dot.style.left = `${ax}px`;
        e.dot.style.top = `${ay}px`;
        e.dot.style.opacity = c.o;
        e.svgL.style.opacity = c.o;
        const w = c.w ?? Math.max(c.name.length * 9.6, c.sub.length * 7.4) + 22;
        const ex = c.dx < 0 ? lx + w : lx;
        const ey = ly + 15;
        e.line.setAttribute('x1', ax);
        e.line.setAttribute('y1', ay);
        e.line.setAttribute('x2', ex);
        e.line.setAttribute('y2', ey);
      });
    },
  };
}

// ------------------------------------------------------------ callouts: what the viewer is pointed at, and when
// anchors in world space, from the tracked step or from the machine
const ANCH = {
  frontWheel: (t) => {
    const q = at(sTrack(t));
    return [q.x, q.y, 0.52];
  },
  rearWheel: (t) => {
    const r = rearWheel(at(sTrack(t)));
    return [r.x, r.y, 0.52];
  },
  tread: (t) => {
    const T = treadTop(at(sTrack(t)));
    return [T.x, T.y, 0.15];
  },
  riser: (t) => {
    const q = at(sTrack(t));
    const T = treadTop(q);
    return [T.x - tread(q) / 2, T.y - riser(q) / 2, 0.5];
  },
  chain: (t) => {
    const q = at(sTrack(t) + 0.5);
    return [q.x, q.y, 0.545];
  },
  combTop: () => [XE - 0.28, yWalk(XE) + 0.0, -0.18],
  groove: (t) => {
    const T = treadTop(at(sTrack(t)));
    return [T.x, T.y, -0.3];
  },
  mainSprocket: () => [XE, K.H - RC, 0.555],
  motor: () => [XE + 1.0, K.H - 1.15, -0.62],
  brake: () => [XE + 1.0, K.H - 1.15, -0.98],
  reducer: () => [XE + 1.0, K.H - 1.15, 0.0],
  smallS: () => [XE + 1.0 + 0.04, K.H - 1.15 + 0.06, 0.9],
  bigS: () => [XE + 0.2, K.H - RC + 0.3, 0.9],
  mainShaft: () => [XE, K.H - RC, 0.0],
  hDriveWheel: () => [XE - 0.45, yWalk(XE) + 0.35 - 0.04 - K.handWheelR, 0.68],
  hChain: () => [XE - 0.22, K.H - 0.2, 0.76],
  handrail: () => [3.4, yWalk(3.4) + 0.95, 0.68],
  tensionSpring: () => [XS - 1.5, -RC, 0.6],
  tensionSprocket: () => [XS, -RC, 0.555],
  returnStep: () => {
    let s = 14;
    while (at(s).x > 4.6) s += 0.05;
    const T = treadTop(at(s));
    return [T.x, T.y, 0.0];
  },
  skirt: () => [1.7, yWalk(1.7) + 0.09, 0.535],
  inlet: () => [XE + 0.9, yWalk(XE) + 0.65, 0.68],
  floorTop: () => [XE + 1.2, yWalk(XE), 0.0],
};
const CALLS = [
  // t0, t1, anchor, name, sub, dx, dy
  [16.4, 20.6, 'frontWheel', 'FRONT WHEELS', 'ON THE CHAIN RAIL', -230, -105],
  [17.2, 22.0, 'rearWheel', 'REAR WHEELS', 'ON THE TRAILING RAIL', 40, 110],
  [20.6, 24.8, 'riser', 'RISER', 'OPENS AS THE STEPS STAGGER', 60, 70],
  [13.8, 16.4, 'tread', 'TREAD', 'LEVEL AT THE LANDING', -50, -125],
  [8.6, 12.8, 'tread', 'ONE STEP, FOLLOWED', 'FOR ONE FULL LAP', 70, -80],
  [30.8, 34.2, 'combTop', 'COMB PLATE', 'TEETH FIT THE TREAD GROOVES', -260, -90],
  [31.8, 34.2, 'groove', 'TREAD GROOVES', 'TEETH SLIDE IN, NOTHING CATCHES', 60, 70],
  [34.6, 40.6, 'frontWheel', 'CHAIN RAIL', 'FOLLOWS THE SPROCKET', -250, -70],
  [35.6, 40.6, 'rearWheel', 'TRAILING RAIL', 'BREAKS AWAY, TIPS THE STEP', 50, 90],
  [42.4, 52.4, 'motor', 'MOTOR', '7.5 kW, 1,450 RPM', 20, 90],
  [42.8, 52.4, 'brake', 'BRAKE', 'ON THE MOTOR SHAFT', -240, 60],
  [43.6, 52.4, 'reducer', 'REDUCER', '31 : 1', -80, 100],
  [47.0, 52.4, 'smallS', '17-TOOTH SPROCKET', 'ON THE REDUCER SHAFT', -50, 95],
  [48.0, 52.4, 'bigS', '85-TOOTH SPROCKET', 'ON THE MAIN SHAFT: 5 : 1', 20, -105],
  [52.8, 57.8, 'mainSprocket', 'STEP-CHAIN SPROCKET', '24 TEETH, 1.02 M PITCH DIAMETER', 60, -110],
  [58.6, 62.8, 'handrail', 'HANDRAIL', 'A RUBBER BELT, ENDLESS', -40, -110],
  [58.8, 63.2, 'hChain', 'HANDRAIL CHAIN', 'FROM THE MAIN SHAFT', -300, 80],
  [63.6, 69.6, 'hDriveWheel', 'DRIVE WHEEL', 'PINCHES THE HANDRAIL', -280, -60],
  [64.4, 69.6, 'hChain', '74 : 26 GEARING', 'HANDRAIL 0.4 % FASTER', -250, 110],
  [70.6, 75.2, 'returnStep', 'RETURN RUN', 'STEPS RIDE BACK UPSIDE DOWN', 80, 90],
  [75.8, 81.6, 'tensionSpring', 'TENSION SPRING', 'KEEPS THE CHAIN TAUT', -50, -130],
  [76.4, 81.6, 'tensionSprocket', 'TENSION SPROCKET', 'FLOATS ON THE CARRIAGE', 40, 120],
  [82.6, 86.4, 'combTop', 'COMB SWITCH', 'STOPS THE MOTOR IF IT JAMS', -270, -80],
  [87.0, 90.8, 'skirt', 'SKIRT PANEL', '4 MM GAP, GUARDED BY BRUSHES', 50, -110],
  [91.2, 94.8, 'brake', 'SERVICE BRAKE', 'STOPS THE LOAD WITHIN A METRE', -270, 70],
  [95.2, 97.8, 'inlet', 'HANDRAIL INLET', 'SWITCH TRIPS IF DRAGGED IN', 40, -100],
];
const callouts = (t, st) => {
  const out = [];
  for (const [t0, t1, a, name, sub, dx, dy] of CALLS) {
    if (t < t0 - 0.01 || t > t1 + 0.01) continue;
    const o = ss(t0, t0 + 0.45, t) * (1 - ss(t1 - 0.45, t1, t));
    if (o < 0.02) continue;
    const p = st.project(...ANCH[a](t));
    if (!p) continue;
    out.push({name, sub, at: p, dx, dy, o});
  }
  return out.slice(0, 6);
};

// ------------------------------------------------------------ the film
const capAt = (t) => {
  let i = -1;
  for (let k = 0; k < CAP.length; k++) if (CAP[k][0] <= t) i = k;
  if (i < 0) return {text: '', o: 0};
  const t0 = CAP[i][0];
  const t1 = i + 1 < CAP.length ? CAP[i + 1][0] : DURATION;
  return {text: CAP[i][1], o: ss(t0, t0 + 0.35, t) * (1 - ss(t1 - 0.3, t1, t))};
};
const driveRowAt = (t) => (t >= 42.4 && t < 47 ? 0 : t >= 47 && t < 49.6 ? 1 : t >= 49.6 && t < 52.4 ? 2 : t >= 52.4 && t < 58 ? 3 : t >= 63.4 && t < 70 ? 4 : -1);

export function makeFilm() {
  return async ({canvas, capture}) => {
    const st = createStage({canvas});
    const resize = () => st.resize(1600, 900, capture ? devicePixelRatio || 1 : Math.min(devicePixelRatio || 1, 2));
    resize();
    const ui = createConsole(document.getElementById('app'));
    window.ST = st;
    return {
      resize,
      render(t) {
        const D = window.DBG || {};
        const s0 = sNow(t);
        const k = (() => {
          const e = 0.05;
          return (tau(t + e) - tau(Math.max(0, t - e))) / (2 * e);
        })();
        const cam = camAt(t);
        const state = {
          s0,
          phase: -sTrack(0) - 0 + 0, // tracked step is instance 0: it sits at s = sTrack(t)
          sh: s0 * (M.vHand / K.v),
          clad: disp(RAMP.clad, t),
          glass: disp(RAMP.glass, t),
          truss: disp(RAMP.truss, t),
          steps: disp(RAMP.steps, t),
          riders: disp(RAMP.riders, t),
          hand: disp(RAMP.hand, t),
          ...(D.st || {}),
        };
        // instance 0 is the tracked step: its chain position is s0 + phase, so phase = sTrack - s0 = -tau(E)*v
        state.phase = -tau(E) * K.v;
        st.frame(state, {...cam, az: cam.az * D2R, el: cam.el * D2R, ...(D.cam || {})});
        const q = at(sTrack(t));
        const T = treadTop(q);
        const cp = capAt(t);
        let chapter = 0;
        CH.forEach(([ct], i) => {
          if (t >= ct) chapter = i;
        });
        ui.update({
          t,
          k,
          chapter,
          q,
          state: stateOf(q),
          height: T.y - yWalk(XS),
          riserMm: riser(q) * 1000,
          tilt: ((a) => (a > 180 ? 360 - a : a))((((q.phi * 180) / Math.PI) % 360 + 360) % 360),
          driveRow: driveRowAt(t),
          caption: cp.text,
          captionO: cp.o,
          callouts: callouts(t, st),
        });
        return {};
      },
    };
  };
}
export const run = () => runSim(DEFAULTS, makeFilm());
