// 10월
// 알고리즘: 보이드(Boids) 군집 — 분리·정렬·응집 세 규칙 + 공간 격자로 이웃 찾기.
//          처음엔 여섯 무리가 각자 떨어진 곳에서 따로 놀다가, 다른 무리와의 정렬·응집 가중치가 점점 커지며 섞이고,
//          마지막엔 하나의 공동 궤도(물결치는 고리)를 함께 돎.
import * as THREE from 'three';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({
  cameraPos: [0, 1.6, 7.6],
  background: 0x030809,
  bloom: { strength: 0.35, radius: 0.5, threshold: 0.75 },
  minDistance: 3,
  maxDistance: 16,
});
const { scene, camera, controls, composer } = stage;
controls.target.set(0, 0.2, 0);
const after = new AfterimagePass(0.7); // 지나간 자리에 남는 짧은 꼬리
composer.insertPass(after, 1);
addStarfield(scene, { count: 450, opacity: 0.3 });
scene.add(new THREE.HemisphereLight(0xffffff, 0x0a1a1a, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 1.4);
key.position.set(3, 5, 4);
scene.add(key);

// ---------- 설정값 ----------
const COLORS = ['#43d9c4', '#ff9a8a', '#ffd25e', '#a58bff', '#7cc8ff', '#9ef09a'].map((h) => new THREE.Color(h));
const G = COLORS.length, PER = 200, N = G * PER;
const SEP_R = 0.17, VIEW_R = 0.55;
const W_SEP = 2.4, W_ALIGN = 1.1, W_COH = 0.8;
const MIX_FROM = 5, MIX_TO = 14;          // 다른 무리와 어울리기 시작·완전히 어울리는 시각
const RING_FROM = 11, RING_TO = 19;       // 함께 도는 고리를 이루기 시작·끝나는 시각
const RING_R = 1.9;

// ---------- 모양 ----------
const shape = new THREE.ConeGeometry(0.028, 0.11, 5);
shape.rotateX(Math.PI / 2); // 뾰족한 끝이 +Z를 향하게
const mat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.1, emissive: 0x000000 });
const mesh = new THREE.InstancedMesh(shape, mat, N);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
for (let i = 0; i < N; i++) mesh.setColorAt(i, COLORS[(i / PER) | 0]);
mesh.instanceColor.needsUpdate = true;
mesh.frustumCulled = false;
scene.add(mesh);

// ---------- 상태 ----------
const pos = new Float32Array(N * 3);
const vel = new Float32Array(N * 3);
const home = COLORS.map((_, g) => {
  const a = (g / G) * Math.PI * 2 + 0.4;
  return new THREE.Vector3(Math.cos(a) * 3.6, Math.sin(g * 1.9) * 1.1, Math.sin(a) * 2.6);
});
let t = 0, scatterAt = -99;

function reset() {
  t = 0; scatterAt = -99;
  const d = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    const g = (i / PER) | 0;
    d.randomDirection().multiplyScalar(Math.random() * 0.6).add(home[g]);
    pos.set([d.x, d.y, d.z], i * 3);
    d.randomDirection().multiplyScalar(0.6);
    vel.set([d.x, d.y, d.z], i * 3);
  }
}
reset();

// 클릭 = 한바탕 흩어졌다가 다시 모임
const centroid = new THREE.Vector3();
stage.onClick(() => {
  scatterAt = t;
  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    const dx = pos[ix] - centroid.x, dy = pos[ix + 1] - centroid.y, dz = pos[ix + 2] - centroid.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    const k = 1.6 + Math.random() * 1.2;
    vel[ix] += (dx / d) * k; vel[ix + 1] += (dy / d) * k + 0.4; vel[ix + 2] += (dz / d) * k;
  }
});
stage.onRestart(() => {
  reset();
  camera.position.set(0, 1.6, 7.6);
  controls.target.set(0, 0.2, 0);
});

// ---------- 공간 격자 (이웃 찾기) ----------
const CELL = VIEW_R, GN = 28, GH = GN / 2;
const cellHead = new Int32Array(GN * GN * GN);
const nextIdx = new Int32Array(N);
const cellOf = (x, y, z) => {
  const i = Math.floor(x / CELL) + GH, j = Math.floor(y / CELL) + GH, k = Math.floor(z / CELL) + GH;
  return i < 0 || j < 0 || k < 0 || i >= GN || j >= GN || k >= GN ? -1 : (i * GN + j) * GN + k;
};

const mouse = new THREE.Vector3();
const dummy = new THREE.Object3D();
const dir = new THREE.Vector3();
const FWD = new THREE.Vector3(0, 0, 1);
const target = new THREE.Vector3();

