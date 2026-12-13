// 5월 — 일등석
// 알고리즘: 스프링-질점 망(제자리 스프링 + 이웃 스프링)으로 된 넓은 구체의 막.
//          아래에서 하나의 구체가 심장 박동처럼 부풀며 막을 밀어 올리고(겹침 반발),
//          박동마다 퍼지는 충격이 이웃 스프링을 타고 물결로 번짐. 막을 뚫고 올라선 뒤 그 온기가 주변으로 스며듦.
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';
import { useSound, hz } from '../sound.js';

// 소리: 두근거리는 심장 소리와 한 칸씩 올라가는 음, 올라선 뒤에는 따뜻한 화음이 번짐
const STEPS = ['F3', 'G3', 'A3', 'Bb3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'C5', 'F5'].map(hz);
const snd = useSound((A) => {
  const warm = A.pad({ freqs: [hz('F2'), hz('C3'), hz('A3'), hz('G4')], gain: 0.015, cutoff: 500, rev: 0.7 });
  return {
    tick(dt, s) { warm.gain(0.015 + s.warmth * 0.045, 0.8); warm.cutoff(450 + s.warmth * 1400, 0.8); },
    beat(n, top) {
      A.tone(64, { gain: 0.3, attack: 0.004, decay: 0.28, glideTo: 44 });
      A.tone(56, { gain: 0.18, attack: 0.004, decay: 0.24, glideTo: 40, when: 0.15 });
      const f = STEPS[Math.min(n - 1, STEPS.length - 1)];
      A.tone(f * 2, { type: 'triangle', gain: top ? 0.015 : 0.03, decay: 1.4, when: 0.02, rev: 0.6 });
    },
    rise() {
      [hz('F4'), hz('A4'), hz('C5'), hz('E5'), hz('G5')].forEach((f, i) => A.tone(f, { gain: 0.035, attack: 0.08, decay: 2.6, when: i * 0.09, pan: (i - 2) * 0.25, rev: 0.8 }));
      A.noise({ type: 'highpass', freq: 3500, gain: 0.03, attack: 0.6, decay: 1.8, rev: 0.8 });
    },
  };
});

const BLOOM_BASE = 0.45;
const stage = createStage({
  cameraPos: [0.4, 2.7, 5.4],
  background: 0x06060a,
  bloom: { strength: BLOOM_BASE, radius: 0.55, threshold: 0.75 },
  minDistance: 3,
  maxDistance: 13,
});
const { scene, camera, controls, bloomPass } = stage;
controls.target.set(0, 0.25, 0);
controls.maxPolarAngle = Math.PI * 0.62;
scene.fog = new THREE.Fog(0x06060a, 7, 16);
addStarfield(scene, { count: 450, opacity: 0.25 });

// ---------- 설정값 ----------
const COLS = 24, ROWS = 15;          // 막을 이루는 구체 격자
const SPAN_X = 7.2, SPAN_Z = 4.6;
const K_HOME = 7, K_LINK = 38, DAMP = 2.6;
const HERO_R = 0.17;                 // 주인공 구체 반지름
const PUSH_R = 0.62;                 // 주인공이 막을 밀어내는 범위
const BEATS_TO_RISE = 11;            // 막 위로 올라서기까지의 박동 수
const BEAT_GAP = 1.45, BEAT_GAP_NEAR = 0.85, BEAT_GAP_CALM = 2.4;

// ---------- 빛 ----------
scene.add(new THREE.HemisphereLight(0x7d84a8, 0x0b0a10, 0.8));
const key = new THREE.DirectionalLight(0xc9d2ff, 0.9);
key.position.set(-4, 5, 2);
scene.add(key);
const warmLight = new THREE.PointLight(0xffc266, 0, 0, 1.6);
scene.add(warmLight);

// ---------- 막(스프링 망) ----------
const N = COLS * ROWS;
const home = [], pos = [], vel = [], size = new Float32Array(N);
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const x = (c / (COLS - 1) - 0.5) * SPAN_X + (Math.random() - 0.5) * 0.12;
    const z = (r / (ROWS - 1) - 0.5) * SPAN_Z + (Math.random() - 0.5) * 0.12;
    const y = (Math.random() - 0.5) * 0.06;
    home.push(new THREE.Vector3(x, y, z));
    pos.push(new THREE.Vector3(x, y, z));
    vel.push(new THREE.Vector3());
    size[home.length - 1] = 0.045 + Math.random() * 0.045;
  }
}
// 이웃 연결: 오른쪽, 아래, 대각선
const links = [];
const idx = (c, r) => r * COLS + c;
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    const i = idx(c, r);
    const add = (j) => links.push([i, j, home[i].distanceTo(home[j])]);
    if (c + 1 < COLS) add(idx(c + 1, r));
    if (r + 1 < ROWS) add(idx(c, r + 1));
    if (c + 1 < COLS && r + 1 < ROWS) add(idx(c + 1, r + 1));
    if (c > 0 && r + 1 < ROWS) add(idx(c - 1, r + 1));
  }
}

const nodeMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2 });
const nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), nodeMat, N);
nodes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
nodes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
nodes.instanceColor.setUsage(THREE.DynamicDrawUsage);
scene.add(nodes);

const linePos = new Float32Array(links.length * 6);
const lineCol = new Float32Array(links.length * 6);
const lineGeo = new THREE.BufferGeometry();
lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3).setUsage(THREE.DynamicDrawUsage));
lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3).setUsage(THREE.DynamicDrawUsage));
const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lines.frustumCulled = false;
scene.add(lines);

// ---------- 주인공 ----------
const heroMat = new THREE.MeshStandardMaterial({ color: 0x8a8a96, roughness: 0.35, metalness: 0.4, emissive: 0xffb43c, emissiveIntensity: 0 });
const hero = new THREE.Mesh(new THREE.SphereGeometry(HERO_R, 48, 32), heroMat);
scene.add(hero);
const heroPos = new THREE.Vector3();
const COOL = new THREE.Color('#8a8a96'), GOLD = new THREE.Color('#f2cf86');
const NODE_COOL = new THREE.Color('#353847'), NODE_WARM = new THREE.Color('#c79a4e');

// 박동마다 퍼지는 아주 옅은 고리
const pulses = Array.from({ length: 4 }, () => {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.97, 1, 128),
    new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  m.rotation.x = -Math.PI / 2;
  m.userData.born = -99;
  scene.add(m);
  return m;
});
let pulseNext = 0;

// ---------- 상태 ----------
let t = 0, beats = 0, nextBeat = 1.2, beatAt = -99, warmth = 0, surfacedAt = Infinity;

function reset() {
  t = 0; beats = 0; nextBeat = 1.2; beatAt = -99; warmth = 0; surfacedAt = Infinity;
  for (let i = 0; i < N; i++) { pos[i].copy(home[i]); vel[i].set(0, 0, 0); }
  heroPos.set(0, -0.55, 0);
  heroMat.emissiveIntensity = 0;
  heroMat.color.copy(COOL);
  warmLight.intensity = 0;
  pulses.forEach((p) => { p.userData.born = -99; p.material.opacity = 0; });
  if (bloomPass) bloomPass.strength = BLOOM_BASE;
}
reset();

const tmp = new THREE.Vector3();
function beat() {
  beats++;
  beatAt = t;
  snd.emit('beat', beats, surfacedAt !== Infinity);
  // 막을 타고 번지는 충격
  for (let i = 0; i < N; i++) {
    tmp.copy(pos[i]).sub(heroPos);
    const d = tmp.length();
    if (d < 1.8 && d > 1e-4) {
      const f = (1 - d / 1.8) * 2.2;
      vel[i].x += (tmp.x / d) * f;
      vel[i].z += (tmp.z / d) * f;
      vel[i].y += f * 0.6;
    }
  }
  const p = pulses[pulseNext];
  pulseNext = (pulseNext + 1) % pulses.length;
  p.userData.born = t;
  p.position.set(heroPos.x, Math.max(heroPos.y, 0) + 0.01, heroPos.z);
}

stage.onClick(() => { if (t - beatAt > 0.25) { beat(); nextBeat = t + BEAT_GAP; } });
stage.onRestart(() => {
  reset();
  camera.position.set(0.4, 2.7, 5.4);
  controls.target.set(0, 0.25, 0);
});

const mouse = new THREE.Vector3();
const dummy = new THREE.Object3D();
const col = new THREE.Color();

