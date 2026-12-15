// The escalator in three.js: 65 steps on a chain loop, the truss, the drive, the handrails. frame(state, cam) poses
// everything from one number (the distance the chain has run) and draws one frame.
import * as THREE from 'three';
import {at, CP, K, L, M, NSTEP, PITCH, RC, rearWheel, rot, treadTop, XE, XS, yRun, yWalk, riser, tread} from './kin.js';

const V3 = THREE.Vector3;
export const COL = {bg: '#e8edf1', floor: '#d3dae0', steel: '#9aa6b1', dark: '#2f353b', step: '#454c54', yellow: '#e9bd2a', accent: '#ff5a1f', glass: '#a9cfe0', rubber: '#1c2024', motor: '#5b86ad', gear: '#7c8b97'};
const TWO = Math.PI * 2;
const HC = (a) => new THREE.Color(a);

// ------------------------------------------------------------ small builders
const stdMat = (color, rough = 0.55, metal = 0.3, extra = {}) => new THREE.MeshStandardMaterial({color, roughness: rough, metalness: metal, ...extra});
function grooveTex(vertical) {
  const c = document.createElement('canvas');
  c.width = vertical ? 1024 : 16;
  c.height = vertical ? 16 : 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#555b62';
  const n = 20;
  for (let i = 0; i < n; i++) {
    const p = ((i + 0.5) / n) * 1024;
    if (vertical) g.fillRect(p - 5, 0, 10, 16);
    else g.fillRect(0, p - 5, 16, 10);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function stripeTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d');
  g.fillStyle = '#1c2024';
  g.fillRect(0, 0, 64, 8);
  g.fillStyle = '#4a5560';
  g.fillRect(0, 0, 10, 8);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
function addBox(parent, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
// a sprocket: a toothed disc in the xy plane, axis along z
function sprocketGeo(teeth, r, depth) {
  const sh = new THREE.Shape();
  const n = teeth * 4;
  const td = Math.min(0.03, (TWO * r) / teeth / 3.2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TWO;
    const k = i % 4;
    const rr = k === 1 || k === 2 ? r + td * 0.5 : r - td * 0.7;
    const x = rr * Math.cos(a);
    const y = rr * Math.sin(a);
    if (i === 0) sh.moveTo(x, y);
    else sh.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * 0.28, 0, TWO, true);
  sh.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(sh, {depth, bevelEnabled: false, curveSegments: 4});
  g.translate(0, 0, -depth / 2);
  return g;
}
const cylZ = (r, len, seg = 20) => {
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  g.rotateX(Math.PI / 2);
  return g;
};
// a closed belt round two circles (centres c1, c2, radii r1, r2), counter-clockwise; returns a point-at-arc-length function
function beltPath(c1, r1, c2, r2) {
  const dx = c2[0] - c1[0];
  const dy = c2[1] - c1[1];
  const d = Math.hypot(dx, dy);
  const p0 = Math.atan2(dy, dx);
  const del = Math.acos((r1 - r2) / d);
  const nu = p0 + del;
  const nl = p0 - del;
  const pts = [];
  const arc = (c, r, a0, a1) => {
    const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * r) / 0.01));
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), a + Math.PI / 2]);
    }
  };
  arc(c1, r1, nu, nl + TWO);
  arc(c2, r2, nl, nu);
  const S = [0];
  for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = S[S.length - 1] + Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  const at2 = (s) => {
    s = ((s % len) + len) % len;
    let lo = 0;
    let hi = S.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (S[m] <= s) lo = m;
      else hi = m;
    }
    const a = pts[lo];
    const b = pts[hi];
    const f = (s - S[lo]) / (S[hi] - S[lo] || 1);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2]];
  };
  return {len, at: at2};
}

