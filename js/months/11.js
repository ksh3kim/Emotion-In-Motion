// 11월 — 전원 집합
// 알고리즘: 집합(원)과 황금각(약 137.5°) 페르마 나선.
//          밤의 지형 곳곳에 흩어진 친척들의 집은 저마다 하나의 '집합'(원).
//          집을 누르면 그 식구들이 원째로 길을 따라 한가운데로 오고, 도착한 원들은 서로 겹쳐 벤 다이어그램을 이룸(겹친 곳일수록 따뜻함).
//          모두 모이면 원들이 하나의 큰 원(합집합)으로 합쳐지고, 식구들은 황금각 나선 자리에 앉았다가 둥근 지붕으로 올라앉음.
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({
  cameraPos: [0.4, 9.4, 9.2],
  background: 0x05040a,
  bloom: { strength: 0.5, radius: 0.6, threshold: 0.6 },
  minDistance: 3,
  maxDistance: 18,
});
const { scene, camera, controls, bloomPass, renderer } = stage;
controls.maxPolarAngle = Math.PI * 0.46;
scene.fog = new THREE.Fog(0x05040a, 11, 26);
addStarfield(scene, { count: 600, inner: 30, outer: 70, opacity: 0.4 });

// ---------- 설정값 ----------
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const FAMILIES = [ // 집 이름과 식구 수 (자유롭게 바꿔도 됨)
  { name: '큰집', size: 6 },
  { name: '작은집', size: 5 },
  { name: '고모네', size: 5 },
  { name: '이모네', size: 4 },
  { name: '외갓집', size: 6 },
  { name: '삼촌네', size: 5 },
  { name: '우리 집', size: 4 },
];
const F = FAMILIES.length;
const TRAVEL = 6.5;          // 집에서 한가운데까지 걸리는 시간
const VENN_R = 0.95, SET_R = 1.0, UNION_R = 2.05, SPIRAL_C = 0.28, DOME_R = 1.7;
const IDLE_HINT = 6, IDLE_AUTO = 24; // 안내 문구가 뜨는 시각, 아무도 누르지 않으면 저절로 부르기 시작하는 시각
const WARM = ['#ffb36b', '#ff8a4a', '#ffd18a', '#ff9f6b', '#ffe0a0', '#ffc07a', '#ff9a5c'].map((h) => new THREE.Color(h));

// ---------- 밤의 지형 ----------
function height(x, z) {
  const r = Math.hypot(x, z);
  const flat = THREE.MathUtils.smoothstep(r, 2.6, 5.5);
  return (Math.sin(x * 0.45) * Math.cos(z * 0.38) * 0.55 + Math.sin(x * 0.9 + z * 0.7) * 0.2 + Math.sin(z * 1.3 - x * 0.4) * 0.1) * flat;
}
const GRID = 150, SIZE = 24;
const tPos = new Float32Array(GRID * GRID * 3), tCol = new Float32Array(GRID * GRID * 3), tDist = new Float32Array(GRID * GRID);
for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) {
  const k = i * GRID + j;
  const x = (i / (GRID - 1) - 0.5) * SIZE, z = (j / (GRID - 1) - 0.5) * SIZE;
  tPos.set([x, height(x, z), z], k * 3);
  tDist[k] = Math.hypot(x, z);
}
const terrainGeo = new THREE.BufferGeometry();
terrainGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
scene.add(new THREE.Points(terrainGeo, new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, depthWrite: false })));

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

// ---------- 집 이름표 (손글씨) ----------
const labelRenderer = new CSS2DRenderer();
Object.assign(labelRenderer.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '1' });
document.body.appendChild(labelRenderer.domElement);
function resizeLabels() { labelRenderer.setSize(innerWidth, innerHeight); }
addEventListener('resize', resizeLabels);
resizeLabels();