stage.run((dt) => {
  t += dt;
  const hasMouse = stage.pointerOnPlane(mouse) !== null;
  const attend = hasMouse ? THREE.MathUtils.clamp(1 - mouse.distanceTo(heroPos) / 1.2, 0, 1) : 0;
  const surfaced = t >= surfacedAt;

  // 박동: 바라봐 줄수록 빨라짐, 올라선 뒤에는 차분해짐
  if (t >= nextBeat) {
    beat();
    nextBeat = t + (surfaced ? BEAT_GAP_CALM : THREE.MathUtils.lerp(BEAT_GAP, BEAT_GAP_NEAR, attend));
  }
  const sinceBeat = t - beatAt;
  const thump = Math.exp(-sinceBeat * 7) * (1 - Math.exp(-sinceBeat * 40));

  // 주인공의 높이: 박동이 쌓일수록 한 단계씩
  const progress = Math.min(beats / BEATS_TO_RISE, 1);
  const targetY = progress < 1 ? THREE.MathUtils.lerp(-0.55, 0.32, progress) : 1.15 + Math.sin(t * 0.8) * 0.05;
  heroPos.y += (targetY - heroPos.y) * (1 - Math.exp(-(progress < 1 ? 3 : 0.9) * dt));
  if (progress >= 1 && surfacedAt === Infinity) { surfacedAt = t; snd.emit('rise'); }
  warmth += ((surfaced ? 1 : progress * 0.45) - warmth) * (1 - Math.exp(-0.8 * dt));
  snd.tick(dt, { warmth });

  // 스프링 망
  for (let i = 0; i < N; i++) {
    tmp.copy(home[i]).sub(pos[i]).multiplyScalar(K_HOME * dt);
    vel[i].add(tmp);
  }
  for (const [i, j, rest] of links) {
    tmp.copy(pos[j]).sub(pos[i]);
    const d = tmp.length();
    if (d < 1e-5) continue;
    const f = ((d - rest) * K_LINK * dt) / d;
    vel[i].addScaledVector(tmp, f);
    vel[j].addScaledVector(tmp, -f);
  }
  const pushR = PUSH_R * (1 + thump * 0.25);
  for (let i = 0; i < N; i++) {
    // 주인공이 막을 밀어냄 (아래에 있을 땐 위로 볼록하게)
    tmp.copy(pos[i]).sub(heroPos);
    const d = tmp.length();
    if (d < pushR && d > 1e-4) {
      const pen = pushR - d;
      if (heroPos.y < 0.25) tmp.y = Math.abs(tmp.y) + 0.35;
      tmp.normalize();
      vel[i].addScaledVector(tmp, pen * 60 * dt);
    }
    // 마우스는 막을 살짝 누름
    if (hasMouse) {
      const md = Math.hypot(pos[i].x - mouse.x, pos[i].z - mouse.z);
      if (md < 0.7) vel[i].y -= (1 - md / 0.7) * 3 * dt;
    }
    vel[i].multiplyScalar(Math.exp(-DAMP * dt));
    pos[i].addScaledVector(vel[i], dt);
  }

  // 막 그리기: 온기가 주인공 가까이부터 스며듦
  for (let i = 0; i < N; i++) {
    const dh = Math.hypot(pos[i].x - heroPos.x, pos[i].z - heroPos.z);
    const w = warmth * Math.exp(-dh * dh * (surfaced ? 0.38 : 0.9));
    col.lerpColors(NODE_COOL, NODE_WARM, w);
    nodes.setColorAt(i, col);
    dummy.position.copy(pos[i]);
    dummy.scale.setScalar(size[i]);
    dummy.updateMatrix();
    nodes.setMatrixAt(i, dummy.matrix);
  }
  nodes.instanceMatrix.needsUpdate = true;
  nodes.instanceColor.needsUpdate = true;

  // 연결선: 당겨질수록 밝아짐 (막에 걸린 긴장)
  links.forEach(([i, j, rest], k) => {
    const a = pos[i], b = pos[j];
    linePos.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
    const stretch = Math.abs(a.distanceTo(b) - rest) / rest;
    const dh = Math.hypot((a.x + b.x) / 2 - heroPos.x, (a.z + b.z) / 2 - heroPos.z);
    const w = warmth * Math.exp(-dh * dh * (surfaced ? 0.38 : 0.9));
    const v = 0.05 + Math.min(stretch * 2.2, 0.5);
    col.setRGB(0.45, 0.5, 0.75).lerp(new THREE.Color(1, 0.78, 0.42), w).multiplyScalar(v);
    lineCol.set([col.r, col.g, col.b, col.r, col.g, col.b], k * 6);
  });
  lineGeo.attributes.position.needsUpdate = true;
  lineGeo.attributes.color.needsUpdate = true;

  // 주인공
  hero.position.copy(heroPos);
  hero.scale.setScalar(1 + thump * 0.18 + warmth * 0.25);
  heroMat.color.lerpColors(COOL, GOLD, warmth);
  heroMat.emissiveIntensity = warmth * 0.55 + thump * 0.35 * (0.3 + warmth);
  warmLight.position.copy(heroPos).y += 0.1;
  warmLight.intensity = warmth * 7 + thump * 2;
  if (bloomPass) bloomPass.strength = BLOOM_BASE + thump * 0.15 * warmth;

  // 박동 고리
  pulses.forEach((p) => {
    const age = t - p.userData.born;
    if (age > 2.4) { p.material.opacity = 0; return; }
    p.scale.setScalar(0.25 + age * 1.6);
    p.material.opacity = 0.32 * (1 - age / 2.4) * (0.35 + warmth);
  });
});
