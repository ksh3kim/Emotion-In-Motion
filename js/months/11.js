// 11월 — 전원 집합
// 알고리즘: 집합(원)과 황금각(약 137.5°) 페르마 나선.
//          밤의 지형 곳곳에 흩어진 친척들의 집 = 저마다 빛 알갱이 수백 개로 된 '집합'(원).
//          집을 누르면 그 집의 빛이 강물처럼 길을 따라 흘러와 한가운데에서 서로 겹치고(벤 다이어그램),
//          모두 모이면 수천 개의 빛이 하나의 거대한 황금각 나선(해바라기·은하 모양)으로 돌다가 둥근 지붕으로 솟아오름.
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({
  cameraPos: [0.4, 12.5, 12.5],
  background: 0x05040a,
  bloom: { strength: 0.55, radius: 0.6, threshold: 0.55 },
  minDistance: 4,
  maxDistance: 26,
});
const { scene, camera, controls, bloomPass, renderer } = stage;
controls.maxPolarAngle = Math.PI * 0.46;
scene.fog = new THREE.Fog(0x05040a, 15, 34);
addStarfield(scene, { count: 900, inner: 40, outer: 90, size: 0.12, opacity: 0.5 });

// ---------- 설정값 ----------
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const FAMILY_SIZES = [640, 560, 600, 480, 640, 560, 520]; // 집마다 빛 알갱이 수
const F = FAMILY_SIZES.length;
const TRAVEL = 7;             // 집에서 한가운데까지 걸리는 시간
const STREAM_DELAY = 2.2;     // 같은 집 빛들이 줄지어 출발하는 시간 폭 (강물처럼 길게 늘어짐)
const VENN_R = 1.6, SET_R = 1.6;
const SPIRAL_R = 4.2, DOME_R = 3.4;
const IDLE_HINT = 6, IDLE_AUTO = 24;
const WARM = ['#ffb36b', '#ff8a4a', '#ffd18a', '#ff9f6b', '#ffe0a0', '#ffc07a', '#ff9a5c'].map((h) => new THREE.Color(h));
const CORE = new THREE.Color('#fff1d6'), RIM = new THREE.Color('#ff6a2a');

// ---------- 밤의 지형 ----------
function height(x, z) {
  const r = Math.hypot(x, z);
  const flat = THREE.MathUtils.smoothstep(r, 4.2, 8);
  return (Math.sin(x * 0.32) * Math.cos(z * 0.27) * 0.9 + Math.sin(x * 0.7 + z * 0.55) * 0.3 + Math.sin(z * 1.1 - x * 0.35) * 0.12) * flat;
}
const GRID = 170, SIZE = 32;
const tPos = new Float32Array(GRID * GRID * 3), tCol = new Float32Array(GRID * GRID * 3), tDist = new Float32Array(GRID * GRID);
for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
  const k = i * GRID + j;
  const x = (i / (GRID - 1) - 0.5) * SIZE, z = (j / (GRID - 1) - 0.5) * SIZE;
  tPos.set([x, height(x, z), z], k * 3);
  tDist[k] = Math.hypot(x, z);
}
const baseY = Float32Array.from({ length: GRID * GRID }, (_, k) => tPos[k * 3 + 1]);
const terrainGeo = new THREE.BufferGeometry();
terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
scene.add(new THREE.Points(terrainGeo, new THREE.PointsMaterial({ size: 0.045, vertexColors: true, transparent: true, depthWrite: false })));

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
const GLOW = glowTexture();
const additive = (size, extra = {}) => new THREE.PointsMaterial({ size, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });

// ---------- 집합(원) ----------
function ringMesh(color) {
  const group = new THREE.Group();
  const line = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 128), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 128), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  line.rotation.x = fill.rotation.x = -Math.PI / 2;
  group.add(fill, line);
  scene.add(group);
  return { group, line, fill };
}