// ---------- 집합(원) ----------
function ringMesh(color) {
  const group = new THREE.Group();
  const line = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  line.rotation.x = fill.rotation.x = -Math.PI / 2;
  group.add(fill, line);
  scene.add(group);
  return { group, line, fill };
}

const families = FAMILIES.map((d, f) => {
  const a = (f / F) * Math.PI * 2 + 0.35 + Math.sin(f * 3.7) * 0.25;
  const r = 5.0 + ((f * 5) % 3) * 0.6;
  const x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r * 0.72; // 화면에 다 들어오도록 옆으로 넓은 타원 위에 배치
  const home = new THREE.Vector3(x, height(x, z) + 0.02, z);
  const va = (f / F) * Math.PI * 2 + Math.PI / F;
  const venn = new THREE.Vector3(Math.cos(va) * VENN_R, 0.02, Math.sin(va) * VENN_R);
  const color = WARM[f % WARM.length];
  const set = ringMesh(color);
  const el = document.createElement('div');
  el.className = 'home-label';
  el.textContent = d.name;
  Object.assign(el.style, { fontFamily: 'var(--pen)', fontSize: '27px', color: '#' + color.getHexString(), opacity: '0.85', transition: 'opacity .4s', textShadow: '0 0 12px rgba(0,0,0,.8)' });
  const label = new CSS2DObject(el);
  label.position.set(0, 0.7, 0);
  set.group.add(label);
  return { ...d, f, home, venn, color, set, el, label, center: home.clone(), calledAt: Infinity, side: f % 2 ? 1 : -1, hover: 0 };
});

// ---------- 식구들 ----------
const people = [];
families.forEach((fam) => {
  for (let m = 0; m < fam.size; m++) {
    const ang = m * GOLDEN, rr = 0.16 * Math.sqrt(m + 0.5);
    people.push({ fam, m, off: new THREE.Vector3(Math.cos(ang) * rr, 0, Math.sin(ang) * rr), pos: new THREE.Vector3(), color: WARM[(fam.f + m) % WARM.length] });
  }
});
const P = people.length;
people.forEach((p, n) => { p.idx = n; });
const spot = (n) => { const r = SPIRAL_C * Math.sqrt(n + 0.6), a = n * GOLDEN; return new THREE.Vector3(Math.cos(a) * r, 0.06, Math.sin(a) * r); };

const cores = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), P);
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

// 길에 남는 불빛
const TRAIL = 9000;
const trPos = new Float32Array(TRAIL * 3), trCol = new Float32Array(TRAIL * 3), trBase = new Float32Array(TRAIL * 3), trLife = new Float32Array(TRAIL);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 3));
const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ size: 0.07, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
trail.frustumCulled = false;
scene.add(trail);
let trNext = 0;

// 합집합의 큰 원
const union = ringMesh(new THREE.Color('#ffcf8a'));
union.group.position.y = 0.03;

