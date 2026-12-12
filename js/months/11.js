// 11월
// 알고리즘: 황금각(약 137.5°) 페르마 나선 — n번째 자리는 반지름 c·√n, 각도 n·137.5°.
//          밤의 지형 곳곳(각자의 집)에 흩어져 있던 따뜻한 빛들이 저마다의 길로 출발해 한가운데로 모이고,
//          먼저 닿은 빛부터 안쪽 자리를 채워 나선 원판을 이룸. 다 모이면 같은 황금각 배치 그대로
//          둥근 지붕(반구)으로 올라앉고, 나선의 이웃(13·21번째)끼리 이어진 무늬를 따라 온기가 번짐.
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({
  cameraPos: [0.4, 8.6, 9.6],
  background: 0x05040a,
  bloom: { strength: 0.5, radius: 0.6, threshold: 0.6 },
  minDistance: 3,
  maxDistance: 18,
});
const { scene, camera, controls, bloomPass } = stage;
controls.maxPolarAngle = Math.PI * 0.46;
scene.fog = new THREE.Fog(0x05040a, 10, 24);
addStarfield(scene, { count: 600, inner: 30, outer: 70, opacity: 0.4 });

// ---------- 설정값 ----------
const GOLDEN = Math.PI * (3 - Math.sqrt(5)); // 황금각 (라디안)
const SPIRAL_C = 0.25;                        // 나선의 간격
const FAMILY_SIZES = [7, 5, 8, 6, 9, 4, 7, 6]; // 집마다 식구 수
const FIRST_LEAVE = 2, LEAVE_GAP = 1.7;        // 첫 집이 출발하는 시각, 집 사이 간격
const WARM = ['#ffb36b', '#ff8a4a', '#ffd18a', '#ff9f6b', '#ffe0a0'].map((h) => new THREE.Color(h));

// ---------- 밤의 지형 (점으로 된 땅) ----------
function height(x, z) {
  const r = Math.hypot(x, z);
  const flat = THREE.MathUtils.smoothstep(r, 1.8, 5);
  return (Math.sin(x * 0.45) * Math.cos(z * 0.38) * 0.55 + Math.sin(x * 0.9 + z * 0.7) * 0.2 + Math.sin(z * 1.3 - x * 0.4) * 0.1) * flat;
}
const GRID = 150, SIZE = 24;
const tPos = new Float32Array(GRID * GRID * 3);
const tCol = new Float32Array(GRID * GRID * 3);
const tDist = new Float32Array(GRID * GRID);
for (let i = 0; i < GRID; i++) {
  for (let j = 0; j < GRID; j++) {
    const k = i * GRID + j;
    const x = (i / (GRID - 1) - 0.5) * SIZE, z = (j / (GRID - 1) - 0.5) * SIZE;
    tPos.set([x, height(x, z), z], k * 3);
    tDist[k] = Math.hypot(x, z);
  }
}
const terrainGeo = new THREE.BufferGeometry();
terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
const terrain = new THREE.Points(terrainGeo, new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, depthWrite: false }));
scene.add(terrain);

// ---------- 빛 텍스처 ----------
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

