// 6월 — 각자의 각도
// 알고리즘: ABC 흐름장(발산이 없는 혼돈 흐름) 위에서 다섯 갈래의 선 묶음이 각자 고집하는 방향으로 움직임.
//          방향은 엉켜 있는 동안 불쑥불쑥 꺾이고, 갈래끼리 마주치면 서로 막혀 멈칫·떨림.
//          시간이 지나며 흐름장의 진폭이 줄고 방향이 한쪽으로 모여 땋아지지만, 저마다의 각도는 조금씩 남음.
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({
  cameraPos: [0.3, 0.9, 7.4],
  background: 0x06050b,
  bloom: { strength: 0.4, radius: 0.5, threshold: 0.7 },
  minDistance: 3,
  maxDistance: 15,
});
const { scene, camera, controls } = stage;
addStarfield(scene, { count: 500, opacity: 0.3 });
scene.add(new THREE.AmbientLight(0xffffff, 0.5));
const key = new THREE.DirectionalLight(0xffffff, 1.5);
key.position.set(2, 3, 4);
scene.add(key);

// ---------- 설정값 ----------
const GROUPS = 5;
const PER = 30;            // 갈래마다 선 개수
const HIST = 85;           // 선 하나의 길이(점 개수)
const BOUND = 2.2;         // 엉켜 있을 때 머무는 공간
const ORDER_START = 7, ORDER_END = 30, ORDER_MAX = 0.8; // 정렬 시작·끝 시각, 최대 정렬 정도
const LANE_R = 0.5, LANE_FREQ = 1.1, SPAN = 4.2;
const COLORS = ['#9d8cff', '#6fa8ff', '#ff8fb0', '#7fe0c8', '#ffd27a'].map((h) => new THREE.Color(h));
const MUD = new THREE.Color('#57525f'), HEAT = new THREE.Color('#ff6b5a');

// ---------- 선 데이터 ----------
const T = GROUPS * PER;
const head = Array.from({ length: T }, () => new THREE.Vector3());
const hist = new Float32Array(T * HIST * 3);
const group = new Uint8Array(T);
const laneOff = new Float32Array(T * 2);
for (let i = 0; i < T; i++) group[i] = Math.floor(i / PER);

const SEG = T * (HIST - 1);
const lp = new Float32Array(SEG * 6);
const lc = new Float32Array(SEG * 6);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
lineGeo.setAttribute('color', new THREE.BufferAttribute(lc, 3).setUsage(THREE.DynamicDrawUsage));
const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lines.frustumCulled = false;
scene.add(lines);

// 갈래마다 앞장선 선의 머리: 자기가 향한 각도를 가리키는 뾰족한 도형
const tipGeo = new THREE.OctahedronGeometry(0.075, 0);
tipGeo.scale(1, 1, 2.4);
const tips = COLORS.map((c) => {
  const m = new THREE.Mesh(tipGeo, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.2, roughness: 0.4, flatShading: true }));
  scene.add(m);
  return m;
});

// ---------- 갈래의 방향 ----------
const dir = COLORS.map(() => new THREE.Vector3());
const want = COLORS.map(() => new THREE.Vector3());
const nextTurn = new Float32Array(GROUPS);
const blocked = new Float32Array(GROUPS);
const centroid = COLORS.map(() => new THREE.Vector3());
const gOff = COLORS.map(() => new THREE.Vector3().randomDirection().multiplyScalar(2.5));
// 정렬된 뒤에도 남는 저마다의 각도 (약 ±10도)
const residual = COLORS.map((_, g) => new THREE.Vector3(1, Math.sin(g * 2.4) * 0.18, Math.cos(g * 1.7) * 0.18).normalize());

function abc(p, t, out) {
  const s = 1.9;
  const x = p.x * s, y = p.y * s, z = p.z * s;
  const w = t * 0.15;
  return out.set(Math.sin(z + w) + 0.65 * Math.cos(y), 0.8 * Math.sin(x - w) + Math.cos(z), 0.65 * Math.sin(y + w) + 0.8 * Math.cos(x));
}
function lane(g, x, out, i) {
  const ph = (g / GROUPS) * Math.PI * 2;
  return out.set(1, Math.sin(x * LANE_FREQ + ph) * LANE_R + laneOff[i * 2] + residual[g].y * x, Math.cos(x * LANE_FREQ + ph) * LANE_R + laneOff[i * 2 + 1] + residual[g].z * x);
}

