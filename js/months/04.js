// 4월
// 알고리즘: 거대한 블록이 차례로 낙하해 쌓이고(1차원 적층 물리 + 스프링 충격),
//          작은 구체는 정점 셰이더(onBeforeCompile)에서 눌림·옆으로 퍼짐·윗면 납작해짐·떨림으로 변형됨
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';
import { useSound, hz } from '../sound.js';

// 소리: 무게가 쌓일수록 낮게 깔리는 울림이 짙어지고, 떨어지는 바람 소리와 둔탁한 착지음
const snd = useSound((A) => {
  const drone = A.pad({ freqs: [hz('A1'), hz('E2'), hz('Bb2')], type: 'triangle', gain: 0.03, cutoff: 260, rev: 0.4 });
  const nerve = A.pad({ freqs: [hz('E5'), hz('F5')], gain: 0, cutoff: 3000, rev: 0.5, fadeIn: 0.5 });
  return {
    tick(dt, s) {
      drone.gain(0.03 + s.weight * 0.012, 0.6);
      drone.cutoff(240 + s.weight * 60, 0.6);
      nerve.gain(s.fear * 0.012, 0.15);
    },
    drop() { A.noise({ type: 'bandpass', freq: 2400, sweepTo: 250, Q: 1.2, gain: 0.05, attack: 0.25, decay: 0.7, rev: 0.4 }); },
    land(k) {
      const g = Math.min(0.12 + k * 0.05, 0.4);
      A.tone(58, { gain: g, attack: 0.003, decay: 0.7, glideTo: 34 });
      A.noise({ type: 'lowpass', freq: 900, sweepTo: 120, gain: g * 0.6, attack: 0.002, decay: 0.5, rev: 0.25 });
      A.tone(hz('Bb1'), { type: 'sawtooth', gain: 0.02, attack: 0.05, decay: 1.2, glideTo: hz('A1'), cutoff: 400, rev: 0.4 });
    },
  };
});

const stage = createStage({
  cameraPos: [3.6, 0.8, 7.6],
  background: 0x05060b,
  bloom: { strength: 0.35, radius: 0.4, threshold: 0.85 },
  minDistance: 3,
  maxDistance: 14,
});
const { scene, camera, controls, renderer } = stage;
controls.target.set(0, 1.5, 0);
controls.maxPolarAngle = Math.PI * 0.52;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
scene.fog = new THREE.Fog(0x05060b, 9, 22);

// ---------- 설정값 ----------
const R = 0.55;             // 구체 반지름
const AUTO_COUNT = 5;       // 저절로 떨어지는 블록 수
const AUTO_GAP = 2.6;       // 저절로 떨어지는 간격(초)
const MAX_BLOCKS = 12;      // 클릭으로 더할 수 있는 최대 블록 수
const DROP_HEIGHT = 11;     // 블록이 떨어지기 시작하는 높이
const GRAVITY = 16;

// 흔들릴 수 있도록 모든 물체를 한 그룹에
const world = new THREE.Group();
scene.add(world);
addStarfield(scene, { count: 400, opacity: 0.25 });

// ---------- 빛: 차갑고 낮은 ----------
scene.add(new THREE.HemisphereLight(0x8ea2d6, 0x0a0b12, 0.9));
const key = new THREE.SpotLight(0xdfe8ff, 60, 30, 0.55, 0.6, 1.2);
key.position.set(5.5, 7, 4.5);
key.target.position.set(0, 0.5, 0);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.bias = -0.0008;
key.shadow.normalBias = 0.04;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight(0x6d7fd0, 1.6);
rim.position.set(-4, 2, -5);
scene.add(rim);

// ---------- 바닥 ----------
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(14, 64),
  new THREE.MeshStandardMaterial({ color: 0x10131c, roughness: 0.95 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
world.add(floor);

// ---------- 작은 구체 (정점 셰이더로 변형) ----------
const sphereGeo = new THREE.IcosahedronGeometry(R, 24);
sphereGeo.translate(0, R, 0); // 바닥에 닿은 점을 원점으로: 눌려도 바닥에 붙어 있음
const uniforms = {
  uSquash: { value: 1 },   // 세로 눌림 (1 = 원래)
  uBulge: { value: 1 },    // 옆으로 퍼짐
  uTop: { value: 2 * R },  // 이 높이 위는 납작하게
  uTremble: { value: 0 },  // 떨림 크기
  uTime: { value: 0 },
};
const sphereMat = new THREE.MeshStandardMaterial({ color: 0xdce6ff, roughness: 0.35, metalness: 0, emissive: 0x3a5299, emissiveIntensity: 0.6 });
sphereMat.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', /* glsl */`#include <common>
uniform float uSquash;
uniform float uBulge;
uniform float uTop;
uniform float uTremble;
uniform float uTime;
const float RADIUS = ${R.toFixed(3)};
float sminf(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
void deform(inout vec3 p, inout vec3 n) {
  vec3 d = p - vec3(0.0, RADIUS, 0.0);
  vec3 dir = length(d) > 1e-5 ? normalize(d) : vec3(0.0, 1.0, 0.0);
  float w = sin(p.x * 37.0 + uTime * 41.0) * sin(p.y * 29.0 - uTime * 53.0) * sin(p.z * 31.0 + uTime * 47.0);
  p += dir * w * uTremble;
  p.y *= uSquash;
  p.xz *= uBulge;
  n = normalize(vec3(n.x / uBulge, n.y / uSquash, n.z / uBulge));
  float k = smoothstep(uTop - 0.08, uTop + 0.02, p.y);
  p.y = sminf(p.y, uTop, 0.06);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), k));
}`)
    .replace('#include <beginnormal_vertex>', /* glsl */`vec3 objectNormal = vec3( normal );