// ---------- 집과 식구들 ----------
const homes = FAMILY_SIZES.map((_, f) => {
  const a = (f / FAMILY_SIZES.length) * Math.PI * 2 + Math.sin(f * 3.7) * 0.35;
  const r = 6.6 + ((f * 5) % 3) * 1.1;
  const x = Math.cos(a) * r, z = Math.sin(a) * r;
  return new THREE.Vector3(x, height(x, z), z);
});
const people = [];
FAMILY_SIZES.forEach((size, f) => {
  for (let m = 0; m < size; m++) {
    const leave = FIRST_LEAVE + f * LEAVE_GAP + m * 0.18 + Math.sin(f * 7 + m) * 0.3;
    const dur = 6.5 + (homes[f].length() - 6.6) * 0.5 + Math.sin(f * 3 + m * 2) * 0.6;
    people.push({ f, m, leave, dur, idx: 0, color: WARM[(f + m) % WARM.length], pos: new THREE.Vector3(), side: (m % 2 ? 1 : -1) * (0.6 + (m % 3) * 0.35) });
  }
});
const P = people.length;
// 먼저 도착하는 사람부터 나선의 안쪽 자리를 차지함
[...people].sort((a, b) => a.leave + a.dur - (b.leave + b.dur)).forEach((p, n) => { p.idx = n; });
const spot = (n) => {
  const r = SPIRAL_C * Math.sqrt(n + 0.6), a = n * GOLDEN;
  return new THREE.Vector3(Math.cos(a) * r, 0.06, Math.sin(a) * r);
};
people.forEach((p) => { p.target = spot(p.idx); });
// 다 모인 뒤 올라앉을 둥근 지붕(반구) 위의 자리: 같은 황금각, 먼저 온 사람이 꼭대기
const DOME_R = 1.7;
people.forEach((p) => {
  const h = 1 - (p.idx + 0.5) / P, r = Math.sqrt(1 - h * h), ang = p.idx * GOLDEN;
  p.dome = new THREE.Vector3(Math.cos(ang) * r * DOME_R, h * DOME_R + 0.05, Math.sin(ang) * r * DOME_R);
});
const byIdx = [];
people.forEach((p) => { byIdx[p.idx] = p; });
// 황금각 나선의 이웃(13번째, 21번째)끼리 잇는 가는 선 → 나선의 무늬가 드러남
const pairs = [];
for (let n = 0; n < P; n++) for (const k of [13, 21]) if (n + k < P) pairs.push([n, n + k]);
const lPos = new Float32Array(pairs.length * 6), lCol = new Float32Array(pairs.length * 6);
const latticeGeo = new THREE.BufferGeometry();
latticeGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
latticeGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
const lattice = new THREE.LineSegments(latticeGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lattice.frustumCulled = false;

const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const cores = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 14, 10), coreMat, P);
people.forEach((p, i) => cores.setColorAt(i, p.color));
cores.instanceColor.needsUpdate = true;
cores.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(cores);