// ---------- 상태 ----------
let t = 0;
const calms = []; // 클릭한 곳: { p, born }

function reset() {
  t = 0;
  calms.length = 0;
  for (let g = 0; g < GROUPS; g++) {
    dir[g].randomDirection();
    want[g].copy(dir[g]);
    nextTurn[g] = 0.6 + Math.random() * 1.5;
    blocked[g] = 0;
  }
  for (let i = 0; i < T; i++) {
    const g = group[i];
    head[i].copy(gOff[g]).normalize().multiplyScalar(1.2).add(new THREE.Vector3().randomDirection().multiplyScalar(0.6 * Math.random()));
    laneOff[i * 2] = (Math.random() - 0.5) * 0.28;
    laneOff[i * 2 + 1] = (Math.random() - 0.5) * 0.28;
    for (let k = 0; k < HIST; k++) hist.set([head[i].x, head[i].y, head[i].z], (i * HIST + k) * 3);
  }
}
reset();

stage.onClick(() => {
  const p = stage.pointerOnPlane(new THREE.Vector3());
  if (p) calms.push({ p, born: t });
  if (calms.length > 6) calms.shift();
});
stage.onRestart(() => {
  reset();
  camera.position.set(0.3, 0.9, 7.4);
  controls.target.set(0, 0, 0);
});

const mouse = new THREE.Vector3();
const f = new THREE.Vector3(), l = new THREE.Vector3(), v = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const col = new THREE.Color();
const FWD = new THREE.Vector3(0, 0, 1);