// 나선의 이웃(13·21번째)끼리 잇는 선, 둥근 지붕 안쪽의 빛, 불티
people.forEach((p) => {
  const h = 1 - (p.idx + 0.5) / P, r = Math.sqrt(1 - h * h), ang = p.idx * GOLDEN;
  p.dome = new THREE.Vector3(Math.cos(ang) * r * DOME_R, h * DOME_R + 0.05, Math.sin(ang) * r * DOME_R);
  p.spot = spot(p.idx);
});
const pairs = [];
for (let n = 0; n < P; n++) for (const k of [13, 21]) if (n + k < P) pairs.push([n, n + k]);
const lPos = new Float32Array(pairs.length * 6), lCol = new Float32Array(pairs.length * 6);
const latticeGeo = new THREE.BufferGeometry();
latticeGeo.setAttribute('position', new THREE.BufferAttribute(lPos, 3));
latticeGeo.setAttribute('color', new THREE.BufferAttribute(lCol, 3));
const lattice = new THREE.LineSegments(latticeGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
lattice.frustumCulled = false;
scene.add(lattice);
const lantern = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffa860, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
lantern.position.set(0, 0.9, 0);
lantern.scale.setScalar(3.4);
scene.add(lantern);
const hearth = new THREE.PointLight(0xffb36b, 0, 0, 1.4);
hearth.position.set(0, 0.6, 0);
scene.add(hearth);
const EMB = 260;
const ePos = new Float32Array(EMB * 3), eVel = new Float32Array(EMB * 3), eCol = new Float32Array(EMB * 3), eLife = new Float32Array(EMB), eBase = new Float32Array(EMB * 3);
const emberGeo = new THREE.BufferGeometry();
emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
emberGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ size: 0.06, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
embers.frustumCulled = false;
scene.add(embers);
let eNext = 0;

// ---------- 상태 ----------
let t = 0, allAt = Infinity, lastCall = 0, nextAuto = IDLE_AUTO;
const cue = document.querySelector('.cue');
function reset() {
  t = 0; allAt = Infinity; lastCall = 0; nextAuto = IDLE_AUTO;
  families.forEach((fam) => { fam.calledAt = Infinity; fam.center.copy(fam.home); });
  trLife.fill(0); trCol.fill(0); eLife.fill(0); eCol.fill(0);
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

// 집을 직접 눌러 그 식구들을 부름
const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPt = new THREE.Vector3();
function familyUnderPointer() {
  raycaster.setFromCamera(stage.pointer, camera);
  let best = null, bestD = 1.3;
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
  camera.position.set(0.4, 9.4, 9.2);
  controls.target.set(0, 0, 0);
});

const dummy = new THREE.Object3D();
const a = new THREE.Vector3(), b = new THREE.Vector3(), ctl = new THREE.Vector3(), tmp = new THREE.Vector3();
const c = new THREE.Color();
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const smooth = (lo, hi, x) => THREE.MathUtils.smoothstep(x, lo, hi);

stage.run((dt) => {
  t += dt;
  const hasMouse = stage.pointerOnPlane(tmp) !== null;
  const hovered = hasMouse ? familyUnderPointer() : null;
  renderer.domElement.style.cursor = hovered ? 'pointer' : '';

  // 아무도 누르지 않으면: 안내 문구 → 그래도 없으면 차례로 저절로 부름
  if (lastCall === 0 && t > IDLE_HINT) cue?.classList.remove('gone');
  if (t >= nextAuto && allAt === Infinity) {
    const next = families.find((fam) => fam.calledAt === Infinity);
    if (next) call(next);
  }

  // 집합(원)의 이동: 집 → 길 → 벤 다이어그램 자리
  let arrived = 0;
  families.forEach((fam) => {
    const k = THREE.MathUtils.clamp((t - fam.calledAt) / TRAVEL, 0, 1);
    a.copy(fam.home); b.copy(fam.venn);
    ctl.copy(a).lerp(b, 0.5);
    ctl.x += -(b.z - a.z) * 0.2 * fam.side; ctl.z += (b.x - a.x) * 0.2 * fam.side;
    const e = ease(k), u = 1 - e;
    fam.center.set(u * u * a.x + 2 * u * e * ctl.x + e * e * b.x, 0, u * u * a.z + 2 * u * e * ctl.z + e * e * b.z);
    fam.center.y = height(fam.center.x, fam.center.z) + 0.03 + Math.sin(k * Math.PI) * 0.18;
    fam.moving = k > 0 && k < 1;
    fam.arrived = k >= 1;
    if (fam.arrived) arrived++;
    fam.hover += ((hovered === fam ? 1 : 0) - fam.hover) * (1 - Math.exp(-8 * dt));
  });
  if (arrived === F && allAt === Infinity) allAt = t;
  const unionK = allAt === Infinity ? 0 : smooth(1.2, 4, t - allAt);
  const domeK = allAt === Infinity ? 0 : smooth(6.5, 11, t - allAt);
  const domeE = domeK * domeK * (3 - 2 * domeK);
  const spin = allAt === Infinity ? 0 : (t - allAt) * 0.1 * unionK;
  const gathered = arrived / F;

  // 원 그리기: 집에선 작게, 오면서 커지고, 모이면 하나의 큰 원으로 흡수됨
  families.forEach((fam) => {
    const k = THREE.MathUtils.clamp((t - fam.calledAt) / TRAVEL, 0, 1);
    const pulse = fam.calledAt === Infinity ? 0.5 + 0.5 * Math.sin(t * 1.6 + fam.f) : 0;
    const r = THREE.MathUtils.lerp(0.55, SET_R, ease(k)) * (1 + fam.hover * 0.15) * (1 - unionK * 0.35);
    fam.set.group.position.copy(fam.center).lerp(tmp.set(0, 0.02, 0), unionK);
    fam.set.group.scale.setScalar(r);
    fam.label.position.set(0, 0.7 / r, 0); // 원 크기와 상관없이 이름표 높이는 일정하게
    fam.set.line.material.opacity = (0.35 + pulse * 0.25 + fam.hover * 0.4 + (fam.moving ? 0.2 : 0)) * (1 - unionK);
    fam.set.fill.material.opacity = (0.05 + fam.hover * 0.06 + (fam.arrived ? 0.07 : 0)) * (1 - unionK);
    fam.el.style.opacity = String((0.85 + fam.hover * 0.15 - (fam.arrived ? 0.35 : 0)) * (1 - unionK));
  });
  union.group.scale.setScalar(UNION_R * (0.7 + 0.3 * unionK));
  union.line.material.opacity = unionK * 0.75 * (1 - domeE * 0.6);
  union.fill.material.opacity = unionK * 0.1 * (1 - domeE * 0.5);

  // 식구들
  people.forEach((p, i) => {
    const fam = p.fam;
    const r = fam.moving || fam.arrived ? 1 : 0.8;
    a.copy(fam.center).addScaledVector(p.off, r);
    if (!fam.moving && !fam.arrived) { // 집에서: 서로 가까이 천천히 맴돎
      const ang = t * 0.5 + p.m;
      a.x += Math.cos(ang) * 0.04; a.z += Math.sin(ang) * 0.04;
    }
    a.y = fam.center.y + 0.07;
    if (unionK > 0) { // 하나의 큰 원 안 황금각 나선 자리로
      b.copy(p.spot).applyAxisAngle(THREE.Object3D.DEFAULT_UP, spin);
      a.lerp(b, unionK);
    }
    if (domeE > 0) { // 둥근 지붕으로 올라앉음
      b.copy(p.dome).applyAxisAngle(THREE.Object3D.DEFAULT_UP, spin);
      b.y += Math.sin(t * 1.2 + p.idx * 0.3) * 0.03;
      a.lerp(b, domeE);
    }
    p.pos.copy(a);
    if (fam.moving && Math.random() < 0.9) {
      const s = trNext; trNext = (trNext + 1) % TRAIL;
      trPos.set([p.pos.x, height(p.pos.x, p.pos.z) + 0.02, p.pos.z], s * 3);
      trBase.set([p.color.r, p.color.g, p.color.b], s * 3);
      trLife[s] = 5;
    }
    let glow = fam.calledAt === Infinity ? 0.55 + fam.hover * 0.6 : 0.85;
    if (fam.arrived) glow += Math.exp(-(t - fam.calledAt - TRAVEL) * 2.5) * 1.0; // 도착의 반가움
    if (unionK > 0) glow += Math.exp(-Math.pow((t - allAt - 2) * 1.6, 2)) * 0.8;  // 하나가 되는 순간
    if (domeE > 0) glow += domeE * 0.4 * (0.5 + 0.5 * Math.sin(((p.idx % 21) / 21) * Math.PI * 2 + Math.sqrt(p.idx) * 0.9 - t * 1.6));
    dummy.position.copy(p.pos);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    cores.setMatrixAt(i, dummy.matrix);
    gPos.set([p.pos.x, p.pos.y, p.pos.z], i * 3);
    c.copy(p.color).multiplyScalar(glow * 0.8);
    gCol.set([c.r, c.g, c.b], i * 3);
    if (domeE > 0.6 && Math.random() < dt * 0.35) {
      const s = eNext; eNext = (eNext + 1) % EMB;
      ePos.set([p.pos.x, p.pos.y, p.pos.z], s * 3);
      eVel.set([(Math.random() - 0.5) * 0.15, 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.15], s * 3);
      eBase.set([p.color.r, p.color.g, p.color.b], s * 3);
      eLife[s] = 4;
    }
  });
  cores.instanceMatrix.needsUpdate = true;
  glowGeo.attributes.position.needsUpdate = true;
  glowGeo.attributes.color.needsUpdate = true;

  pairs.forEach(([i, j], k) => {
    const A = people[i].pos, B = people[j].pos;
    lPos.set([A.x, A.y, A.z, B.x, B.y, B.z], k * 6);
    const pulse = 0.5 + 0.5 * Math.sin(((i % 21) / 21) * Math.PI * 2 + Math.sqrt(i) * 0.9 - t * 1.6);
    const v = domeE * (0.12 + pulse * 0.18);
    lCol.set([v, v * 0.62, v * 0.32, v, v * 0.62, v * 0.32], k * 6);
  });
  latticeGeo.attributes.position.needsUpdate = true;
  latticeGeo.attributes.color.needsUpdate = true;
  lantern.material.opacity = domeE * (0.35 + Math.sin(t * 1.1) * 0.05);

  for (let s = 0; s < TRAIL; s++) {
    if (trLife[s] <= 0) continue;
    trLife[s] -= dt;
    const f = Math.pow(Math.max(trLife[s] / 5, 0), 1.5) * 0.75;
    trCol[s * 3] = trBase[s * 3] * f; trCol[s * 3 + 1] = trBase[s * 3 + 1] * f; trCol[s * 3 + 2] = trBase[s * 3 + 2] * f;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;

  for (let s = 0; s < EMB; s++) {
    if (eLife[s] <= 0) continue;
    eLife[s] -= dt;
    ePos[s * 3] += (eVel[s * 3] + Math.sin(t + s) * 0.05) * dt;
    ePos[s * 3 + 1] += eVel[s * 3 + 1] * dt;
    ePos[s * 3 + 2] += eVel[s * 3 + 2] * dt;
    const f = Math.min(eLife[s] / 4, 1) * Math.min((4 - eLife[s]) * 2, 1) * 0.5;
    eCol[s * 3] = eBase[s * 3] * f; eCol[s * 3 + 1] = eBase[s * 3 + 1] * f; eCol[s * 3 + 2] = eBase[s * 3 + 2] * f;
  }
  emberGeo.attributes.position.needsUpdate = true;
  emberGeo.attributes.color.needsUpdate = true;

  // 땅: 모일수록 가운데부터 데워짐
  for (let k = 0; k < GRID * GRID; k++) {
    const d = tDist[k];
    const fade = Math.max(0, 1 - d / 13);
    const w = (gathered * 0.6 + unionK * 0.4) * Math.exp(-d * d * 0.07);
    tCol[k * 3] = (0.12 + w * 0.55) * fade;
    tCol[k * 3 + 1] = (0.14 + w * 0.3) * fade;
    tCol[k * 3 + 2] = (0.24 + w * 0.05) * fade;
  }
  terrainGeo.attributes.color.needsUpdate = true;

  hearth.intensity = gathered * 5 + unionK * 4 + domeE * 6;
  hearth.position.y = 0.6 + domeE * 0.4;
  if (bloomPass) bloomPass.strength = 0.5 + unionK * 0.15;
  controls.autoRotate = domeE > 0.5;
  controls.autoRotateSpeed = 0.3;
  labelRenderer.render(scene, camera);
});