const gPos = new Float32Array(P * 3), gCol = new Float32Array(P * 3);
const glowGeo = new THREE.BufferGeometry();
glowGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
glowGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
const glows = new THREE.Points(glowGeo, new THREE.PointsMaterial({ size: 0.7, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
glows.frustumCulled = false;
scene.add(glows);

// 집의 불빛 (식구가 다 떠나면 꺼져 감)
const hPos = new Float32Array(homes.length * 3), hCol = new Float32Array(homes.length * 3);
homes.forEach((h, f) => hPos.set([h.x, h.y + 0.05, h.z], f * 3));
const homeGeo = new THREE.BufferGeometry();
homeGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
homeGeo.setAttribute('color', new THREE.BufferAttribute(hCol, 3));
scene.add(new THREE.Points(homeGeo, new THREE.PointsMaterial({ size: 1.8, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));

// 지나간 길에 남는 희미한 불빛
const TRAIL = 9000;
const trPos = new Float32Array(TRAIL * 3), trCol = new Float32Array(TRAIL * 3), trBase = new Float32Array(TRAIL * 3), trLife = new Float32Array(TRAIL);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 3));
const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ size: 0.07, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
trail.frustumCulled = false;
scene.add(trail);
let trNext = 0;

// 한가운데의 온기
const hearth = new THREE.PointLight(0xffb36b, 0, 0, 1.4);
hearth.position.set(0, 0.6, 0);
scene.add(hearth);
scene.add(lattice);
// 둥근 지붕 안쪽의 따뜻한 빛
const lantern = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffa860, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
lantern.position.set(0, 0.8, 0);
lantern.scale.setScalar(3.4);
scene.add(lantern);

// 다 모인 뒤 피어오르는 작은 불티
const EMB = 260;
const ePos = new Float32Array(EMB * 3), eVel = new Float32Array(EMB * 3), eCol = new Float32Array(EMB * 3), eLife = new Float32Array(EMB);
const emberGeo = new THREE.BufferGeometry();
emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
emberGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ size: 0.06, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
embers.frustumCulled = false;
scene.add(embers);
let eNext = 0;

// ---------- 상태 ----------
let t = 0, allAt = Infinity, waveAt = -99;
function reset() {
  t = 0; allAt = Infinity; waveAt = -99;
  people.forEach((p, i) => {
    p.leave = FIRST_LEAVE + p.f * LEAVE_GAP + p.m * 0.18 + Math.sin(p.f * 7 + p.m) * 0.3;
    p.arrived = false;
    p.arrivedAt = undefined;
  });
  trLife.fill(0); trCol.fill(0); eLife.fill(0); eCol.fill(0);
}
reset();

stage.onClick(() => {
  if (allAt === Infinity) {
    // 아직 집에 있는 식구들이 서둘러 출발
    people.forEach((p) => { if (p.leave > t) p.leave = t + Math.random() * 1.2; });
  } else {
    waveAt = t; // 다 모인 뒤엔 온기의 물결
  }
});
stage.onRestart(() => {
  reset();
  camera.position.set(0.4, 8.6, 9.6);
  controls.target.set(0, 0, 0);
});

const mouse = new THREE.Vector3();
const dummy = new THREE.Object3D();
const a = new THREE.Vector3(), b = new THREE.Vector3(), ctl = new THREE.Vector3();
const c = new THREE.Color();
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

stage.run((dt) => {
  t += dt;
  const hasMouse = stage.pointerOnPlane(mouse) !== null;
  let arrivedCount = 0;

  people.forEach((p, i) => {
    const home = homes[p.f];
    const k = THREE.MathUtils.clamp((t - p.leave) / p.dur, 0, 1);
    if (k <= 0) {
      // 집에서 기다리는 중: 제자리에서 천천히 맴돎
      const ang = t * 0.8 + p.m * 1.3;
      p.pos.set(home.x + Math.cos(ang) * 0.22, home.y + 0.08, home.z + Math.sin(ang) * 0.22);
    } else {
      // 길: 집 → (옆으로 휘는 길) → 자기 자리
      const e = ease(k);
      a.copy(home);
      b.copy(p.target);
      ctl.copy(a).lerp(b, 0.5);
      ctl.x += -(b.z - a.z) * 0.18 * p.side;
      ctl.z += (b.x - a.x) * 0.18 * p.side;
      const u = 1 - e;
      p.pos.set(u * u * a.x + 2 * u * e * ctl.x + e * e * b.x, 0, u * u * a.z + 2 * u * e * ctl.z + e * e * b.z);
      p.pos.y = height(p.pos.x, p.pos.z) + 0.08 + Math.sin(k * Math.PI) * 0.25;
      if (k < 1 && Math.random() < 0.9) {
        const s = trNext; trNext = (trNext + 1) % TRAIL;
        trPos.set([p.pos.x, height(p.pos.x, p.pos.z) + 0.02, p.pos.z], s * 3);
        trBase.set([p.color.r, p.color.g, p.color.b], s * 3);
        trLife[s] = 5;
      }
    }
    if (k >= 1 && !p.arrived) p.arrivedAt = t;
    p.arrived = k >= 1;
    if (p.arrived) arrivedCount++;
  });
  if (arrivedCount === P && allAt === Infinity) allAt = t;

  const gathered = allAt === Infinity ? 0 : THREE.MathUtils.smoothstep(t - allAt, 0, 3);
  const warmth = arrivedCount / P;

  // 다 모인 뒤: 원판이 천천히 돌고, 나선의 팔을 따라 온기가 번짐
  const spin = gathered * 0.12;
  const domeK = allAt === Infinity ? 0 : THREE.MathUtils.smoothstep(t - allAt, 1.5, 6);
  const domeEase = domeK * domeK * (3 - 2 * domeK);
  people.forEach((p, i) => {
    if (p.arrived) {
      const r = Math.hypot(p.target.x, p.target.z), ang = Math.atan2(p.target.z, p.target.x) + (allAt === Infinity ? 0 : (t - allAt) * spin);
      p.pos.set(Math.cos(ang) * r, 0.06 + gathered * (0.04 + Math.sin(t * 1.4 - r * 3) * 0.03), Math.sin(ang) * r);
      if (domeEase > 0) {
        const rot = allAt === Infinity ? 0 : (t - allAt) * spin;
        a.copy(p.dome).applyAxisAngle(THREE.Object3D.DEFAULT_UP, rot);
        a.y += Math.sin(t * 1.2 + p.idx * 0.3) * 0.03;
        p.pos.lerp(a, domeEase);
      }
    }
    let glow = p.arrived ? 0.6 : 0.85;
    if (gathered > 0) {
      const arm = 0.5 + 0.5 * Math.sin(((p.idx % 21) / 21) * Math.PI * 2 + Math.sqrt(p.idx) * 0.9 - t * 1.6);
      glow += arm * 0.45 * gathered;
      const wa = t - waveAt;
      if (wa < 2.5) glow += Math.exp(-Math.pow((p.idx / P * 2.2 - wa * 1.2) * 3, 2)) * 0.9;
    }
    if (hasMouse && p.pos.distanceTo(mouse) < 1.1) glow += (1 - p.pos.distanceTo(mouse) / 1.1) * 0.6;
    dummy.position.copy(p.pos);
    dummy.scale.setScalar(1 + (p.arrived ? 0 : 0.2));
    dummy.updateMatrix();
    cores.setMatrixAt(i, dummy.matrix);
    gPos.set([p.pos.x, p.pos.y, p.pos.z], i * 3);
    if (p.arrivedAt !== undefined) glow += Math.exp(-(t - p.arrivedAt) * 2.5) * 1.2; // 도착의 반가움
    c.copy(p.color).multiplyScalar(glow * 0.8);
    gCol.set([c.r, c.g, c.b], i * 3);

    if (gathered > 0.5 && Math.random() < dt * 0.35) {
      const s = eNext; eNext = (eNext + 1) % EMB;
      ePos.set([p.pos.x, p.pos.y, p.pos.z], s * 3);
      eVel.set([(Math.random() - 0.5) * 0.15, 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.15], s * 3);
      eLife[s] = 4;
      eCol.set([p.color.r, p.color.g, p.color.b], s * 3);
    }
  });
  cores.instanceMatrix.needsUpdate = true;

  // 나선 무늬의 선
  pairs.forEach(([i, j], k) => {
    const A = byIdx[i].pos, B = byIdx[j].pos;
    lPos.set([A.x, A.y, A.z, B.x, B.y, B.z], k * 6);
    const pulse = 0.5 + 0.5 * Math.sin(((i % 21) / 21) * Math.PI * 2 + Math.sqrt(i) * 0.9 - t * 1.6);
    const v = domeEase * (0.12 + pulse * 0.18);
    lCol.set([v, v * 0.62, v * 0.32, v, v * 0.62, v * 0.32], k * 6);
  });
  latticeGeo.attributes.position.needsUpdate = true;
  latticeGeo.attributes.color.needsUpdate = true;
  lantern.material.opacity = domeEase * (0.35 + Math.sin(t * 1.1) * 0.05);
  glowGeo.attributes.position.needsUpdate = true;
  glowGeo.attributes.color.needsUpdate = true;

  // 집의 불빛: 식구가 떠날수록 어두워짐
  homes.forEach((h, f) => {
    const left = people.filter((p) => p.f === f && t < p.leave).length / FAMILY_SIZES[f];
    c.copy(WARM[f % WARM.length]).multiplyScalar(0.06 + left * 0.6);
    hCol.set([c.r, c.g, c.b], f * 3);
  });
  homeGeo.attributes.color.needsUpdate = true;

  // 길에 남은 불빛
  for (let s = 0; s < TRAIL; s++) {
    if (trLife[s] <= 0) continue;
    trLife[s] -= dt;
    const f = Math.pow(Math.max(trLife[s] / 5, 0), 1.5) * 0.75;
    trCol[s * 3] = trBase[s * 3] * f; trCol[s * 3 + 1] = trBase[s * 3 + 1] * f; trCol[s * 3 + 2] = trBase[s * 3 + 2] * f;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;

  // 불티
  for (let s = 0; s < EMB; s++) {
    if (eLife[s] <= 0) continue;
    eLife[s] -= dt;
    ePos[s * 3] += (eVel[s * 3] + Math.sin(t + s) * 0.05) * dt;
    ePos[s * 3 + 1] += eVel[s * 3 + 1] * dt;
    ePos[s * 3 + 2] += eVel[s * 3 + 2] * dt;
    const f = Math.min(eLife[s] / 4, 1) * Math.min((4 - eLife[s]) * 2, 1) * 0.5;
    const ci = s * 3;
    c.setRGB(1, 0.7, 0.4).multiplyScalar(f);
    eCol[ci] = c.r; eCol[ci + 1] = c.g; eCol[ci + 2] = c.b;
  }
  emberGeo.attributes.position.needsUpdate = true;
  emberGeo.attributes.color.needsUpdate = true;

  // 땅: 가운데부터 온기가 번짐
  for (let k = 0; k < GRID * GRID; k++) {
    const d = tDist[k];
    const fade = Math.max(0, 1 - d / 13);
    const w = warmth * Math.exp(-d * d * 0.07) * (0.6 + 0.4 * gathered);
    tCol[k * 3] = (0.12 + w * 0.55) * fade;
    tCol[k * 3 + 1] = (0.14 + w * 0.3) * fade;
    tCol[k * 3 + 2] = (0.24 + w * 0.05) * fade;
  }
  terrainGeo.attributes.color.needsUpdate = true;

  hearth.intensity = warmth * 6 + gathered * 4 + domeEase * 6;
  hearth.position.y = 0.6 + domeEase * 0.4;
  if (bloomPass) bloomPass.strength = 0.5 + gathered * 0.15;
  controls.autoRotate = gathered > 0.5;
  controls.autoRotateSpeed = 0.3;
});