stage.run((dt) => {
  t += dt;
  const k = THREE.MathUtils.smoothstep(t, ORDER_START, ORDER_END);
  const order = k * ORDER_MAX;
  const hasMouse = stage.pointerOnPlane(mouse) !== null;

  // 갈래 중심
  centroid.forEach((c) => c.set(0, 0, 0));
  for (let i = 0; i < T; i++) centroid[group[i]].add(head[i]);
  centroid.forEach((c) => c.divideScalar(PER));

  // 고집하는 방향: 엉켜 있을 땐 불쑥 꺾이고, 점점 한쪽(저마다 조금 다른 각도)으로 모임
  for (let g = 0; g < GROUPS; g++) {
    if (t >= nextTurn[g]) {
      tmp.randomDirection();
      if (centroid[g].length() > BOUND * 0.8) tmp.addScaledVector(centroid[g], -0.6 / centroid[g].length()); // 너무 멀면 안쪽으로
      want[g].copy(tmp.normalize()).lerp(residual[g], k).normalize();
      nextTurn[g] = t + 0.8 + Math.random() * 1.6 + k * 4;
    }
    const turnRate = THREE.MathUtils.lerp(14, 1.2, k); // 엉켜 있을 땐 각지게, 나중엔 부드럽게
    dir[g].lerp(want[g], 1 - Math.exp(-turnRate * dt)).normalize();
  }

  // 마주친 갈래끼리 서로 막힘
  const blockTarget = new Float32Array(GROUPS);
  for (let a = 0; a < GROUPS; a++) {
    for (let b = a + 1; b < GROUPS; b++) {
      tmp.copy(centroid[b]).sub(centroid[a]);
      const d = tmp.length();
      if (d > 1.1 || d < 1e-4) continue;
      tmp.divideScalar(d);
      const closing = dir[a].dot(tmp) - dir[b].dot(tmp); // 서로를 향해 가는 정도
      if (closing > 0.4) {
        const s = Math.min((closing - 0.4) * 1.5, 1) * (1 - d / 1.1) * (1 - k);
        blockTarget[a] = Math.max(blockTarget[a], s);
        blockTarget[b] = Math.max(blockTarget[b], s);
      }
    }
  }
  for (let g = 0; g < GROUPS; g++) blocked[g] += (Math.min(blockTarget[g] * 2.5, 1) - blocked[g]) * (1 - Math.exp(-6 * dt));

  for (let i = 0; i < T; i++) {
    const g = group[i];
    const p = head[i];
    let o = order;
    for (const c of calms) {
      const age = t - c.born;
      if (age > 5) continue;
      o += Math.max(0, 1 - p.distanceTo(c.p) / 1.6) * (1 - age / 5) * 0.9;
    }
    if (hasMouse) o += Math.max(0, 1 - p.distanceTo(mouse) / 0.9) * 0.6;
    o = Math.min(o, 1);

    // 혼돈: 갈래의 고집 + 흐름장의 소용돌이 + 묶음으로 뭉치려는 힘
    abc(tmp.copy(p).add(gOff[g]), t + g * 0.7, f).normalize();
    v.copy(dir[g]).multiplyScalar(1.0).addScaledVector(f, 1.3 * (1 - k) + 0.25);
    v.addScaledVector(tmp2.copy(centroid[g]).sub(p), 0.45);
    v.normalize();
    // 질서: 자기 차선을 따라 땋아짐
    lane(g, p.x, l, i);
    l.set(1, (l.y - p.y) * 2.2, (l.z - p.z) * 2.2).normalize();
    v.lerp(l, o).normalize();

    const r = p.length();
    if (r > BOUND * (1 - o * 0.5) && o < 0.6) v.addScaledVector(p, -(r - BOUND * 0.7) * 0.8 / r).normalize();

    const speed = (0.85 + o * 0.95) * (1 - 0.85 * blocked[g]);
    p.addScaledVector(v, speed * dt);
    if (blocked[g] > 0.05) { // 막혀서 떨림
      const j = blocked[g] * 0.012;
      p.x += (Math.random() - 0.5) * j; p.y += (Math.random() - 0.5) * j; p.z += (Math.random() - 0.5) * j;
    }

    let wrapped = false;
    if (p.x > SPAN) { p.x = -SPAN; wrapped = true; }
    if (p.x < -SPAN - 1) { p.x = -SPAN; wrapped = true; }
    const base = i * HIST * 3;
    if (wrapped) { for (let h = 0; h < HIST; h++) hist.set([p.x, p.y, p.z], base + h * 3); }
    else { hist.copyWithin(base + 3, base, base + (HIST - 1) * 3); hist.set([p.x, p.y, p.z], base); }
  }

  // 선 색: 엉켜 있을 땐 탁하고, 막힌 갈래는 붉게 달아오름, 풀리면 제 빛깔
  let s = 0;
  for (let i = 0; i < T; i++) {
    const g = group[i];
    col.copy(COLORS[g]).lerp(MUD, 0.6 * (1 - k)).lerp(HEAT, blocked[g] * 0.55);
    const bright = 0.5 + blocked[g] * 0.35;
    const base = i * HIST * 3;
    for (let h = 0; h < HIST - 1; h++) {
      const a = base + h * 3, b = a + 3;
      lp[s * 6] = hist[a]; lp[s * 6 + 1] = hist[a + 1]; lp[s * 6 + 2] = hist[a + 2];
      lp[s * 6 + 3] = hist[b]; lp[s * 6 + 4] = hist[b + 1]; lp[s * 6 + 5] = hist[b + 2];
      const fa = Math.pow(1 - h / HIST, 1.6) * bright, fb = Math.pow(1 - (h + 1) / HIST, 1.6) * bright;
      lc[s * 6] = col.r * fa; lc[s * 6 + 1] = col.g * fa; lc[s * 6 + 2] = col.b * fa;
      lc[s * 6 + 3] = col.r * fb; lc[s * 6 + 4] = col.g * fb; lc[s * 6 + 5] = col.b * fb;
      s++;
    }
  }
  lineGeo.attributes.position.needsUpdate = true;
  lineGeo.attributes.color.needsUpdate = true;

  // 앞장선 선의 머리에 붙은 뾰족한 도형: 실제로 움직이는 방향을 가리킴
  tips.forEach((m, g) => {
    const i = g * PER;
    const b = i * HIST * 3;
    m.position.set(hist[b], hist[b + 1], hist[b + 2]);
    tmp.set(hist[b] - hist[b + 9], hist[b + 1] - hist[b + 10], hist[b + 2] - hist[b + 11]);
    if (tmp.lengthSq() > 1e-6) m.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(FWD, tmp.normalize()), 1 - Math.exp(-12 * dt));
    m.material.emissiveIntensity = 0.2 + blocked[g] * 0.7;
    m.scale.setScalar(1 + blocked[g] * 0.35);
  });
});
