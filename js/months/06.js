// 6월 — 각자의 각도
// 알고리즘: 1만 5천 개 입자가 ABC 흐름장(발산이 없는 혼돈 흐름)을 관성 있게 따라 흐름.
//          다섯 갈래(색)는 저마다 천천히 바뀌는 고집 방향을 가지고, 닫힌 막 안에서 압력이 커질수록 빨라지고 좁아짐.
//          공간 격자로 서로 반대로 흐르는 곳(마찰)을 찾아 그 입자들을 달아오르게 함.
//          막에 틈이 열리면 일부는 빠져나가고, 남은 흐름은 후반에 갈수록 소용돌이가 잦아들어
//          저마다 살짝 기운 궤도로 같은 방향을 함께 돎(늦게서야 통하기 시작함).
import * as THREE from 'three';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { createStage, addStarfield } from '../stage.js';
import { useSound, hz } from '../sound.js';

// 소리: 다섯 갈래가 서로 어긋난 음으로 부딪치고 마찰이 지글거리다가, 틈이 열린 뒤 늦게서야 한 화음으로 맞춰짐
const CLASH = ['C4', 'C#4', 'D4', 'Eb4', 'E4'].map(hz);
const TUNED = ['Eb3', 'Bb3', 'D4', 'G4', 'F4'].map(hz);
const snd = useSound((A) => {
  const voices = A.pad({ freqs: CLASH, type: 'triangle', gain: 0.02, cutoff: 600, detune: 14, rev: 0.5 });
  const rub = A.bed({ type: 'bandpass', freq: 2600, Q: 1.5, gain: 0 });
  let tuned = false;
  return {
    tick(dt, s) {
      voices.cutoff(500 + s.build * 1300 + s.harmony * 600, 0.4);
      voices.gain(0.03 + s.build * 0.03 - s.relief * 0.012 + s.harmony * 0.03, 0.6);
      voices.detune(14 * (1 - s.harmony) + 2, 0.5);
      rub.gain(Math.min(s.heat * 0.7, 0.07), 0.15);
      rub.freq(1800 + s.heat * 6000, 0.15);
      if (s.heat > 0.02 && Math.random() < s.heat * 3 * dt * 60 && A.every('crack', 0.03)) {
        A.noise({ type: 'highpass', freq: 4000 + Math.random() * 3000, gain: 0.015 + s.heat * 0.1, attack: 0.001, decay: 0.05, pan: Math.random() * 1.6 - 0.8, rev: 0.1 });
      }
      if (!tuned && s.harmony > 0.02) { tuned = true; voices.freqs(TUNED, 3); }
      if (tuned && s.harmony > 0.97 && !settled) { settled = true; TUNED.forEach((f, i) => A.tone(f * 2, { gain: 0.02, attack: 0.05, decay: 2.5, when: i * 0.12, pan: (i - 2) * 0.3, rev: 0.8 })); }
    },
    open() {
      A.noise({ type: 'bandpass', freq: 5000, sweepTo: 180, Q: 0.7, gain: 0.16, attack: 0.01, decay: 1.6, rev: 0.6 });
      A.tone(110, { gain: 0.12, attack: 0.01, decay: 1.2, glideTo: 55 });
    },
    reset() { tuned = settled = false; voices.freqs(CLASH, 0.3); },
  };
});
let settled = false;
let heatSum = 0, heatN = 0;

const BLOOM_BASE = 0.4;
const stage = createStage({
  cameraPos: [0.4, 0.5, 6.6],
  background: 0x040308,
  bloom: { strength: BLOOM_BASE, radius: 0.5, threshold: 0.55 },
  minDistance: 3,
  maxDistance: 16,
});
const { scene, camera, controls, composer, bloomPass } = stage;
const after = new AfterimagePass(0.86); // 지나간 자리가 잠깐 남는 잔상
composer.insertPass(after, 1);
addStarfield(scene, { count: 400, opacity: 0.25 });