const families = FAMILY_SIZES.map((size, f) => {
  const a = (f / F) * Math.PI * 2 + 0.35 + Math.sin(f * 3.7) * 0.25;
  const r = 7.4 + ((f * 5) % 3) * 0.8;
  const x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r * 0.72;
  const home = new THREE.Vector3(x, height(x, z) + 0.02, z);
  const va = (f / F) * Math.PI * 2 + Math.PI / F;
  const venn = new THREE.Vector3(Math.cos(va) * VENN_R, 0.02, Math.sin(va) * VENN_R);
  const color = WARM[f % WARM.length];
  const beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(beam);
  // 길의 휘어짐 (조절점)
  const ctl = home.clone().lerp(venn, 0.5);
  const side = f % 2 ? 1 : -1;
  ctl.x += -(venn.z - home.z) * 0.22 * side; ctl.z += (venn.x - home.x) * 0.22 * side;
  return { size, f, home, venn, ctl, color, set: ringMesh(color), beam, center: home.clone(), calledAt: Infinity, hover: 0, moving: false, arrived: false };
});
function pathPoint(fam, k, out) {
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, u = 1 - e;
  out.set(u * u * fam.home.x + 2 * u * e * fam.ctl.x + e * e * fam.venn.x, 0, u * u * fam.home.z + 2 * u * e * fam.ctl.z + e * e * fam.venn.z);
  out.y = height(out.x, out.z);
  return out;
}

// ---------- 빛 알갱이 (식구들의 온기) ----------
const N = FAMILY_SIZES.reduce((a, b) => a + b, 0);
const mFam = new Uint8Array(N), mDelay = new Float32Array(N), mLane = new Float32Array(N), mRad = new Float32Array(N), mAng = new Float32Array(N), mSpin = new Float32Array(N), mBright = new Float32Array(N);
const mPos = new Float32Array(N * 3), mCol = new Float32Array(N * 3);
{
  let n = 0;
  families.forEach((fam) => {
    for (let m = 0; m < fam.size; m++, n++) {
      mFam[n] = fam.f;
      mDelay[n] = Math.random() * STREAM_DELAY;
      mLane[n] = (Math.random() - 0.5) * 2;
      mRad[n] = Math.sqrt(Math.random());
      mAng[n] = Math.random() * Math.PI * 2;
      mSpin[n] = 0.2 + Math.random() * 0.5;
      mBright[n] = Math.random() < 0.06 ? 1.8 : 0.5 + Math.random() * 0.5; // 몇몇은 더 밝게
    }
  });
}
// 하나의 큰 나선에서의 자리: 섞어서 배정 → 집집마다 빛이 나선 전체에 고루 섞임
const order = Array.from({ length: N }, (_, i) => i).sort(() => Math.random() - 0.5);
const spotOf = new Int32Array(N);
order.forEach((m, n) => { spotOf[m] = n; });
const motesGeo = new THREE.BufferGeometry();
motesGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3).setUsage(THREE.DynamicDrawUsage));
motesGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3).setUsage(THREE.DynamicDrawUsage));
const motes = new THREE.Points(motesGeo, additive(0.16));
motes.frustumCulled = false;
scene.add(motes);

// 다 모인 뒤 하늘로 솟는 빛기둥, 등불
const pillar = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffb46e, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
pillar.position.y = 7;
pillar.scale.set(2.6, 16, 1);
scene.add(pillar);
const hearth = new THREE.PointLight(0xffb36b, 0, 0, 1.3);
hearth.position.set(0, 1, 0);
scene.add(hearth);
const EMB = 1400;
const ePos = new Float32Array(EMB * 3), eVel = new Float32Array(EMB * 3), eCol = new Float32Array(EMB * 3), eLife = new Float32Array(EMB), eBase = new Float32Array(EMB * 3);
const emberGeo = new THREE.BufferGeometry();
emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
emberGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
const embers = new THREE.Points(emberGeo, additive(0.26));
embers.frustumCulled = false;
scene.add(embers);
let eNext = 0;
function launchLantern(burst) {
  const s = eNext; eNext = (eNext + 1) % EMB;
  const ang = Math.random() * Math.PI * 2, r = Math.random() * (burst ? SPIRAL_R : DOME_R);
  ePos.set([Math.cos(ang) * r, 0.4 + Math.random() * 2, Math.sin(ang) * r], s * 3);
  const up = burst ? 1 + Math.random() * 1.6 : 0.35 + Math.random() * 0.45;
  eVel.set([Math.cos(ang) * (burst ? 0.9 : 0.12), up, Math.sin(ang) * (burst ? 0.9 : 0.12)], s * 3);
  const col = WARM[(Math.random() * WARM.length) | 0];
  eBase.set([col.r, col.g, col.b], s * 3);
  eLife[s] = burst ? 8 + Math.random() * 4 : 10;
}

const NIGHT = new THREE.Color(0x05040a), GLOWSKY = new THREE.Color(0x2c1308);
const roadWarm = new Float32Array(GRID * GRID);
const waves = [];

