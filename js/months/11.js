// 11월 — 전원 집합
// 알고리즘: 집합(원)과 황금각(약 137.5°) 페르마 나선.
//          밤의 지형 곳곳에 흩어진 친척들의 집은 저마다 하나의 '집합'(원).
//          집집마다 차례로 식구들이 원째로 길을 따라 한가운데로 오고, 도착한 원들은 서로 겹쳐 벤 다이어그램을 이룸(겹친 곳일수록 따뜻함).
//          모두 모이면 원들이 하나의 큰 원(합집합)으로 합쳐지고, 식구들은 황금각 나선 자리에 앉았다가 둥근 지붕으로 올라앉음.
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';
import { useSound, hz } from '../sound.js';

// 소리: 밤의 낮은 울림 위로 집집마다의 출발 종소리, 도착할 때의 따뜻한 울림, 모두 모이면 크게 번지는 화음과 등불의 반짝임
const HOUSE = ['Bb4', 'C5', 'D5', 'F5', 'G5', 'Bb5', 'C6'].map(hz);
const snd = useSound((A) => {
  const night = A.pad({ freqs: [hz('Bb1'), hz('F2'), hz('D3'), hz('C4')], gain: 0.025, cutoff: 380, rev: 0.6 });
  const glow = A.pad({ freqs: [hz('Bb2'), hz('F3'), hz('D4'), hz('C5'), hz('F5')], gain: 0, cutoff: 1400, rev: 0.8, fadeIn: 2 });
  let clock = 0, twinkle = 0;
  return {
    tick(dt, s) {
      clock += dt;
      night.cutoff(360 + s.arrived * 70 + s.union * 500, 0.8);
      glow.gain(s.union * 0.035 + s.dome * 0.01, 1);
      if (s.dome > 0.3 && clock > twinkle) {
        twinkle = clock + 0.5 + Math.random() * 1.4;
        A.tone(HOUSE[(Math.random() * HOUSE.length) | 0] * 2, { gain: 0.008, decay: 1.6, pan: Math.random() * 1.6 - 0.8, rev: 0.9 });
      }
    },
    depart(i, pan) {
      A.tone(HOUSE[i % HOUSE.length], { gain: 0.04, decay: 2.4, pan, rev: 0.7 });
      A.tone(HOUSE[i % HOUSE.length] * 1.5, { type: 'triangle', gain: 0.01, decay: 1.6, when: 0.08, pan, rev: 0.7 });
      A.noise({ type: 'bandpass', freq: 500, sweepTo: 2600, Q: 2, gain: 0.025, attack: 0.4, decay: 0.9, pan, rev: 0.6 });
    },
    arrive(i, pan) {
      A.tone(HOUSE[i % HOUSE.length] / 2, { gain: 0.04, attack: 0.02, decay: 1.8, pan, rev: 0.6 });
      A.tone(70, { gain: 0.06, attack: 0.02, decay: 0.8, glideTo: 50 });
    },
    wave(pan) {
      A.tone(88, { gain: 0.08, attack: 0.01, decay: 0.9, glideTo: 55, pan });
      A.noise({ type: 'lowpass', freq: 500, sweepTo: 120, gain: 0.04, attack: 0.01, decay: 0.8, pan, rev: 0.5 });
    },
    climax() {
      A.tone(52, { gain: 0.22, attack: 0.02, decay: 2.2, glideTo: 40 });
      [hz('Bb2'), hz('F3'), hz('D4'), hz('F4'), hz('C5'), hz('D5'), hz('F5'), hz('Bb5')].forEach((f, i) => A.tone(f, { gain: 0.03, attack: 0.4, decay: 4, when: i * 0.06, pan: (i / 7 - 0.5) * 1.2, rev: 0.9 }));
      A.noise({ type: 'highpass', freq: 3000, gain: 0.03, attack: 1, decay: 3, rev: 0.9 });
    },
    lanterns() { for (let i = 0; i < 6; i++) A.tone(HOUSE[(Math.random() * HOUSE.length) | 0] * 2, { gain: 0.015, decay: 1.6, when: i * 0.08 + Math.random() * 0.05, pan: Math.random() * 1.4 - 0.7, rev: 0.8 }); },
  };
});
const panOf = (x) => THREE.MathUtils.clamp(x / 6, -0.9, 0.9);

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
const TRAVEL = 4.8;          // 집에서 한가운데까지 걸리는 시간
const VENN_R = 0.95, SET_R = 1.0, UNION_R = 2.05, SPIRAL_C = 0.28, DOME_R = 1.7;
const FIRST_LEAVE = 1.5, LEAVE_GAP = 2.2; // 첫 집이 출발하는 시각, 집마다 출발 간격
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
const baseY = Float32Array.from({ length: GRID * GRID }, (_, k) => tPos[k * 3 + 1]);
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
// 빛기둥 텍스처: 가로는 가운데만 밝게, 세로는 위로 갈수록 사라짐
function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 256);
  for (let y = 0; y < 256; y++) {
    const v = Math.pow(y / 255, 1.6);                   // 위(0) 투명 → 아래(255) 밝음
    for (let x = 0; x < 64; x++) {
      const h = Math.exp(-Math.pow((x - 31.5) / 9, 2));  // 가운데만 밝은 부드러운 띠
      const a = Math.round(255 * h * v);
      const i = (y * 64 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = a;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const BEAM = beamTexture();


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
  // 부르는 순간 집에서 솟는 빛기둥
  // 부르는 순간: 집에서 부드럽게 솟는 빛기둥과 바닥에 번지는 빛 고리
  const beam = new THREE.Sprite(new THREE.SpriteMaterial({ map: BEAM, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  beam.center.set(0.5, 0); // 아래쪽 끝을 기준으로 위로 자람
  beam.position.copy(home);
  scene.add(beam);
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.copy(home).y += 0.03;
  scene.add(ripple);
  return { ...d, f, home, venn, color, set, beam, ripple, center: home.clone(), calledAt: Infinity, side: f % 2 ? 1 : -1, hover: 0 };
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
const EMB = 700;
const ePos = new Float32Array(EMB * 3), eVel = new Float32Array(EMB * 3), eCol = new Float32Array(EMB * 3), eLife = new Float32Array(EMB), eBase = new Float32Array(EMB * 3);
const emberGeo = new THREE.BufferGeometry();
emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
emberGeo.setAttribute('color', new THREE.BufferAttribute(eCol, 3));
const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ size: 0.17, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
embers.frustumCulled = false;
scene.add(embers);
let eNext = 0;
// 등불: 다 모인 뒤 하늘로 천천히 떠오름
function launchLantern(burst) {
  const s = eNext; eNext = (eNext + 1) % EMB;
  const ang = Math.random() * Math.PI * 2, r = burst ? Math.random() * 2.2 : Math.random() * 1.8;
  ePos.set([Math.cos(ang) * r, 0.3 + Math.random() * 1.2, Math.sin(ang) * r], s * 3);
  const up = burst ? 0.6 + Math.random() * 0.9 : 0.25 + Math.random() * 0.35;
  eVel.set([Math.cos(ang) * (burst ? 0.35 : 0.08), up, Math.sin(ang) * (burst ? 0.35 : 0.08)], s * 3);
  const col = WARM[(Math.random() * WARM.length) | 0];
  eBase.set([col.r, col.g, col.b], s * 3);
  eLife[s] = burst ? 7 + Math.random() * 3 : 8;
}
// 다 모인 뒤 하늘로 솟는 빛기둥
// 빛기둥: 실제 원기둥 둘레에 빛을 입힘 → 옆에서 보면 기둥, 위에서 보면 둥근 빛
// (시선과 마주하는 가운데는 밝고, 가장자리와 위쪽으로 갈수록 사라짐)
const pillarUniforms = { uOpacity: { value: 0 }, uColor: { value: new THREE.Color(0xffb46e) } };
const pillarMat = new THREE.ShaderMaterial({
  uniforms: pillarUniforms,
  vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying float vY;
    void main() {
      float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
      float fadeUp = pow(1.0 - vY, 1.6) * smoothstep(0.0, 0.04, vY);
      gl_FragColor = vec4(uColor * core * fadeUp * uOpacity, 1.0);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
const pillar = new THREE.Group();
[[0.22, 0.32], [0.55, 0.75]].forEach(([top, bottom]) => {
  const g = new THREE.CylinderGeometry(top, bottom, 1, 48, 1, true);
  g.translate(0, 0.5, 0); // 아래 끝이 0, 위 끝이 1
  pillar.add(new THREE.Mesh(g, pillarMat));
});
pillar.position.y = 0.4;
pillar.scale.set(1, 10, 1);
scene.add(pillar);
// 위에서 내려다볼 때도 자연스럽도록, 기둥이 시작되는 곳의 둥근 빛
const pillarCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffc27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
pillarCore.position.y = 1.9;
pillarCore.scale.setScalar(2.4);
scene.add(pillarCore);
const NIGHT = new THREE.Color(0x05040a), GLOWSKY = new THREE.Color(0x2a1208);
// 식구들이 지나간 길: 땅에 온기로 남음
const roadWarm = new Float32Array(GRID * GRID);
const waves = []; // 땅을 타고 번지는 물결 { t0, x, z, amp }
const WAVE_SPEED = 2.6;
const pending = []; // 클릭의 물결이 닿으면 출발할 집 { fam, at }
let clickAt = -99, domePulseAt = -99;
const clickPt = new THREE.Vector3();

// ---------- 상태 ----------
let t = 0, allAt = Infinity, nextAuto = FIRST_LEAVE, climaxed = false;
function reset() {
  t = 0; allAt = Infinity; nextAuto = FIRST_LEAVE; climaxed = false;
  waves.length = 0; roadWarm.fill(0); pending.length = 0; clickAt = -99; domePulseAt = -99;
  scene.background.copy(NIGHT);
  families.forEach((fam) => { fam.calledAt = Infinity; fam.center.copy(fam.home); });
  trLife.fill(0); trCol.fill(0); eLife.fill(0); eCol.fill(0);
}
reset();

function call(fam) {
  if (fam.calledAt !== Infinity) return;
  fam.calledAt = t;
  nextAuto = t + LEAVE_GAP;
  snd.emit('depart', fam.f, panOf(fam.home.x));
}

// 땅 위의 마우스 위치
const groundRay = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundPoint(out) {
  if (stage.pointerOnPlane(out) === null) return null;
  groundRay.setFromCamera(stage.pointer, camera);
  return groundRay.ray.intersectPlane(groundPlane, out);
}
// 클릭: 그 자리에서 온기의 물결이 퍼짐.
//   모이기 전 → 물결이 가장 가까운 집에 닿는 순간 그 식구들이 서둘러 출발
//   다 모인 뒤 → 돔을 따라 두근거림이 번지고 등불이 몇 개 떠오름
stage.onClick(() => {
  if (!groundPoint(clickPt)) return;
  clickAt = t;
  waves.push({ t0: t, x: clickPt.x, z: clickPt.z, amp: 0.45 });
  snd.emit('wave', panOf(clickPt.x));
  if (allAt === Infinity) {
    let near = null, nd = Infinity;
    families.forEach((fam) => {
      if (fam.calledAt !== Infinity || pending.some((q) => q.fam === fam)) return;
      const d = Math.hypot(fam.home.x - clickPt.x, fam.home.z - clickPt.z);
      if (d < nd) { near = fam; nd = d; }
    });
    if (near) pending.push({ fam: near, at: t + nd / WAVE_SPEED });
  } else {
    domePulseAt = t;
    snd.emit('lanterns');
    for (let n = 0; n < 24; n++) launchLantern(true);
  }
});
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
  // 마우스 가까이의 아직 기다리는 집은 살며시 밝아짐
  const mouseG = groundPoint(tmp) ? tmp.clone() : null;
  let hovered = null;
  if (mouseG) {
    let hd = 1.8;
    families.forEach((fam) => {
      const d = Math.hypot(fam.home.x - mouseG.x, fam.home.z - mouseG.z);
      if (fam.calledAt === Infinity && d < hd) { hovered = fam; hd = d; }
    });
  }
  for (let q = pending.length - 1; q >= 0; q--) {
    if (t >= pending[q].at) { call(pending[q].fam); pending.splice(q, 1); }
  }

  // 집마다 차례로 출발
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
    if (k >= 1 && !fam.arrived) { waves.push({ t0: t, x: fam.venn.x, z: fam.venn.z, amp: 0.5 }); snd.emit('arrive', fam.f, panOf(fam.venn.x)); } // 도착: 땅이 반갑게 출렁임
    fam.arrived = k >= 1;
    if (fam.arrived) arrived++;
    fam.hover += ((hovered === fam ? 1 : 0) - fam.hover) * (1 - Math.exp(-8 * dt));
  });
  if (arrived === F && allAt === Infinity) allAt = t;
  if (allAt !== Infinity && !climaxed && t - allAt > 1.4) { // 하나가 되는 순간: 온 땅으로 퍼지는 큰 물결과 피어오르는 등불
    climaxed = true;
    snd.emit('climax');
    waves.push({ t0: t, x: 0, z: 0, amp: 1.4 });
    for (let n = 0; n < 280; n++) launchLantern(true);
  }
  const unionK = allAt === Infinity ? 0 : smooth(0.8, 3, t - allAt);
  const domeK = allAt === Infinity ? 0 : smooth(4, 7.5, t - allAt);
  snd.tick(dt, { arrived, union: unionK, dome: domeK });
  const domeE = domeK * domeK * (3 - 2 * domeK);
  const spin = allAt === Infinity ? 0 : (t - allAt) * 0.1 * unionK;
  const gathered = arrived / F;

  // 지나가는 길의 땅을 데움
  families.forEach((fam) => {
    if (!fam.moving) return;
    const ci = Math.round((fam.center.x / SIZE + 0.5) * (GRID - 1)), cj = Math.round((fam.center.z / SIZE + 0.5) * (GRID - 1));
    for (let di = -4; di <= 4; di++) for (let dj = -4; dj <= 4; dj++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= GRID || j >= GRID) continue;
      const k = i * GRID + j;
      const d = Math.hypot(tPos[k * 3] - fam.center.x, tPos[k * 3 + 2] - fam.center.z);
      if (d < 0.6) roadWarm[k] = Math.max(roadWarm[k], 1 - d / 0.6);
    }
  });
  if (allAt !== Infinity) { scene.background.lerpColors(NIGHT, GLOWSKY, unionK * 0.9); }
  for (let n = 0; n < 3; n++) if (Math.random() < dt * 8 * Math.max(domeE, unionK * 0.5)) launchLantern(false);
  pillarUniforms.uOpacity.value = domeE * (0.4 + Math.sin(t * 1.3) * 0.06);
  pillarCore.material.opacity = domeE * (0.2 + Math.sin(t * 1.3) * 0.03);

  // 원 그리기: 집에선 작게, 오면서 커지고, 모이면 하나의 큰 원으로 흡수됨
  families.forEach((fam) => {
    const k = THREE.MathUtils.clamp((t - fam.calledAt) / TRAVEL, 0, 1);
    const pulse = fam.calledAt === Infinity ? 0.5 + 0.5 * Math.sin(t * 1.6 + fam.f) : 0;
    const r = THREE.MathUtils.lerp(0.55, SET_R, ease(k)) * (1 + fam.hover * 0.15) * (1 - unionK * 0.35);
    fam.set.group.position.copy(fam.center).lerp(tmp.set(0, 0.02, 0), unionK);
    fam.set.group.scale.setScalar(r);
    fam.set.line.material.opacity = (0.35 + pulse * 0.25 + fam.hover * 0.4 + (fam.moving ? 0.2 : 0)) * (1 - unionK);
    fam.set.fill.material.opacity = (0.05 + fam.hover * 0.06 + (fam.arrived ? 0.07 : 0)) * (1 - unionK);
    // 빛기둥: 땅에서 부드럽게 솟아올라(0.8초) 잠시 머문 뒤, 가늘어지며 사라짐
    const ca = t - fam.calledAt;
    if (ca >= 0 && ca < 3.2) {
      const grow = 1 - Math.pow(1 - Math.min(ca / 0.8, 1), 3);
      const fade = 1 - smooth(1.1, 3.2, ca);
      fam.beam.visible = true;
      fam.beam.position.set(fam.home.x, fam.home.y, fam.home.z);
      fam.beam.scale.set(0.9 * (0.55 + 0.45 * fade), 0.2 + 5.5 * grow, 1);
      fam.beam.material.opacity = 0.75 * fade * Math.min(ca / 0.25, 1);
      const rk = Math.min(ca / 1.4, 1);
      fam.ripple.visible = true;
      fam.ripple.scale.setScalar(0.5 + (1 - Math.pow(1 - rk, 2)) * 1.3);
      fam.ripple.material.opacity = 0.35 * Math.pow(1 - rk, 1.5);
    } else {
      fam.beam.visible = false;
      fam.ripple.visible = false;
    }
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
    const candle = 0.85 + 0.15 * Math.sin(t * 7.3 + p.idx) * Math.sin(t * 3.1 + p.idx * 2); // 창가의 촛불처럼 일렁임
    let glow = (fam.calledAt === Infinity ? 0.6 + fam.hover * 0.7 : 0.95) * candle;
    if (fam.arrived) glow += Math.exp(-(t - fam.calledAt - TRAVEL) * 2.5) * 1.0; // 도착의 반가움
    if (unionK > 0) glow += Math.exp(-Math.pow((t - allAt - 1.4) * 1.6, 2)) * 0.8;  // 하나가 되는 순간
    if (domeE > 0) glow += domeE * 0.4 * (0.5 + 0.5 * Math.sin(((p.idx % 21) / 21) * Math.PI * 2 + Math.sqrt(p.idx) * 0.9 - t * 1.6));
    const ca2 = t - clickAt; // 클릭의 물결이 지나갈 때 반짝임
    if (ca2 < 4) glow += Math.exp(-Math.pow((Math.hypot(p.pos.x - clickPt.x, p.pos.z - clickPt.z) - ca2 * WAVE_SPEED) * 2, 2)) * 0.7 * Math.exp(-ca2 * 0.4);
    const da = t - domePulseAt; // 돔을 따라 꼭대기부터 번지는 두근거림
    if (da < 3) glow += Math.exp(-Math.pow((p.idx / P * 2.2 - da * 1.4) * 3, 2)) * 0.9;
    if (mouseG) glow += Math.max(0, 1 - Math.hypot(p.pos.x - mouseG.x, p.pos.z - mouseG.z) / 1.5) * 0.45;
    dummy.position.copy(p.pos);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    cores.setMatrixAt(i, dummy.matrix);
    gPos.set([p.pos.x, p.pos.y, p.pos.z], i * 3);
    c.copy(p.color).multiplyScalar(glow * 0.68);
    gCol.set([c.r, c.g, c.b], i * 3);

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
  lantern.material.opacity = domeE * (0.26 + Math.sin(t * 1.1) * 0.04);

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
    eVel[s * 3] *= Math.exp(-0.4 * dt); eVel[s * 3 + 2] *= Math.exp(-0.4 * dt);
    ePos[s * 3] += (eVel[s * 3] + Math.sin(t * 0.7 + s) * 0.06) * dt;
    ePos[s * 3 + 1] += eVel[s * 3 + 1] * dt;
    ePos[s * 3 + 2] += (eVel[s * 3 + 2] + Math.cos(t * 0.6 + s) * 0.06) * dt;
    const f = Math.min(eLife[s] / 2.5, 1) * 0.8 * (0.8 + 0.2 * Math.sin(t * 5 + s));
    eCol[s * 3] = eBase[s * 3] * f; eCol[s * 3 + 1] = eBase[s * 3 + 1] * f; eCol[s * 3 + 2] = eBase[s * 3 + 2] * f;
  }
  emberGeo.attributes.position.needsUpdate = true;
  emberGeo.attributes.color.needsUpdate = true;

  // 땅: 모일수록 가운데부터 데워짐
  const live = waves.filter((w) => t - w.t0 < 9);
  const spread = allAt === Infinity ? 0 : smooth(2, 10, t - allAt); // 하나가 된 뒤 온기가 땅끝까지 번짐
  for (let k = 0; k < GRID * GRID; k++) {
    const d = tDist[k];
    const x = tPos[k * 3], z = tPos[k * 3 + 2];
    let lift = 0;
    for (const w of live) {
      const age = t - w.t0, dw = Math.hypot(x - w.x, z - w.z);
      const front = age * WAVE_SPEED;
      lift += w.amp * Math.exp(-Math.pow((dw - front) * 1.8, 2)) * Math.exp(-age * 0.35) * 0.5;
    }
    tPos[k * 3 + 1] = baseY[k] + lift;
    const fade = Math.max(0, 1 - d / 13) + lift * 0.5;
    const w = (gathered * 0.6 + unionK * 0.4) * Math.exp(-d * d * 0.07) + spread * 0.35 * Math.exp(-d * 0.12);
    const road = roadWarm[k] * (0.9 + 0.15 * Math.sin(t * 2 + d));
    const glowW = w + road + lift * 1.6;
    tCol[k * 3] = (0.12 + glowW * 0.6) * fade;
    tCol[k * 3 + 1] = (0.14 + glowW * 0.32) * fade;
    tCol[k * 3 + 2] = (0.24 + glowW * 0.05) * fade;
  }
  terrainGeo.attributes.position.needsUpdate = true;
  terrainGeo.attributes.color.needsUpdate = true;

  hearth.intensity = gathered * 4 + unionK * 3 + domeE * 4.5;
  hearth.position.y = 0.6 + domeE * 0.4;
  if (bloomPass) bloomPass.strength = 0.42 + unionK * 0.15 + (allAt === Infinity ? 0 : Math.exp(-Math.pow((t - allAt - 1.4) * 1.2, 2)) * 0.35);
  controls.autoRotate = domeE > 0.5;
  controls.autoRotateSpeed = 0.3;
});