vec3 deformedPos = vec3( position );
deform(deformedPos, objectNormal);
#ifdef USE_TANGENT
  vec3 objectTangent = vec3( tangent.xyz );
#endif`)
    .replace('#include <begin_vertex>', /* glsl */`vec3 transformed = deformedPos;
#ifdef USE_ALPHAHASH
  vPosition = vec3( position );
#endif`);
};
const sphere = new THREE.Mesh(sphereGeo, sphereMat);
sphere.receiveShadow = true;  // 그림자를 받기만 함 (변형된 모양으로 그림자를 만들면 어긋나므로)
sphere.frustumCulled = false; // 옆으로 퍼지면 원래 경계를 넘음
world.add(sphere);

// ---------- 거대한 블록 ----------
const blockMat = new THREE.MeshStandardMaterial({ color: 0x3c4359, roughness: 0.8, metalness: 0.15 });
const edgeMat = new THREE.LineBasicMaterial({ color: 0x7482b4, transparent: true, opacity: 0.5 });
const blocks = [];      // { mesh, w, h, d, y, vy, landed, ox, oz, rot }
let impactKick = 0;     // 착지 순간의 충격(구체 스프링에 전달)
let shake = 0;

function makeBlock() {
  const i = blocks.length;
  snd.emit('drop');
  const w = 1.6 + Math.random() * 1.4 + i * 0.12;
  const d = 1.4 + Math.random() * 1.3 + i * 0.12;
  const h = 0.35 + Math.random() * 0.45 + i * 0.03;
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, blockMat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
  const b = {
    mesh, w, h, d,
    y: DROP_HEIGHT + i * 0.8, vy: 0, landed: false,
    ox: (Math.random() - 0.5) * 0.35, oz: (Math.random() - 0.5) * 0.35,
    rot: Math.random() * Math.PI,
    tilt: (Math.random() - 0.5) * 0.06,
  };
  mesh.rotation.set(b.tilt, b.rot, -b.tilt);
  world.add(mesh);
  blocks.push(b);
}

// ---------- 착지 먼지 ----------
const DUST = 600;
const dPos = new Float32Array(DUST * 3);
const dVel = new Float32Array(DUST * 3);
const dLife = new Float32Array(DUST);
const dCol = new Float32Array(DUST * 3);
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
dustGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.05, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
dust.frustumCulled = false;
world.add(dust);
let dNext = 0;
function puff(y, w, d) {
  for (let n = 0; n < 90; n++) {
    const i = dNext; dNext = (dNext + 1) % DUST;
    const side = Math.random() * 4 | 0;
    const u = Math.random() - 0.5;
    const x = side < 2 ? (side ? 1 : -1) * w / 2 : u * w;
    const z = side < 2 ? u * d : (side === 2 ? 1 : -1) * d / 2;
    dPos.set([x, y, z], i * 3);
    const len = Math.hypot(x, z) || 1;
    const sp = 1 + Math.random() * 2.2;
    dVel.set([(x / len) * sp, Math.random() * 0.5, (z / len) * sp], i * 3);
    dLife[i] = 0.6 + Math.random() * 0.8;
  }
}

// ---------- 상태 ----------
let t = 0;
let nextAuto = 1.4;
let autoLeft = AUTO_COUNT;
let squash = 1, squashV = 0;
let fear = 0;

function reset() {
  blocks.forEach((b) => { world.remove(b.mesh); b.mesh.geometry.dispose(); });
  blocks.length = 0;
  t = 0; nextAuto = 1.4; autoLeft = AUTO_COUNT;
  squash = 1; squashV = 0; fear = 0; impactKick = 0; shake = 0;
  dLife.fill(0); dCol.fill(0);
}
reset();