export function createStage({canvas}) {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COL.bg);
  scene.fog = new THREE.Fog(COL.bg, 26, 60);
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.05, 120);

  {
    const env = new THREE.Scene();
    env.background = new THREE.Color('#dfe6ec');
    const panel = (w, h, pos, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color: new THREE.Color(1, 0.99, 0.97).multiplyScalar(k), side: THREE.DoubleSide}));
      m.position.copy(pos);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    panel(12, 12, new V3(0, 14, 2), 2.4);
    panel(3, 14, new V3(-12, 4, 6), 2.8);
    panel(3, 14, new V3(12, 4, -4), 2.0);
    panel(18, 2, new V3(0, 2, 14), 1.4);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.02).texture;
    scene.environmentIntensity = 0.9;
    pm.dispose();
  }
  const sun = new THREE.DirectionalLight('#fff7ec', 2.2);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {left: -9, right: 9, top: 7, bottom: -7, near: 0.5, far: 40});
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.position.set(2, 14, 12);
  sun.target.position.set(3.5, 1.5, 0);
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#f4f8fb', '#cdd5dc', 0.7));

  const root = new THREE.Group();
  scene.add(root);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({color: '#5d6b78', opacity: 0.16}));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(3, -2.15, 0);
  ground.receiveShadow = true;
  scene.add(ground);

  // materials ----------------------------------------------------------
  const mTread = stdMat('#ffffff', 0.7, 0.2, {map: grooveTex(false)});
  const mRiser = stdMat('#ffffff', 0.7, 0.2, {map: grooveTex(true)});
  const mStepBody = stdMat(COL.step, 0.6, 0.25);
  mTread.color.set(COL.step);
  mRiser.color.set('#3a4047');
  const mYellow = stdMat(COL.yellow, 0.6, 0.1);
  const mSteel = stdMat(COL.steel, 0.45, 0.6);
  const mDark = stdMat(COL.dark, 0.6, 0.4);
  const mWheel = stdMat('#c9d2da', 0.4, 0.5);
  const mAccent = stdMat(COL.accent, 0.5, 0.15, {emissive: HC(COL.accent), emissiveIntensity: 0.18});
  const mAccentRiser = stdMat('#ff7f4d', 0.5, 0.15, {emissive: HC(COL.accent), emissiveIntensity: 0.12});
  const mFloor = stdMat(COL.floor, 0.85, 0.05);
  const mGlass = new THREE.MeshStandardMaterial({color: COL.glass, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide});
  const mClad = stdMat('#c4ccd4', 0.6, 0.25, {transparent: true});
  const mMotor = stdMat(COL.motor, 0.45, 0.45);
  const mGear = stdMat(COL.gear, 0.5, 0.5);
  for (const m of [mTread, mRiser, mYellow, mWheel, mDark]) m.transparent = true;

  // steps -----------------------------------------------------------------
  const mk = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    root.add(m);
    return m;
  };
  const wheelGeo = cylZ(K.wheelR, 0.035, 10);
  const steps = {
    tread: mk(BOX, mTread, NSTEP),
    riser: mk(BOX, mRiser, NSTEP),
    dem: mk(BOX, mYellow, NSTEP),
    wheel: mk(wheelGeo, mWheel, NSTEP * 4),
    axle: mk(cylZ(0.012, 1.02, 8), mDark, NSTEP),
    rider: mk(new THREE.CapsuleGeometry(0.17, 0.78, 3, 10), stdMat('#ffffff', 0.8, 0.0), NSTEP),
    head: mk(new THREE.SphereGeometry(0.12, 12, 10), stdMat('#d9b99b', 0.8, 0.0), NSTEP),
  };
  const hero = {
    tread: mk(BOX, mAccent, 1),
    riser: mk(BOX, mAccentRiser, 1),
    dem: mk(BOX, mYellow, 1),
    wheel: mk(wheelGeo, mAccent, 4),
    axle: mk(cylZ(0.012, 1.02, 8), mAccent, 1),
  };
  const riderCols = ['#c4513a', '#3f6f9a', '#6a8f5a', '#8b6bb0', '#d29a3a', '#4b5560'];
  for (let i = 0; i < NSTEP; i++) steps.rider.setColorAt(i, HC(riderCols[(i * 7 + 3) % riderCols.length]));
  steps.rider.instanceColor.needsUpdate = true;

  const _p = new V3();
  const _q = new THREE.Quaternion();
  const _s = new V3();
  const _m = new THREE.Matrix4();
  const _z = new V3(0, 0, 1);
  // put an instance in the step's frame: local (lx, ly, lz), scale (sx, sy, sz), extra spin about z
  const place = (mesh, idx, T, phi, lx, ly, lz, sx, sy, sz, spin = 0) => {
    const [dx, dy] = rot(phi, lx, ly);
    _p.set(T.x + dx, T.y + dy, lz);
    _q.setFromAxisAngle(_z, phi + spin);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(idx, _m);
  };

  // chain links and the rails they roll on ---------------------------------
  const nLink = NSTEP * 3;
  const linkGeo = new THREE.BoxGeometry(CP * 0.78, 0.024, 0.014);
  const links = mk(linkGeo, stdMat('#ffffff', 0.5, 0.6), nLink * 2);
  for (let i = 0; i < nLink * 2; i++) links.setColorAt(i, HC(i % 2 ? '#7e8a95' : '#c5ced6'));
  links.instanceColor.needsUpdate = true;

  const railCurve = (offFn) => {
    const pts = [];
    const n = Math.round(L / 0.06);
    for (let i = 0; i < n; i++) {
      const q = at((i / n) * L);
      const [ox, oy] = offFn(q);
      pts.push(new V3(q.x + ox, q.y + oy, 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), n * 2, 0.013, 6, true);
  };
  const railR = K.wheelR + 0.013;
  const railFront = railCurve((q) => {
    const [a, b] = rot(q.phi, K.off[0] * 0 + 0, -railR);
    return [a, b];
  });
  const railRear = railCurve((q) => {
    const [a, b] = rot(q.phi, K.rear[0], -railR);
    return [a, b];
  });
  const rails = new THREE.Group();
  root.add(rails);
  const mRailF = stdMat('#8fa0ae', 0.35, 0.8, {transparent: true});
  const mRailR = stdMat('#5f7080', 0.35, 0.8, {transparent: true});
  const railMeshes = [];
  for (const z of [-0.505, 0.505]) {
    for (const [g, m] of [[railFront, mRailF], [railRear, mRailR]]) {
      const r = new THREE.Mesh(g, m);
      r.position.z = z;
      r.castShadow = true;
      rails.add(r);
      railMeshes.push(r);
    }
  }

  // truss ---------------------------------------------------------------
  const truss = new THREE.Group();
  root.add(truss);
  const mTruss = stdMat('#7d8a96', 0.5, 0.5, {transparent: true});
  const trussBoxes = [];
  {
    const segs = [];
    const zs = [-0.64, 0.64];
    const topY = (x) => yRun(x) - 0.26;
    const botY = (x) => yRun(x) - 2 * RC - 0.32;
    const x0 = XS - 0.9;
    const x1 = XE + 0.8;
    const seg = (ax, ay, bx, by, z, t) => segs.push({ax, ay, bx, by, z, t});
    const nC = Math.round((x1 - x0) / 0.4);
    for (const z of zs) {
      for (let i = 0; i < nC; i++) {
        const xa = x0 + (i / nC) * (x1 - x0);
        const xb = x0 + ((i + 1) / nC) * (x1 - x0);
        seg(xa, topY(xa), xb, topY(xb), z, 0.07);
        seg(xa, botY(xa), xb, botY(xb), z, 0.07);
      }
      const nW = Math.round((x1 - x0) / 0.8);
      for (let i = 0; i <= nW; i++) {
        const xa = x0 + (i / nW) * (x1 - x0);
        seg(xa, botY(xa), xa, topY(xa), z, 0.05);
        if (i < nW) {
          const xb = x0 + ((i + 1) / nW) * (x1 - x0);
          if (i % 2) seg(xa, botY(xa), xb, topY(xb), z, 0.04);
          else seg(xa, topY(xa), xb, botY(xb), z, 0.04);
        }
      }
    }
    const inst = new THREE.InstancedMesh(BOX, mTruss, segs.length);
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    segs.forEach((g, i) => {
      const len = Math.hypot(g.bx - g.ax, g.by - g.ay);
      _p.set((g.ax + g.bx) / 2, (g.ay + g.by) / 2, g.z);
      _q.setFromAxisAngle(_z, Math.atan2(g.by - g.ay, g.bx - g.ax));
      _s.set(len + 0.02, g.t, g.t);
      inst.setMatrixAt(i, _m.compose(_p, _q, _s));
    });
    truss.add(inst);
    trussBoxes.push(inst);
  }
  // cross members under the top run, so the truss reads as a frame in the plan view
  for (const x of [XS + 0.3, (XS + XE) / 2, XE - 0.3]) addBox(truss, mTruss, 0.06, 0.06, 1.3, x, yRun(x) - 0.26, 0);

  // floors and combs ----------------------------------------------------------
  const floors = new THREE.Group();
  root.add(floors);
  const yFB = yWalk(XS) - 0.004;
  const yFT = yWalk(XE) - 0.004;
  addBox(floors, mFloor, 3.2, 0.05, 3.0, XS - 0.12 - 1.6, yFB - 0.025, 0);
  addBox(floors, mFloor, 3.6, 0.05, 3.0, XE - 0.2 + 1.8, yFT - 0.025, 0);
  // comb plates: a bar and the teeth that reach into the grooves of the step treads
  const mComb = stdMat('#c9d1d8', 0.35, 0.8);
  const nT = 20;
  const combs = new THREE.InstancedMesh(BOX, mComb, nT * 2);
  combs.castShadow = true;
  const combPlates = [];
  for (const [xc, dirx] of [[XS - 0.1, 1], [XE - 0.2, -1]]) {
    const y = (dirx === 1 ? yFB : yFT) + 0.004;
    combPlates.push(addBox(floors, mComb, 0.16, 0.03, 1.02, xc - dirx * 0.12, y - 0.015, 0));
  }
  for (let i = 0; i < nT; i++) {
    const z = -0.5 + (i + 0.5) * (1 / nT);
    for (const [k, xc, dirx] of [[0, XS - 0.1, 1], [1, XE - 0.2, -1]]) {
      const y = (dirx === 1 ? yFB : yFT) + 0.004;
      combs.setMatrixAt(i + k * nT, _m.compose(_p.set(xc + dirx * 0.04, y - 0.012, z), _q.identity(), _s.set(0.2, 0.024, 0.02)));
    }
  }
  floors.add(combs);

  // balustrade: skirts, glass, handrail --------------------------------------
  const balus = new THREE.Group();
  root.add(balus);
  const strip = (x0, x1, yLo, yHi, z, mat) => {
    const n = Math.round((x1 - x0) / 0.1);
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const w = yWalk(Math.min(XE, Math.max(XS, x)));
      pos.push(x, w + yLo, z, x, w + yHi, z);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    balus.add(m);
    return m;
  };
  const glassMeshes = [];
  const mSkirt = stdMat('#6e7882', 0.4, 0.7);
  for (const z of [-0.6, 0.6]) {
    glassMeshes.push(strip(XS - 0.3, XE + 0.3, 0.2, 0.92, z, mGlass));
  }
  // skirt as a ribbon
  const skirts = [];
  for (const z of [-0.535, 0.535]) skirts.push(strip(XS - 0.25, XE + 0.25, 0.0, 0.18, z, mSkirt));
  // balustrade deck/cladding at the sides (fades out to show the truss)
  const clad = new THREE.Group();
  root.add(clad);
  const cladMeshes = [];
  for (const z of [-0.7, 0.7]) {
    const n = Math.round((XE - XS + 1.6) / 0.1);
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
      const x = XS - 0.8 + ((XE - XS + 1.6) * i) / n;
      pos.push(x, yRun(x) - 2 * RC - 0.42, z, x, yWalk(x) + 0.0, z);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({color: '#cfd6dd', roughness: 0.7, metalness: 0.1, transparent: true, side: THREE.DoubleSide}));
    m.receiveShadow = true;
    clad.add(m);
    cladMeshes.push(m);
  }
  // the machine pit wall at the top landing, so the machine room reads as a room
  const pitWalls = [];
  for (const z of [-1.5, 1.5]) {
    const m = addBox(clad, new THREE.MeshStandardMaterial({color: '#cfd6dd', roughness: 0.8, metalness: 0.05, transparent: true}), 3.0, 1.9, 0.04, XE + 1.55, yFT - 1.0, z);
    pitWalls.push(m);
  }

  // handrails ---------------------------------------------------------------------
  const hrPath = (() => {
    const pts = [];
    const xL = XS - 0.55;
    const xR = XE + 0.55;
    const r = 0.3;
    const hy = (x) => yWalk(Math.min(XE, Math.max(XS, x)));
    const nTop = 120;
    for (let i = 0; i <= nTop; i++) {
      const x = xL + ((xR - xL) * i) / nTop;
      pts.push([x, hy(x) + 0.95]);
    }
    for (let i = 1; i < 14; i++) {
      const a = Math.PI / 2 - (Math.PI * i) / 14;
      pts.push([xR + r * Math.cos(a), hy(xR) + 0.65 + r * Math.sin(a)]);
    }
    for (let i = 0; i <= nTop; i++) {
      const x = xR - ((xR - xL) * i) / nTop;
      pts.push([x, hy(x) + 0.35]);
    }
    for (let i = 1; i < 14; i++) {
      const a = -Math.PI / 2 - (Math.PI * i) / 14;
      pts.push([xL + r * Math.cos(a), hy(xL) + 0.65 + r * Math.sin(a)]);
    }
    return pts;
  })();
  const hrCurve = new THREE.CatmullRomCurve3(hrPath.map(([x, y]) => new V3(x, y, 0)), true, 'centripetal');
  export_hrLen = hrCurve.getLength();
  const hrGeo = new THREE.TubeGeometry(hrCurve, 700, 0.04, 10, true);
  const hrTex = stripeTex();
  const hrRep = Math.round(export_hrLen / 0.3);
  hrTex.repeat.set(hrRep, 1);
  const mHand = new THREE.MeshStandardMaterial({map: hrTex, roughness: 0.55, metalness: 0.05, transparent: true});
  const handrails = [];
  for (const z of [-0.68, 0.68]) {
    const h = new THREE.Mesh(hrGeo, mHand);
    h.position.z = z;
    h.castShadow = true;
    balus.add(h);
    handrails.push(h);
  }

  // the machine room ------------------------------------------------------------------
  const machine = new THREE.Group();
  root.add(machine);
  const cT = [XE, K.H - RC]; // main sprocket centre
  const cB = [XS, -RC]; // tension sprocket centre
  const sprocketMain = [];
  for (const z of [-0.555, 0.555]) {
    const s = new THREE.Mesh(sprocketGeo(K.teeth, RC, 0.035), mSteel);
    s.position.set(cT[0], cT[1], z);
    s.castShadow = true;
    machine.add(s);
    sprocketMain.push(s);
    const s2 = new THREE.Mesh(sprocketGeo(K.teeth, RC, 0.035), mSteel);
    s2.position.set(cB[0], cB[1], z);
    s2.castShadow = true;
    machine.add(s2);
    sprocketMain.push(s2);
  }
  // main drive shaft and tension shaft
  const shaft = new THREE.Mesh(cylZ(0.07, 2.0, 18), mDark);
  shaft.position.set(cT[0], cT[1], 0.0);
  shaft.castShadow = true;
  machine.add(shaft);
  const shaftB = new THREE.Mesh(cylZ(0.05, 1.5, 14), mDark);
  shaftB.position.set(cB[0], cB[1], 0);
  machine.add(shaftB);
  // drive: motor, brake, reducer, small sprocket, drive chain, big sprocket
  const cR = [XE + 1.0, K.H - 1.15]; // reducer output shaft
  const bigS = new THREE.Mesh(sprocketGeo(K.z2, M.rBig, 0.04), mSteel);
  bigS.position.set(cT[0], cT[1], 0.9);
  machine.add(bigS);
  const smallS = new THREE.Mesh(sprocketGeo(K.z1, M.rSmall, 0.04), mSteel);
  smallS.position.set(cR[0], cR[1], 0.9);
  machine.add(smallS);
  const shaftBig = new THREE.Mesh(cylZ(0.07, 0.3, 14), mDark);
  shaftBig.position.set(cT[0], cT[1], 0.8);
  machine.add(shaftBig);
  const motor = new THREE.Mesh(cylZ(0.2, 0.62, 28), mMotor);
  motor.position.set(cR[0], cR[1], -0.62);
  motor.castShadow = true;
  machine.add(motor);
  const fins = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const f = addBox(fins, mMotor, 0.03, 0.46, 0.5, 0, 0, 0, 0, 0, (i / 8) * Math.PI);
    f.position.set(cR[0], cR[1], -0.62);
  }
  machine.add(fins);
  const brake = new THREE.Mesh(cylZ(0.24, 0.025, 28), mSteel);
  brake.position.set(cR[0], cR[1], -0.98);
  machine.add(brake);
  addBox(machine, mDark, 0.16, 0.12, 0.1, cR[0] + 0.2, cR[1], -0.98);
  const gearbox = addBox(machine, mGear, 0.42, 0.42, 0.62, cR[0], cR[1], 0.0);
  machine.add(gearbox);
  const outShaft = new THREE.Mesh(cylZ(0.035, 0.6, 14), mDark);
  outShaft.position.set(cR[0], cR[1], 0.55);
  machine.add(outShaft);
  addBox(machine, mDark, 1.9, 0.08, 1.8, XE + 1.0, cR[1] - 0.46, -0.0); // the machine bed
  const driveChain = beltPath([cT[0], cT[1]], M.rBig, cR, M.rSmall);
  const nDC = Math.round(driveChain.len / (K.chainP * 2));
  const dcMesh = new THREE.InstancedMesh(new THREE.BoxGeometry((driveChain.len / nDC) * 0.78, 0.022, 0.025), stdMat('#d5dbe0', 0.4, 0.7), nDC);
  dcMesh.frustumCulled = false;
  machine.add(dcMesh);
  // handrail drive: a chain from the main shaft up to the wheel that pinches the handrail
  const cH = [XE - 0.45, yWalk(XE) + 0.35 - 0.04 - K.handWheelR];
  const hSprocketM = new THREE.Mesh(sprocketGeo(K.hm, M.rHm, 0.03), mSteel);
  hSprocketM.position.set(cT[0], cT[1], 0.76);
  machine.add(hSprocketM);
  const hSprocketS = new THREE.Mesh(sprocketGeo(K.hs, M.rHs, 0.03), mSteel);
  hSprocketS.position.set(cH[0], cH[1], 0.76);
  machine.add(hSprocketS);
  const hWheel = new THREE.Mesh(cylZ(K.handWheelR, 0.1, 24), stdMat('#3d444b', 0.8, 0.1));
  hWheel.position.set(cH[0], cH[1], 0.68);
  machine.add(hWheel);
  const hWheelMark = addBox(machine, mWheel, K.handWheelR * 1.6, 0.012, 0.11, 0, 0, 0);
  hWheelMark.position.set(cH[0], cH[1], 0.68);
  const hChain = beltPath([cT[0], cT[1]], M.rHm, cH, M.rHs);
  const nHC = Math.round(hChain.len / (K.hp * 2));
  const hcMesh = new THREE.InstancedMesh(new THREE.BoxGeometry((hChain.len / nHC) * 0.78, 0.014, 0.018), stdMat('#d5dbe0', 0.4, 0.7), nHC);
  hcMesh.frustumCulled = false;
  machine.add(hcMesh);

  // the tension carriage: a spring pulls the lower sprocket away from the drive so the chain never goes slack
  const tension = new THREE.Group();
  root.add(tension);
  const springPts = [];
  {
    const x0 = XS - 1.0;
    const x1 = XS - 1.9;
    const coils = 9;
    const n = coils * 18;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const a = u * coils * TWO;
      springPts.push(new V3(x0 + (x1 - x0) * u, cB[1] + 0.09 * Math.cos(a), 0.09 * Math.sin(a)));
    }
  }
  const springGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPts), 400, 0.014, 6, false);
  const springs = [];
  for (const z of [-0.6, 0.6]) {
    const sp = new THREE.Mesh(springGeo, stdMat('#c9d1d8', 0.3, 0.9));
    sp.position.z = z;
    sp.castShadow = true;
    tension.add(sp);
    springs.push(sp);
    addBox(tension, mSteel, 1.0, 0.045, 0.05, XS - 0.5, cB[1], z); // the carriage rod
    addBox(tension, mDark, 0.1, 0.4, 0.18, XS - 1.95, cB[1], z); // the fixed stop
  }
  addBox(tension, mDark, 0.06, 0.08, 1.4, XS - 0.72, cB[1], 0); // carriage cross-bar

  // pit under the lower landing, so the tension end is shown as a room too
  const pitB = [];
  for (const z of [-1.5, 1.5]) pitB.push(addBox(clad, new THREE.MeshStandardMaterial({color: '#cfd6dd', roughness: 0.8, metalness: 0.05, transparent: true}), 3.0, 1.9, 0.04, XS - 0.9, yFB - 1.0, z));

  // ------------------------------------------------------------------ frame
  const size = {w: 1600, h: 900};
  const resize = (w, h, pr) => {
    size.w = w;
    size.h = h;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };

  // st: {s0 (m the chain has run), sh (m the handrail has run), hero (bool: step 0 highlighted), steps (0..1 opacity of
  //      the other steps), glass, clad, truss, riders, rails}
  const riderOn = (i, lap) => {
    const h = Math.sin((i + 1) * 12.9898 + lap * 78.233) * 43758.5453;
    return h - Math.floor(h) < 0.4;
  };
  const setOp = (mat, v) => {
    mat.opacity = v;
    mat.visible = v > 0.01;
    mat.depthWrite = v > 0.97;
  };
  const frame = (st, cam) => {
    const s0 = st.s0;
    const other = st.steps ?? 1;
    for (const m of [mTread, mRiser, mYellow, mWheel, mDark]) setOp(m, other);
    setOp(mTruss, st.truss ?? 1);
    setOp(mClad, 1);
    for (const m of cladMeshes) setOp(m.material, st.clad ?? 1);
    for (const m of pitWalls) setOp(m.material, st.clad ?? 1);
    for (const m of pitB) setOp(m.material, st.clad ?? 1);
    mGlass.opacity = 0.2 * (st.glass ?? 1);
    mGlass.visible = (st.glass ?? 1) > 0.01;
    for (const m of [mRailF, mRailR]) setOp(m, st.rails ?? 1);
    setOp(mHand, st.hand ?? 1);

    const spin = -s0 / K.wheelR;
    const showHero = st.hero !== false;
    for (let i = 0; i < NSTEP; i++) {
      const s = i * PITCH + s0 + (st.phase ?? 0);
      const q = at(s);
      const T = treadTop(q);
      const lap = Math.floor((i * PITCH + s0 + (st.phase ?? 0)) / L);
      const hr = riser(q);
      const lt = tread(q);
      const isHero = i === 0 && showHero;
      const mT = isHero ? hero : steps;
      const ix = isHero ? 0 : i;
      const wi = isHero ? 0 : i * 4;
      if (isHero) {
        // blank the plain instance
        _m.makeScale(0, 0, 0);
        steps.tread.setMatrixAt(i, _m);
        steps.riser.setMatrixAt(i, _m);
        steps.dem.setMatrixAt(i, _m);
        steps.axle.setMatrixAt(i, _m);
        for (let w = 0; w < 4; w++) steps.wheel.setMatrixAt(i * 4 + w, _m);
      }
      place(mT.tread, ix, T, q.phi, 0, -0.025, 0, lt, 0.05, 0.99);
      place(mT.riser, ix, T, q.phi, -lt / 2 + 0.012, -hr / 2, 0, 0.022, Math.max(hr, 0.0005), 0.99);
      place(mT.dem, ix, T, q.phi, lt / 2 - 0.022, -0.0235, 0, 0.044, 0.051, 0.99);
      place(mT.axle, ix, T, q.phi, K.off[0] * -1, K.off[1] * -1, 0, 1, 1, 1);
      // wheels: front on the chain pivot, rear 0.27 m behind; two a side
      let w = 0;
      for (const [lx, ly] of [[-K.off[0], -K.off[1]], [-K.off[0] + K.rear[0], -K.off[1] + K.rear[1]]]) {
        for (const z of [-0.5, 0.5]) place(mT.wheel, wi + w++, T, q.phi, lx, ly, z, 1, 1, 1, spin);
      }
      // the rider: stands on the tread while the step is on the way up
      const onTop = q.zone === 0;
      const board = Math.min(1, Math.max(0, (q.x - XS) / 0.8)) * Math.min(1, Math.max(0, (XE - 0.3 - q.x) / 0.8));
      const sc = onTop && (st.riders ?? 1) > 0.01 && riderOn(i, lap) ? board * (st.riders ?? 1) : 0;
      const zz = ((i * 37 + lap * 11) % 5) * 0.05 - 0.1;
      if (sc > 0.01) {
        place(steps.rider, i, T, 0, -0.02, 0.62 * sc, zz, sc * 0.85, sc, sc * 0.85);
        place(steps.head, i, T, 0, -0.02, 1.29 * sc, zz, sc, sc, sc);
      } else {
        _m.makeScale(0, 0, 0);
        steps.rider.setMatrixAt(i, _m);
        steps.head.setMatrixAt(i, _m);
      }
    }
    for (const k of ['tread', 'riser', 'dem', 'wheel', 'axle', 'rider', 'head']) steps[k].instanceMatrix.needsUpdate = true;
    for (const k of Object.keys(hero)) {
      hero[k].visible = showHero;
      hero[k].instanceMatrix.needsUpdate = true;
    }
    // chain links
    for (let k = 0; k < nLink; k++) {
      const q = at(k * CP + s0 + (st.phase ?? 0));
      for (let side = 0; side < 2; side++) {
        _p.set(q.x, q.y, side ? 0.545 : -0.545);
        _q.setFromAxisAngle(_z, q.ang);
        _s.set(1, 1, 1);
        links.setMatrixAt(k * 2 + side, _m.compose(_p, _q, _s));
      }
    }
    links.instanceMatrix.needsUpdate = true;
    links.visible = (st.chain ?? 1) > 0.01;

    // sprockets turn with the chain: clockwise
    const aMain = -s0 / RC;
    for (const s of sprocketMain) s.rotation.z = aMain;
    bigS.rotation.z = aMain;
    hSprocketM.rotation.z = aMain;
    const aSmall = aMain * (K.z2 / K.z1);
    smallS.rotation.z = aSmall;
    const aH = aMain * (K.hm / K.hs);
    hSprocketS.rotation.z = aH;
    hWheelMark.rotation.z = aH;
    // the drive chain and the handrail chain
    const dRun = s0 * (M.rBig / RC);
    for (let i = 0; i < nDC; i++) {
      const [x, y, a] = driveChain.at(driveChain.len - ((i * driveChain.len) / nDC + dRun));
      dcMesh.setMatrixAt(i, _m.compose(_p.set(x, y, 0.9), _q.setFromAxisAngle(_z, a + Math.PI), _s.set(1, 1, 1)));
    }
    dcMesh.instanceMatrix.needsUpdate = true;
    const hRun = s0 * (M.rHm / RC);
    for (let i = 0; i < nHC; i++) {
      const [x, y, a] = hChain.at(hChain.len - ((i * hChain.len) / nHC + hRun));
      hcMesh.setMatrixAt(i, _m.compose(_p.set(x, y, 0.76), _q.setFromAxisAngle(_z, a + Math.PI), _s.set(1, 1, 1)));
    }
    hcMesh.instanceMatrix.needsUpdate = true;
    hrTex.offset.x = -(st.sh / export_hrLen) * hrRep;

    // camera
    const tx = cam.tx;
    const ty = cam.ty;
    const tz = cam.tz;
    camera.position.set(tx + cam.d * Math.cos(cam.el) * Math.sin(cam.az), ty + cam.d * Math.sin(cam.el), tz + cam.d * Math.cos(cam.el) * Math.cos(cam.az));
    camera.lookAt(tx, ty, tz);
    camera.setViewOffset(size.w, size.h, -(cam.sx ?? 0), -(cam.sy ?? 0), size.w, size.h);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  };
  const pv = new V3();
  const project = (x, y, z) => {
    pv.set(x, y, z).project(camera);
    if (pv.z > 1) return null;
    return [(pv.x * 0.5 + 0.5) * size.w, (-pv.y * 0.5 + 0.5) * size.h];
  };
  return {renderer, scene, camera, resize, frame, project, size, hrLen: () => export_hrLen, cT, cB, cR, cH};
}
let export_hrLen = 0;