// ---------- 상태 ----------
let t = 0, allAt = Infinity, lastCall = 0, nextAuto = IDLE_AUTO, climaxed = false;
const cue = document.querySelector('.cue');
function reset() {
  t = 0; allAt = Infinity; lastCall = 0; nextAuto = IDLE_AUTO; climaxed = false;
  families.forEach((fam) => { fam.calledAt = Infinity; fam.center.copy(fam.home); fam.arrived = fam.moving = false; });
  waves.length = 0; roadWarm.fill(0); eLife.fill(0); eCol.fill(0);
  scene.background.copy(NIGHT);
  cue?.classList.add('gone');
}
reset();

function call(fam) {
  if (fam.calledAt !== Infinity) return;
  fam.calledAt = t;
  lastCall = t;
  nextAuto = t + 4;
  cue?.classList.add('gone');
}
const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPt = new THREE.Vector3();
function familyUnderPointer() {
  raycaster.setFromCamera(stage.pointer, camera);
  let best = null, bestD = 1.9;
  families.forEach((fam) => {
    ground.constant = -fam.home.y;
    if (!raycaster.ray.intersectPlane(ground, hitPt)) return;
    const d = Math.hypot(hitPt.x - fam.home.x, hitPt.z - fam.home.z);
    if (d < bestD && fam.calledAt === Infinity) { best = fam; bestD = d; }
  });
  return best;
}
stage.onClick(() => { const fam = familyUnderPointer(); if (fam) call(fam); });
stage.onRestart(() => {
  reset();
  camera.position.set(0.4, 12.5, 12.5);
  controls.target.set(0, 0, 0);
});

const p = new THREE.Vector3(), q = new THREE.Vector3(), tmp = new THREE.Vector3();
const c = new THREE.Color();
const smooth = (lo, hi, x) => THREE.MathUtils.smoothstep(x, lo, hi);

