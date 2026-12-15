// ESCALATOR kinematics. No three.js in here: real dimensions, one input (distance the chain has travelled) and every
// pose and readout as a function of it.
//
// World frame: x along the escalator (up = +x), y up, z across. The REFERENCE PATH is the step chain's centre line:
// flat landing, 30 degree incline joined by R2 m fillets, flat landing; then a semicircle round the main sprocket,
// the same line 2*Rc lower for the return run, and a semicircle round the tension sprocket. A step hangs from the
// chain at a pivot; its tread stays level on the way up and turns through 180 degrees round each end.
export const K = {
  theta: Math.PI / 6, // incline: 30 degrees (EN 115 allows up to 35)
  H: 4.0, // vertical rise between landings, m
  Lf: 1.2, // flat run at each landing, m (three steps)
  Rf: 2.0, // fillet radius where the incline begins and ends, m
  teeth: 24, // step-chain sprocket teeth
  v: 0.5, // step speed, m/s
  W: 1.0, // step width, m
  riseLimit: 0.24,
  off: [-0.1, 0.12], // tread-top centre relative to the chain pivot, in the step's frame
  rear: [-0.27, 0], // rear wheel relative to the chain pivot
  wheelR: 0.055,
  reducer: 31, // helical reducer, 31:1
  z1: 17, // small drive sprocket teeth
  z2: 85, // big drive sprocket teeth (on the main shaft)
  chainP: 0.0254, // drive chain pitch, 1 in
  hs: 26, // handrail drive: small sprocket teeth
  hm: 74, // handrail drive: sprocket on the main shaft
  hp: 0.0127, // handrail chain pitch, 1/2 in
  handWheelR: 0.18,
  motorKW: 7.5,
  poles: 4,
  person: 75, // kg
  perStep: 1.33, // people per step at full load
};

const PI = Math.PI;
const TWO = 2 * PI;
const th = K.theta;
const tn = K.Rf * Math.tan(th / 2);
const xA = 0;
const xB = K.H / Math.tan(th);
export const XS = xA - tn - K.Lf; // where the top run starts
export const XE = xB + tn + K.Lf; // where it ends
export const XA = xA;
export const XB = xB;

/** Chain-line height over the top run at x. */
export function yRun(x) {
  const c = Math.cos(th);
  if (x <= xA - tn) return 0;
  if (x < xA + tn * c) {
    const dx = x - (xA - tn);
    return K.Rf - Math.sqrt(Math.max(0, K.Rf * K.Rf - dx * dx));
  }
  if (x <= xB - tn * c) return (x - xA) * Math.tan(th);
  if (x < xB + tn) {
    const dx = x - (xB + tn);
    return K.H - K.Rf + Math.sqrt(Math.max(0, K.Rf * K.Rf - dx * dx));
  }
  return K.H;
}
/** Tread-top height at x: the walking surface. */
export const yWalk = (x) => yRun(x) + K.off[1];

function build(Rc) {
  const pts = [];
  let s = 0;
  const push = (x, y, ang, phi, zone, sa, ca) => {
    if (pts.length) {
      const p = pts[pts.length - 1];
      s += Math.hypot(x - p.x, y - p.y);
    }
    pts.push({x, y, s, ang, phi, zone, sa, ca});
  };
  const nRun = Math.round((XE - XS) / 0.01);
  const dx = (XE - XS) / nRun;
  const slope = (x) => (yRun(x + 0.002) - yRun(x - 0.002)) / 0.004;
  for (let i = 0; i <= nRun; i++) {
    const x = XS + i * dx;
    const a = Math.atan(slope(x));
    push(x, yRun(x), a, 0, 0, Math.abs(Math.sin(a)), Math.cos(a));
  }
  const nArc = Math.ceil((PI * Rc) / 0.01);
  for (let i = 1; i <= nArc; i++) {
    const u = i / nArc;
    const a = PI / 2 - PI * u;
    push(XE + Rc * Math.cos(a), K.H - Rc + Rc * Math.sin(a), a - PI / 2, -PI * u, 1, 0, 1);
  }
  for (let i = 1; i <= nRun; i++) {
    const x = XE - i * dx;
    const a = Math.atan(slope(x));
    push(x, yRun(x) - 2 * Rc, a - PI, -PI, 2, Math.abs(Math.sin(a)), Math.cos(a));
  }
  for (let i = 1; i < nArc; i++) {
    const u = i / nArc;
    const a = -PI / 2 - PI * u;
    push(XS + Rc * Math.cos(a), -Rc + Rc * Math.sin(a), a - PI / 2, -PI - PI * u, 3, 0, 1);
  }
  // close the loop: the first sample again, one turn on
  const f = pts[0];
  const last = pts[pts.length - 1];
  s += Math.hypot(f.x - last.x, f.y - last.y);
  pts.push({x: f.x, y: f.y, s, ang: -TWO + f.ang, phi: -TWO, zone: 0, sa: f.sa, ca: f.ca});
  return {pts, L: s};
}