stage.run((dt) => {
  t += dt;
  const mix = THREE.MathUtils.smoothstep(t, MIX_FROM, MIX_TO);
  const ring = THREE.MathUtils.smoothstep(t, RING_FROM, RING_TO);
  const regroup = Math.min((t - scatterAt) / 2.5, 1); // 흩어진 직후엔 뭉치는 힘이 잠시 약해짐
  const hasMouse = stage.pointerOnPlane(mouse) !== null;
  const maxSp = 1.05 + 0.75 * ring, minSp = 0.45;

  // 격자 채우기 + 전체 중심
  cellHead.fill(-1);
  centroid.set(0, 0, 0);
  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    centroid.x += pos[ix]; centroid.y += pos[ix + 1]; centroid.z += pos[ix + 2];
    const c = cellOf(pos[ix], pos[ix + 1], pos[ix + 2]);
    if (c >= 0) { nextIdx[i] = cellHead[c]; cellHead[c] = i; }
  }
  centroid.divideScalar(N);

  // 고리의 중심은 들뜬 듯 위아래로 천천히 오르내림
  const cy = 0.2 + Math.sin(t * 0.7) * 0.35 * ring;

  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    const g = (i / PER) | 0;
    const x = pos[ix], y = pos[ix + 1], z = pos[ix + 2];
    let sx = 0, sy = 0, sz = 0, ax = 0, ay = 0, az = 0, cx = 0, cy2 = 0, cz = 0, wa = 0;

    const ci = Math.floor(x / CELL) + GH, cj = Math.floor(y / CELL) + GH, ck = Math.floor(z / CELL) + GH;
    for (let a = ci - 1; a <= ci + 1; a++) {
      if (a < 0 || a >= GN) continue;
      for (let b = cj - 1; b <= cj + 1; b++) {
        if (b < 0 || b >= GN) continue;
        for (let c = ck - 1; c <= ck + 1; c++) {
          if (c < 0 || c >= GN) continue;
          for (let j = cellHead[(a * GN + b) * GN + c]; j !== -1; j = nextIdx[j]) {
            if (j === i) continue;
            const jx = j * 3;
            const dx = pos[jx] - x, dy = pos[jx + 1] - y, dz = pos[jx + 2] - z;
            const d2 = dx * dx + dy * dy + dz * dz;
            if (d2 > VIEW_R * VIEW_R) continue;
            const d = Math.sqrt(d2) + 1e-5;
            if (d < SEP_R) { const k = (SEP_R - d) / (SEP_R * d); sx -= dx * k; sy -= dy * k; sz -= dz * k; }
            const w = ((j / PER) | 0) === g ? 1 : mix; // 다른 무리는 점점 같은 편이 됨
            ax += vel[jx] * w; ay += vel[jx + 1] * w; az += vel[jx + 2] * w;
            cx += dx * w; cy2 += dy * w; cz += dz * w;
            wa += w;
          }
        }
      }
    }

    let fx = sx * W_SEP, fy = sy * W_SEP, fz = sz * W_SEP;
    if (wa > 0) {
      fx += (ax / wa - vel[ix]) * W_ALIGN; fy += (ay / wa - vel[ix + 1]) * W_ALIGN; fz += (az / wa - vel[ix + 2]) * W_ALIGN;
      const ck2 = W_COH * regroup;
      fx += (cx / wa) * ck2; fy += (cy2 / wa) * ck2; fz += (cz / wa) * ck2;
    }

    // 처음엔 제자리(각자의 동네)를 맴돌고, 점점 가운데로 모임
    target.copy(home[g]).multiplyScalar(1 - mix);
    target.x += Math.cos(t * 0.5 + g) * 0.6 * (1 - mix);
    target.z += Math.sin(t * 0.45 + g * 2) * 0.6 * (1 - mix);
    const pull = 0.55 * (1 - ring);
    fx += (target.x - x) * pull; fy += (target.y - y) * pull; fz += (target.z - z) * pull;

    // 함께 도는 고리: 같은 방향으로 돌며 위아래로 물결침
    if (ring > 0) {
      const r = Math.hypot(x, z) + 1e-5;
      const ang = Math.atan2(z, x);
      const wantY = cy + Math.sin(ang * 3 + t * 1.2) * 0.45;
      fx += (-z / r * 1.3 + (RING_R - r) * x / r * 1.6) * ring;
      fz += (x / r * 1.3 + (RING_R - r) * z / r * 1.6) * ring;
      fy += (wantY - y) * 1.8 * ring;
    }

    // 마우스: 궁금한 듯 살짝 다가옴
    if (hasMouse) {
      const dx = mouse.x - x, dy = mouse.y - y, dz = mouse.z - z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 2 && d > 0.25) { const k = (1 - d / 2) * 1.6 / d; fx += dx * k; fy += dy * k; fz += dz * k; }
    }

    vel[ix] += fx * dt; vel[ix + 1] += fy * dt; vel[ix + 2] += fz * dt;
    const sp = Math.hypot(vel[ix], vel[ix + 1], vel[ix + 2]) + 1e-6;
    const ms = t - scatterAt < 1 ? maxSp * 2.2 : maxSp;
    const clamp = sp > ms ? ms / sp : sp < minSp ? minSp / sp : 1;
    vel[ix] *= clamp; vel[ix + 1] *= clamp; vel[ix + 2] *= clamp;
  }

  for (let i = 0; i < N; i++) {
    const ix = i * 3;
    pos[ix] += vel[ix] * dt; pos[ix + 1] += vel[ix + 1] * dt; pos[ix + 2] += vel[ix + 2] * dt;
    dummy.position.set(pos[ix], pos[ix + 1], pos[ix + 2]);
    dir.set(vel[ix], vel[ix + 1], vel[ix + 2]).normalize();
    dummy.quaternion.setFromUnitVectors(FWD, dir);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  // 어울릴수록 살짝 밝아짐
  mat.emissiveIntensity = 1;
  mat.emissive.setScalar(0.12 * ring);
});