stage.run((dt) => {
  t += dt;
  const hasMouse = stage.pointerOnPlane(tmp) !== null;
  const hovered = hasMouse ? familyUnderPointer() : null;
  renderer.domElement.style.cursor = hovered ? 'pointer' : '';
  if (lastCall === 0 && t > IDLE_HINT) cue?.classList.remove('gone');
  if (t >= nextAuto && allAt === Infinity) {
    const next = families.find((fam) => fam.calledAt === Infinity);
    if (next) call(next);
  }

  // 집합의 이동 상태
  let arrived = 0;
  families.forEach((fam) => {
    const k = THREE.MathUtils.clamp((t - fam.calledAt) / TRAVEL, 0, 1);
    pathPoint(fam, k, fam.center);
    const done = (t - fam.calledAt) >= TRAVEL + STREAM_DELAY;
    if (done && !fam.arrived) waves.push({ t0: t, x: fam.venn.x, z: fam.venn.z, amp: 0.7 }); // 도착: 땅이 반갑게 출렁임
    fam.moving = t >= fam.calledAt && !done;
    fam.arrived = done;
    if (done) arrived++;
    fam.hover += ((hovered === fam ? 1 : 0) - fam.hover) * (1 - Math.exp(-8 * dt));
  });
  if (arrived === F && allAt === Infinity) allAt = t;
  const since = allAt === Infinity ? -1 : t - allAt;
  const unionK = since < 0 ? 0 : smooth(1, 5, since);
  const domeK = since < 0 ? 0 : smooth(10, 16, since);
  const domeE = domeK * domeK * (3 - 2 * domeK);
  const gathered = arrived / F;
  if (since > 2.5 && !climaxed) { // 하나가 되는 순간
    climaxed = true;
    waves.push({ t0: t, x: 0, z: 0, amp: 2.2 });
    for (let n = 0; n < 700; n++) launchLantern(true);
  }
  for (let n = 0; n < 4; n++) if (Math.random() < dt * 10 * Math.max(domeE, unionK * 0.4)) launchLantern(false);

  // 집합(원)과 빛기둥
  families.forEach((fam) => {
    const k = THREE.MathUtils.clamp((t - fam.calledAt) / TRAVEL, 0, 1);
    const pulse = fam.calledAt === Infinity ? 0.5 + 0.5 * Math.sin(t * 1.6 + fam.f) : 0;
    const r = THREE.MathUtils.lerp(1.05, SET_R, k) * (1 + fam.hover * 0.15) * (1 - unionK * 0.3);
    fam.set.group.position.copy(fam.center).lerp(tmp.set(0, 0.02, 0), unionK);
    fam.set.group.position.y += 0.03;
    fam.set.group.scale.setScalar(r);
    fam.set.line.material.opacity = (0.35 + pulse * 0.3 + fam.hover * 0.45 + (fam.moving ? 0.25 : 0)) * (1 - unionK);
    fam.set.fill.material.opacity = (0.05 + fam.hover * 0.07 + (fam.arrived ? 0.07 : 0)) * (1 - unionK);
    const ca = t - fam.calledAt;
    const bk = ca >= 0 ? Math.exp(-ca * 0.7) : 0;
    fam.beam.position.set(fam.home.x, fam.home.y + 6 * bk, fam.home.z);
    fam.beam.scale.set(1.6, 0.1 + 13 * bk, 1);
    fam.beam.material.opacity = bk * 0.7;
    // 지나가는 길의 땅을 데움
    if (fam.moving) {
      const ci = Math.round((fam.center.x / SIZE + 0.5) * (GRID - 1)), cj = Math.round((fam.center.z / SIZE + 0.5) * (GRID - 1));
      for (let di = -6; di <= 6; di++) for (let dj = -6; dj <= 6; dj++) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
        const kk = i * GRID + j;
        const d = Math.hypot(tPos[kk * 3] - fam.center.x, tPos[kk * 3 + 2] - fam.center.z);
        if (d < 1) roadWarm[kk] = Math.max(roadWarm[kk], 1 - d);
      }
    }
  });

  // 빛 알갱이
  const spin = since < 0 ? 0 : since * 0.12;
  for (let n = 0; n < N; n++) {
    const fam = families[mFam[n]];
    const own = t - fam.calledAt - mDelay[n];
    const k = THREE.MathUtils.clamp(own / TRAVEL, 0, 1);
    mAng[n] += dt * mSpin[n] * (k > 0 && k < 1 ? 0.3 : 1);
    if (k <= 0) { // 집: 원 안에서 천천히 소용돌이
      const rr = mRad[n] * 1.0;
      p.set(fam.home.x + Math.cos(mAng[n]) * rr, fam.home.y + 0.08 + Math.sin(mAng[n] * 3) * 0.05, fam.home.z + Math.sin(mAng[n]) * rr);
    } else if (k < 1) { // 길: 강물처럼 폭을 가지고 흐름
      pathPoint(fam, k, p);
      pathPoint(fam, Math.min(k + 0.01, 1), q);
      tmp.set(-(q.z - p.z), 0, q.x - p.x).normalize();
      const width = 0.25 + Math.sin(k * Math.PI) * 0.7;
      p.addScaledVector(tmp, mLane[n] * width);
      p.y = height(p.x, p.z) + 0.1 + Math.sin(k * Math.PI) * 0.3 + Math.sin(own * 3 + n) * 0.04;
    } else { // 도착: 겹쳐진 원 안에 고루 퍼져 맴돎
      const rr = mRad[n] * SET_R * 0.95;
      p.set(fam.venn.x + Math.cos(mAng[n]) * rr, 0.1 + Math.sin(mAng[n] * 2 + n) * 0.04, fam.venn.z + Math.sin(mAng[n]) * rr);
    }
    if (unionK > 0) { // 하나의 큰 황금각 나선 (해바라기·은하처럼 돎)
      const s = spotOf[n];
      const rr = SPIRAL_R * Math.sqrt((s + 0.5) / N);
      const ang = s * GOLDEN + spin * (1.4 - rr / SPIRAL_R * 0.6);
      q.set(Math.cos(ang) * rr, 0.12 + Math.sin(t * 1.3 - rr * 1.5) * 0.08, Math.sin(ang) * rr);
      p.lerp(q, unionK);
      if (domeE > 0) { // 둥근 지붕으로 솟아오름
        const h = 1 - (s + 0.5) / N, hr = Math.sqrt(1 - h * h);
        const da = s * GOLDEN + spin;
        q.set(Math.cos(da) * hr * DOME_R, h * DOME_R + 0.1, Math.sin(da) * hr * DOME_R);
        p.lerp(q, domeE);
      }
    }
    mPos[n * 3] = p.x; mPos[n * 3 + 1] = p.y; mPos[n * 3 + 2] = p.z;

    // 색: 집에선 창가 불빛처럼 일렁, 하나가 되면 가운데는 하얗게·바깥은 붉게, 나선의 팔을 따라 빛이 흐름
    let g = mBright[n] * (0.75 + 0.25 * Math.sin(t * 6 + n));
    if (k <= 0) g *= 0.7 + fam.hover * 0.8;
    if (fam.arrived) g *= 1 + Math.exp(-(t - fam.calledAt - TRAVEL - STREAM_DELAY) * 2) * 1.2;
    c.copy(WARM[(mFam[n] + n) % WARM.length]);
    if (unionK > 0) {
      const s = spotOf[n];
      const rr = Math.sqrt((s + 0.5) / N);
      c.lerp(CORE, unionK * Math.pow(1 - rr, 1.5) * 0.9).lerp(RIM, unionK * rr * 0.3);
      const arm = 0.5 + 0.5 * Math.sin(((s % 34) / 34) * Math.PI * 2 + rr * 6 - t * 2);
      g *= 1 + unionK * arm * 0.9;
      g *= 1 + Math.exp(-Math.pow((since - 2.5) * 1.5, 2)) * 1.5; // 하나가 되는 순간의 환함
    }
    c.multiplyScalar(g * (0.55 + 0.4 * unionK));
    mCol[n * 3] = c.r; mCol[n * 3 + 1] = c.g; mCol[n * 3 + 2] = c.b;
  }
  motesGeo.attributes.position.needsUpdate = true;
  motesGeo.attributes.color.needsUpdate = true;

  // 등불
  for (let s = 0; s < EMB; s++) {
    if (eLife[s] <= 0) { eCol[s * 3] = eCol[s * 3 + 1] = eCol[s * 3 + 2] = 0; continue; }
    eLife[s] -= dt;
    eVel[s * 3] *= Math.exp(-0.35 * dt); eVel[s * 3 + 2] *= Math.exp(-0.35 * dt);
    ePos[s * 3] += (eVel[s * 3] + Math.sin(t * 0.7 + s) * 0.08) * dt;
    ePos[s * 3 + 1] += eVel[s * 3 + 1] * dt;
    ePos[s * 3 + 2] += (eVel[s * 3 + 2] + Math.cos(t * 0.6 + s) * 0.08) * dt;
    const f = Math.min(eLife[s] / 3, 1) * (0.8 + 0.2 * Math.sin(t * 5 + s));
    eCol[s * 3] = eBase[s * 3] * f; eCol[s * 3 + 1] = eBase[s * 3 + 1] * f; eCol[s * 3 + 2] = eBase[s * 3 + 2] * f;
  }
  emberGeo.attributes.position.needsUpdate = true;
  emberGeo.attributes.color.needsUpdate = true;

  // 땅: 길에 남은 온기, 도착할 때마다 번지는 물결, 하나가 된 뒤 땅끝까지 번지는 온기
  const live = waves.filter((w) => t - w.t0 < 10);
  const spread = since < 0 ? 0 : smooth(2.5, 12, since);
  for (let k = 0; k < GRID * GRID; k++) {
    const d = tDist[k];
    const x = tPos[k * 3], z = tPos[k * 3 + 2];
    let lift = 0;
    for (const w of live) {
      const age = t - w.t0, dw = Math.hypot(x - w.x, z - w.z);
      lift += w.amp * Math.exp(-Math.pow((dw - age * 3.2) * 1.3, 2)) * Math.exp(-age * 0.3) * 0.45;
    }
    tPos[k * 3 + 1] = baseY[k] + lift;
    const fade = Math.max(0, 1 - d / 16) + lift * 0.4;
    const w = (gathered * 0.5 + unionK * 0.5) * Math.exp(-d * d * 0.03) + spread * 0.45 * Math.exp(-d * 0.08);
    const glowW = w + roadWarm[k] * (0.9 + 0.15 * Math.sin(t * 2 + d)) + lift * 1.6;
    tCol[k * 3] = (0.12 + glowW * 0.6) * fade;
    tCol[k * 3 + 1] = (0.14 + glowW * 0.32) * fade;
    tCol[k * 3 + 2] = (0.24 + glowW * 0.05) * fade;
  }
  terrainGeo.attributes.position.needsUpdate = true;
  terrainGeo.attributes.color.needsUpdate = true;

  if (since >= 0) scene.background.lerpColors(NIGHT, GLOWSKY, unionK * 0.9);
  pillar.material.opacity = domeE * (0.35 + Math.sin(t * 1.3) * 0.06);
  hearth.intensity = gathered * 8 + unionK * 10 + domeE * 10;
  hearth.position.y = 1 + domeE * 1.2;
  if (bloomPass) bloomPass.strength = 0.55 + unionK * 0.25 + (since < 0 ? 0 : Math.exp(-Math.pow((since - 2.5) * 1.2, 2)) * 0.6);
  controls.autoRotate = unionK > 0.5;
  controls.autoRotateSpeed = 0.35;
});