// the chain pitch, the sprocket and the loop length depend on each other: iterate
let Rc = (K.teeth * (0.4 / 3)) / TWO;
let B = build(Rc);
let N = 0;
for (let it = 0; it < 6; it++) {
  N = Math.round(B.L / 0.4);
  Rc = (K.teeth * (B.L / (3 * N))) / TWO;
  B = build(Rc);
}
export const RC = Rc; // chain sprocket pitch radius
export const L = B.L; // chain loop length
export const NSTEP = N;
export const PITCH = L / N; // step pitch along the chain
export const CP = PITCH / 3; // chain pitch (3 links a step)
const PTS = B.pts;
const SS = PTS.map((p) => p.s);

/** Chain pose at arc length s: position, tangent angle, step orientation phi, zone, riser/tread factors. */
export function at(s) {
  s = ((s % L) + L) % L;
  let lo = 0;
  let hi = PTS.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (SS[m] <= s) lo = m;
    else hi = m;
  }
  const a = PTS[lo];
  const b = PTS[hi];
  const f = (s - a.s) / (b.s - a.s || 1);
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    ang: a.ang + (b.ang - a.ang) * f,
    phi: a.phi + (b.phi - a.phi) * f,
    sa: a.sa + (b.sa - a.sa) * f,
    ca: a.ca + (b.ca - a.ca) * f,
    zone: a.zone,
    s,
  };
}
/** Rotate (a, b) by phi. */
export const rot = (phi, a, b) => [a * Math.cos(phi) - b * Math.sin(phi), a * Math.sin(phi) + b * Math.cos(phi)];
/** Tread-top centre of a step whose chain pivot is at pose q. */
export function treadTop(q) {
  const [dx, dy] = rot(q.phi, K.off[0], K.off[1]);
  return {x: q.x + dx, y: q.y + dy};
}
/** Where the rear wheel set rides. */
export function rearWheel(q) {
  const [dx, dy] = rot(q.phi, K.rear[0], K.rear[1]);
  return {x: q.x + dx, y: q.y + dy};
}
/** Riser height and tread length for the pose (level tread: the stagger is just pitch * sin / cos of the slope). */
export const riser = (q) => PITCH * q.sa;
export const tread = (q) => PITCH * q.ca;

/** The state of a step in words. */
export function stateOf(q) {
  const xmid = (XS + XE) / 2;
  if (q.zone === 1) return 'TURNING OVER';
  if (q.zone === 3) return 'TURNING BACK UP';
  if (q.zone === 2) return 'RETURNING UPSIDE DOWN';
  if (q.sa < 0.012) return q.x < xmid ? 'FLAT / BOTTOM LANDING' : 'FLAT / TOP LANDING';
  if (q.sa > 0.495) return 'CLIMBING';
  return q.x < xmid ? 'RISING INTO THE SLOPE' : 'FLATTENING OUT';
}

// ------------------------------------------------------------ the drive, every number from the same model
export const M = {
  rpmSprocket: ((K.v / Rc) * 60) / TWO,
  omega: K.v / Rc,
  ratio: K.reducer * (K.z2 / K.z1),
  get rpmMotor() {
    return this.rpmSprocket * this.ratio;
  },
  rBig: (K.z2 * K.chainP) / TWO,
  rSmall: (K.z1 * K.chainP) / TWO,
  rHm: (K.hm * K.hp) / TWO,
  rHs: (K.hs * K.hp) / TWO,
  stepsPerS: K.v / PITCH,
  get peopleH() {
    return this.stepsPerS * 3600 * K.perStep;
  },
  get liftKW() {
    return ((this.peopleH / 3600) * K.person * 9.81 * K.H) / 1000;
  },
  get vHand() {
    return (this.omega * (K.hm / K.hs) * K.handWheelR);
  },
  get vDrive() {
    return this.omega * this.rBig;
  },
  rise: PITCH * Math.sin(th),
  stepsOnSlope: K.H / (PITCH * Math.sin(th)),
};
// the synchronous speed of a 4-pole motor at 50 Hz is 1500 rpm: the model's motor turns a little under it, as it should
export const SLIP = 1 - M.rpmMotor / 1500;

// ------------------------------------------------------------ film time -> machine time (slow motion and time lapse)
export const SPEED_KEYS = [];
const DT = 1 / 240;
let TAU = [0];
export function setSpeedKeys(keys, duration) {
  SPEED_KEYS.length = 0;
  SPEED_KEYS.push(...keys);
  TAU = [0];
  for (let i = 1; i * DT <= duration + 1; i++) TAU.push(TAU[i - 1] + speedK((i - 0.5) * DT) * DT);
}
const sm = (x) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};
/** Time multiplier at film time t: keys are [t, k], eased between. */
export function speedK(t) {
  const ks = SPEED_KEYS;
  if (!ks.length) return 1;
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 0; i < ks.length - 1; i++) {
    if (t <= ks[i + 1][0]) return ks[i][1] + (ks[i + 1][1] - ks[i][1]) * sm((t - ks[i][0]) / (ks[i + 1][0] - ks[i][0]));
  }
  return ks[ks.length - 1][1];
}
/** Machine seconds elapsed at film time t. */
export function tau(t) {
  const u = Math.max(0, Math.min(TAU.length - 2, t / DT));
  const i = Math.floor(u);
  return TAU[i] + (TAU[i + 1] - TAU[i]) * (u - i);
}