// 화면 클릭 = 하나 더
stage.onClick(() => { if (blocks.length < MAX_BLOCKS) makeBlock(); });
stage.onRestart(() => {
  reset();
  camera.position.set(3.6, 0.8, 7.6);
  controls.target.set(0, 1.5, 0);
});

const mouse = new THREE.Vector3();
const center = new THREE.Vector3(0, R, 0);

stage.run((dt) => {
  t += dt;
  uniforms.uTime.value = t;

  if (autoLeft > 0 && t >= nextAuto) { makeBlock(); autoLeft--; nextAuto = t + AUTO_GAP; }

  // 쌓인 무게 → 눌림 목표
  let weight = 0;
  blocks.forEach((b) => { if (b.landed) weight += b.w * b.d * b.h; });
  const landedCount = blocks.filter((b) => b.landed).length;

  // 마우스가 가까이 오면 움츠러듦
  const hasMouse = stage.pointerOnPlane(mouse) !== null;
  const near = hasMouse ? THREE.MathUtils.clamp(1 - mouse.distanceTo(center) / 1.6, 0, 1) : 0;
  fear += (near - fear) * (1 - Math.exp(-6 * dt));
  snd.tick(dt, { weight, fear });

  const target = Math.max(0.45, 1 - weight * 0.03) - fear * 0.06;
  squashV += (target - squash) * 90 * dt - squashV * 9 * dt - impactKick;
  impactKick = 0;
  squash += squashV * dt;
  squash = Math.max(squash, 0.28);

  const flat = Math.min(landedCount * 0.035, 0.22) * R;
  const top = 2 * R * squash - flat;
  uniforms.uSquash.value = squash;
  uniforms.uBulge.value = 1 / Math.sqrt(Math.max(squash, 0.3)) * (1 + fear * 0.04);
  uniforms.uTop.value = landedCount ? top : 10;
  uniforms.uTremble.value = 0.004 + landedCount * 0.0022 + fear * 0.012;

  // 블록 낙하와 적층 (아래에서부터 차례로 쌓임)
  let stackTop = landedCount ? top : 2 * R * squash;
  for (const b of blocks) {
    if (b.landed) {
      b.y = stackTop + b.h / 2;
      stackTop += b.h;
    } else {
      b.vy -= GRAVITY * dt;
      b.y += b.vy * dt;
      const floorY = stackTop + b.h / 2;
      const onLanded = blocks.indexOf(b) === 0 || blocks[blocks.indexOf(b) - 1].landed;
      if (b.y <= floorY && !onLanded) { b.y = floorY; b.vy = Math.max(b.vy, blocks[blocks.indexOf(b) - 1].vy); }
      else if (b.y <= floorY) {
        b.y = floorY;
        const hit = Math.min(-b.vy, 18);
        b.landed = true;
        b.vy = 0;
        impactKick = hit * 0.55 * (b.w * b.d * b.h) / 1.5;
        snd.emit('land', impactKick);
        shake = Math.min(shake + hit * 0.006, 0.12);
        puff(stackTop, b.w, b.d);
        stackTop += b.h;
      } else {
        // 아직 떨어지는 중: 그 위에 떨어지는 블록은 이 블록 위에 얹혀 함께 떨어짐
        stackTop = b.y + b.h / 2;
      }
    }
    b.mesh.position.set(b.ox, b.y, b.oz);
  }

  // 먼지
  const drag = Math.exp(-2.5 * dt);
  for (let i = 0; i < DUST; i++) {
    if (dLife[i] <= 0) { dCol[i * 3] = dCol[i * 3 + 1] = dCol[i * 3 + 2] = 0; continue; }
    dLife[i] -= dt;
    const ix = i * 3;
    dVel[ix] *= drag; dVel[ix + 1] = dVel[ix + 1] * drag - 0.4 * dt; dVel[ix + 2] *= drag;
    dPos[ix] += dVel[ix] * dt; dPos[ix + 1] += dVel[ix + 1] * dt; dPos[ix + 2] += dVel[ix + 2] * dt;
    const k = Math.max(dLife[i], 0) * 0.35;
    dCol[ix] = 0.55 * k; dCol[ix + 1] = 0.6 * k; dCol[ix + 2] = 0.75 * k;
  }
  dustGeo.attributes.position.needsUpdate = true;
  dustGeo.attributes.color.needsUpdate = true;

  // 착지 순간의 흔들림
  shake *= Math.exp(-7 * dt);
  world.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.6, (Math.random() - 0.5) * shake);

  // 쌓일수록 조명이 조금씩 어두워짐
  key.intensity = 60 - Math.min(landedCount, 10) * 3.5;
});