// ---------- 설정값 ----------
const G = 5, PER = 3000, N = G * PER;
const R_START = 2.5, R_TIGHT = 1.75;   // 막의 반지름: 압력이 커지며 좁아짐
const BUILD = 15;                       // 압력이 최고조에 이르는 시간(초)
const AUTO_OPEN = 17;                   // 클릭하지 않으면 저절로 틈이 열리는 시각
const ESCAPE_R = 9;                     // 이만큼 멀어지면 사라짐 (다시 돌아오지 않음)
const LEAVE = 45;                       // 틈으로 빠져나가는 입자 비율(%)
const HARMONY_FROM = 5, HARMONY_TO = 15; // 열린 뒤 남은 흐름이 한 방향으로 맞춰지기 시작·끝나는 시간(초)
const COLORS = ['#9d8cff', '#5f9dff', '#ff7fa8', '#5fe0c0', '#ffcf6a'].map((h) => new THREE.Color(h));
const HOT = new THREE.Color('#fff0dc'), RED = new THREE.Color('#ff4a32');

// ---------- 입자 ----------
const pos = new Float32Array(N * 3);
const vel = new Float32Array(N * 3);
const heat = new Float32Array(N);
const gone = new Uint8Array(N);
const col = new Float32Array(N * 3);
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}
const points = new THREE.Points(geo, new THREE.PointsMaterial({
  size: 0.026, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
points.frustumCulled = false;
scene.add(points);

// ---------- 막 ----------
const memGeo = new THREE.IcosahedronGeometry(1, 6);
const memBase = memGeo.attributes.position.array.slice();
const memCol = new Float32Array(memBase.length);
memGeo.setAttribute('color', new THREE.BufferAttribute(memCol, 3));
const membrane = new THREE.Mesh(memGeo, new THREE.MeshBasicMaterial({ wireframe: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
scene.add(membrane);

// ---------- 갈래의 고집 방향 (부드럽게 바뀜) ----------
const intent = COLORS.map(() => new THREE.Vector3());
const exitDir = COLORS.map(() => new THREE.Vector3());
const orbitAxis = COLORS.map((_, g) => new THREE.Vector3(Math.sin(g * 2.3) * 0.28, 1, Math.cos(g * 1.9) * 0.28).normalize());
const orbitR = COLORS.map((_, g) => 1.0 + g * 0.13);
const gOff = COLORS.map((_, g) => new THREE.Vector3(Math.sin(g * 2.1) * 3, Math.cos(g * 1.3) * 3, Math.sin(g * 0.7 + 1) * 3));
function updateIntent(t) {
  for (let g = 0; g < G; g++) {
    const th = Math.sin(t * 0.31 + g * 1.7) * Math.PI + g * 1.25;
    const ph = Math.sin(t * 0.23 + g * 2.3) * 0.9;
    intent[g].set(Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph));
  }
}

// ---------- 마찰을 찾는 공간 격자 ----------
const CELL = 0.32, GN = 22, GH = GN / 2;
const cCnt = new Float32Array(GN * GN * GN);
const cSx = new Float32Array(cCnt.length), cSy = new Float32Array(cCnt.length), cSz = new Float32Array(cCnt.length), cMag = new Float32Array(cCnt.length);
const cellOf = (x, y, z) => {
  const i = Math.floor(x / CELL) + GH, j = Math.floor(y / CELL) + GH, k = Math.floor(z / CELL) + GH;
  return i < 0 || j < 0 || k < 0 || i >= GN || j >= GN || k >= GN ? -1 : (i * GN + j) * GN + k;
};

// ---------- 상태 ----------
let t = 0, openAt = Infinity, dollyUntil = 0;
const openDir = new THREE.Vector3(1, 0, 0);
const tmp = new THREE.Vector3();

function spawn(i, rMax) {
  tmp.randomDirection().multiplyScalar(Math.cbrt(Math.random()) * rMax);
  pos[i * 3] = tmp.x; pos[i * 3 + 1] = tmp.y; pos[i * 3 + 2] = tmp.z;
  vel[i * 3] = vel[i * 3 + 1] = vel[i * 3 + 2] = 0;
  heat[i] = 0;
  gone[i] = 0;
}
function reset() {
  t = 0; openAt = Infinity; dollyUntil = 0;
  for (let i = 0; i < N; i++) spawn(i, R_START * 0.9);
  if (bloomPass) bloomPass.strength = BLOOM_BASE;
}
reset();

function open(dirVec) {
  if (openAt !== Infinity) return;
  openAt = t;
  snd.emit('open');
  dollyUntil = t + 4;
  openDir.copy(dirVec).normalize();
  // 저마다 조금씩 다른 각도로 빠져나감
  for (let g = 0; g < G; g++) {
    tmp.set(Math.sin(g * 2.4), Math.cos(g * 1.7), Math.sin(g * 3.1)).multiplyScalar(0.22);
    exitDir[g].copy(openDir).add(tmp).normalize();
  }
  // 틈 근처 입자가 한꺼번에 터져 나감
  for (let i = 0; i < N; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const r = Math.hypot(x, y, z) || 1;
    const facing = (x * openDir.x + y * openDir.y + z * openDir.z) / r;
    if (facing > 0.2) {
      const k = (facing - 0.2) * (r / R_TIGHT) * 4.5;
      vel[i * 3] += openDir.x * k; vel[i * 3 + 1] += openDir.y * k; vel[i * 3 + 2] += openDir.z * k;
    }
  }
}

stage.onClick(() => {
  // 클릭한 쪽으로 틈이 열림
  const p = stage.pointerOnPlane(new THREE.Vector3());
  if (p && p.lengthSq() > 0.01) open(p); else open(new THREE.Vector3(1, 0.1, 0.2));
});
stage.onRestart(() => {
  reset();
  snd.emit('reset');
  camera.position.set(0.4, 0.5, 6.6);
  controls.target.set(0, 0, 0);
});

const mouse = new THREE.Vector3();
const camDir = new THREE.Vector3();
const c = new THREE.Color();

stage.run((dt) => {
  t += dt;
  if (t >= AUTO_OPEN && openAt === Infinity) open(new THREE.Vector3(1, 0.15, 0.25));
  const opened = openAt !== Infinity;
  const relief = opened ? THREE.MathUtils.smoothstep(t - openAt, 0, 9) : 0;
  const build = THREE.MathUtils.smoothstep(t, 0, BUILD) * (1 - relief * 0.6);
  const R = THREE.MathUtils.lerp(R_START, R_TIGHT, build) + relief * 0.5;
  const speed = 1.0 + build * 1.05;
  const turb = 1.25 - relief * 0.75;               // 흐름장의 세기: 풀려도 완전히 사라지지 않음
  const harmony = opened ? THREE.MathUtils.smoothstep(t - openAt, HARMONY_FROM, HARMONY_TO) : 0;
  const holeCos = opened ? THREE.MathUtils.lerp(0.95, 0.55, Math.min((t - openAt) / 1.5, 1)) : 2;
  updateIntent(t);
  const hasMouse = stage.pointerOnPlane(mouse) !== null;
  camera.getWorldDirection(camDir);

  // 1) 격자에 속도 모으기
  cCnt.fill(0); cSx.fill(0); cSy.fill(0); cSz.fill(0); cMag.fill(0);
  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    const ci = cellOf(pos[ix], pos[ix + 1], pos[ix + 2]);
    if (ci < 0) continue;
    const vx = vel[ix], vy = vel[ix + 1], vz = vel[ix + 2];
    cCnt[ci]++; cSx[ci] += vx; cSy[ci] += vy; cSz[ci] += vz; cMag[ci] += Math.hypot(vx, vy, vz);
  }

  // 2) 입자 움직이기
  const steer = 1 - Math.exp(-2.6 * dt);
  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    if (gone[i]) { col[ix] = col[ix + 1] = col[ix + 2] = 0; continue; }
    const g = (i / PER) | 0;
    const x = pos[ix], y = pos[ix + 1], z = pos[ix + 2];

    // 흐름장 (ABC 흐름)
    const s = 1.55, w = t * 0.35;
    const ax = (x + gOff[g].x) * s, ay = (y + gOff[g].y) * s, az = (z + gOff[g].z) * s;
    const fx = Math.sin(az + w) + 0.7 * Math.cos(ay - w);
    const fy = 0.85 * Math.sin(ax + w) + Math.cos(az);
    const fz = 0.7 * Math.sin(ay - w) + 0.85 * Math.cos(ax);

    // 마찰: 주변이 서로 반대로 흐를수록 뜨거워짐
    const ci = cellOf(x, y, z);
    let conflict = 0;
    if (ci >= 0 && cCnt[ci] > 6) {
      conflict = 1 - Math.hypot(cSx[ci], cSy[ci], cSz[ci]) / (cMag[ci] + 1e-5);
      conflict *= Math.min(cCnt[ci] / 60, 1);
    }
    heat[i] += (conflict * (1 - relief * 0.7) * (1 - harmony) - heat[i]) * (1 - Math.exp(-4 * dt));

    // 원하는 속도: 흐름장 + 고집 + (열린 뒤) 출구 방향
    const it = intent[g];
    const stays = (i % 100) >= LEAVE;
    const tb = stays ? 1.2 * (1 - harmony * 0.85) : turb; // 남은 흐름의 소용돌이는 후반에 잦아듦
    let dx = fx * tb + it.x * 0.9, dy = fy * tb + it.y * 0.9, dz = fz * tb + it.z * 0.9;
    if (stays && harmony > 0) {
      // 후반: 남은 다섯 갈래가 저마다 살짝 기운 궤도로, 그러나 같은 방향으로 함께 돎
      const ax = orbitAxis[g];
      const along = x * ax.x + y * ax.y + z * ax.z;
      const px = x - ax.x * along, py = y - ax.y * along, pz = z - ax.z * along;
      const pr = Math.hypot(px, py, pz) || 1e-5;
      const tx = ax.y * pz - ax.z * py, ty = ax.z * px - ax.x * pz, tz = ax.x * py - ax.y * px;
      const tl = Math.hypot(tx, ty, tz) || 1e-5;
      const jit = ((i * 7919) % 997) / 997; // 입자마다 조금씩 다른 궤도 반지름과 속도 → 고리를 따라 고르게 퍼짐
      const rr = (orbitR[g] + (jit - 0.5) * 0.3 - pr) * 1.6 / pr;
      const ts = 1.5 * (0.7 + jit * 0.6);
      const ox = (tx / tl) * ts + px * rr - ax.x * along * 1.4;
      const oy = (ty / tl) * ts + py * rr - ax.y * along * 1.4;
      const oz = (tz / tl) * ts + pz * rr - ax.z * along * 1.4;
      const hm = harmony * 0.95;
      dx = dx * (1 - hm) + ox * hm; dy = dy * (1 - hm) + oy * hm; dz = dz * (1 - hm) + oz * hm;
    }
    if (opened && !stays) { // 열리면 일부는 틈으로 빠져나감
      const e = exitDir[g], a = relief * 0.8;
      dx = dx * (1 - a) + e.x * 2.2 * a; dy = dy * (1 - a) + e.y * 2.2 * a; dz = dz * (1 - a) + e.z * 2.2 * a;
    }
    const sp = speed * (1 + heat[i] * 0.35);
    vel[ix] += (dx * sp - vel[ix]) * steer;
    vel[ix + 1] += (dy * sp - vel[ix + 1]) * steer;
    vel[ix + 2] += (dz * sp - vel[ix + 2]) * steer;

    // 막의 압력 (틈 쪽은 열려 있음)
    const r = Math.hypot(x, y, z) || 1e-5;
    const facing = (x * openDir.x + y * openDir.y + z * openDir.z) / r;
    if (r > R && (facing < holeCos || stays)) {
      const k = (r - R) * 48 * dt / r;
      vel[ix] -= x * k; vel[ix + 1] -= y * k; vel[ix + 2] -= z * k;
    }

    // 마우스: 둘레를 휘젓는 소용돌이
    if (hasMouse) {
      const mx = x - mouse.x, my = y - mouse.y, mz = z - mouse.z;
      const md = Math.hypot(mx, my, mz);
      if (md < 1.1 && md > 1e-4) {
        const k = (1 - md / 1.1) * 9 * dt / md;
        vel[ix] += (camDir.y * mz - camDir.z * my) * k;
        vel[ix + 1] += (camDir.z * mx - camDir.x * mz) * k;
        vel[ix + 2] += (camDir.x * my - camDir.y * mx) * k;
      }
    }

    pos[ix] += vel[ix] * dt; pos[ix + 1] += vel[ix + 1] * dt; pos[ix + 2] += vel[ix + 2] * dt;
    if (r > ESCAPE_R) gone[i] = 1;

    // 색: 제 빛깔 → 마찰이 클수록 붉게, 아주 크면 하얗게
    const h = heat[i];
    if (!gone[i]) { heatSum += h; heatN++; }
    c.copy(COLORS[g]).multiplyScalar(gone[i] ? 0 : 0.5 + 0.2 * relief + 0.35 * harmony);
    if (h > 0.1) c.lerp(RED, Math.min((h - 0.1) * 2, 1) * 0.6);
    if (h > 0.5) c.lerp(HOT, Math.min((h - 0.5) * 2, 1) * 0.4);
    col[ix] = c.r; col[ix + 1] = c.g; col[ix + 2] = c.b;
  }
  snd.tick(dt, { build, relief, harmony, heat: heatN ? heatSum / heatN : 0 });
  heatSum = heatN = 0;
  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;

  // 막: 압력에 따라 꿈틀거리고, 열린 틈은 비어 보임
  const mp = memGeo.attributes.position.array;
  for (let v = 0; v < memBase.length; v += 3) {
    const bx = memBase[v], by = memBase[v + 1], bz = memBase[v + 2];
    const wob = 1 + (Math.sin(bx * 5 + t * 2.2) * Math.sin(by * 6 - t * 1.7) * Math.sin(bz * 4 + t * 2.6)) * 0.05 * (0.4 + build);
    mp[v] = bx * R * wob; mp[v + 1] = by * R * wob; mp[v + 2] = bz * R * wob;
    const f = bx * openDir.x + by * openDir.y + bz * openDir.z;
    const hole = opened ? THREE.MathUtils.smoothstep(f, holeCos - 0.15, holeCos) : 0;
    const a = (0.01 + build * 0.02) * (1 - hole) * (1 - relief * 0.4) * (1 - harmony * 0.85);
    memCol[v] = 0.75 * a; memCol[v + 1] = 0.7 * a; memCol[v + 2] = a;
  }
  memGeo.attributes.position.needsUpdate = true;
  memGeo.attributes.color.needsUpdate = true;

  // 잔상과 빛 번짐: 압력이 클수록 강해지고, 열리는 순간 한 번 크게
  after.uniforms.damp.value = 0.72 + build * 0.1;
  if (bloomPass) {
    const pop = opened ? Math.exp(-(t - openAt) * 2) * 0.35 : 0;
    bloomPass.strength = BLOOM_BASE + build * 0.15 + pop;
  }

  // 열린 뒤 카메라가 물러나 빠져나가는 흐름을 보여 줌
  if (opened && t < dollyUntil) {
    const dist = camera.position.distanceTo(controls.target);
    const next = THREE.MathUtils.lerp(dist, 9.5, 1 - Math.exp(-0.9 * dt));
    tmp.copy(camera.position).sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(tmp, next);
  }
});
