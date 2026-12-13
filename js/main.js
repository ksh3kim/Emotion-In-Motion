// 메인 페이지 — 마음(중심) 주위를 도는 궤도 위의 여덟 달
// 궤도는 1년 12칸으로 나뉘고, 행성(달)들이 함께 공전하며 시간이 흐르는 것을 표현
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MONTHS } from './data.js';
import { addStarfield } from './stage.js';
import { buildPlanet } from './planets.js';
import { arrive, leave } from './transition.js';
import { useSound, hz } from './sound.js';

const ORBIT_R = 7;
const ORBIT_SPEED = 0.045; // 공전 속도(라디안/초)

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05050a);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
camera.position.set(0, 6.5, 16);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 9;
controls.maxDistance = 26;
controls.maxPolarAngle = Math.PI * 0.47;
controls.rotateSpeed = 0.5;

const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.style.position = 'fixed';
labelRenderer.domElement.style.inset = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
(document.querySelector('.ui') || document.body).appendChild(labelRenderer.domElement);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.7);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- 빛과 배경 ----------
scene.add(new THREE.AmbientLight(0xffffff, 0.18));
const coreLight = new THREE.PointLight(0xfff0dc, 55, 0, 1.6);
scene.add(coreLight);
addStarfield(scene, { count: 1600, inner: 30, outer: 90, size: 0.16, opacity: 0.7 });

// 부드러운 빛 번짐 텍스처
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const GLOW = glowTexture();

// ---------- 중심: 마음 ----------
const core = new THREE.Mesh(
  new THREE.SphereGeometry(0.7, 48, 32),
  new THREE.MeshBasicMaterial({ color: 0xfff2dc })
);
scene.add(core);
const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffd9a8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
coreGlow.scale.setScalar(4.2);
coreGlow.material.opacity = 0.32;
scene.add(coreGlow);

// ---------- 궤도 (1년 = 12칸) ----------
const tilt = new THREE.Group();
tilt.rotation.x = 0.12;
tilt.rotation.z = -0.06;
scene.add(tilt);

const ringPts = [];
for (let i = 0; i <= 256; i++) {
  const a = (i / 256) * Math.PI * 2;
  ringPts.push(new THREE.Vector3(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R));
}
const ring = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(ringPts),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16 })
);
tilt.add(ring);

const orbit = new THREE.Group(); // 이 그룹이 돌면서 시간이 흐름
tilt.add(orbit);

// 달 → 궤도 위 각도 (12칸 중 하나)
const angleOf = (m) => -((m - 1) / 12) * Math.PI * 2 + Math.PI * 0.5;

// 방학 달(1, 2, 7, 8월)은 희미한 점으로만 표시
const tickGeo = new THREE.SphereGeometry(0.06, 8, 8);
const tickMat = new THREE.MeshBasicMaterial({ color: 0x8b8fa8, transparent: true, opacity: 0.45 });
for (let m = 1; m <= 12; m++) {
  if (MONTHS.some((d) => d.month === m)) continue;
  const a = angleOf(m);
  const tick = new THREE.Mesh(tickGeo, tickMat);
  tick.position.set(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R);
  orbit.add(tick);
}

// ---------- 행성(달) ----------
const planets = [];
const indexLinks = new Map();
document.querySelectorAll('.month-index a').forEach((a) => indexLinks.set(a.dataset.key, a));

MONTHS.forEach((d) => {
  const a = angleOf(d.month);
  const holder = new THREE.Group();
  holder.position.set(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R);
  orbit.add(holder);

  const color = new THREE.Color(d.color);
  const planet = buildPlanet(d, GLOW);
  planet.form.scale.setScalar(1.45);
  planet.hit.scale.setScalar(1.45);
  planet.hit.userData.key = d.key;
  holder.add(planet.holder);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.setScalar(2.4);
  holder.add(glow);

  const el = document.createElement('div');
  el.className = 'planet-label';
  el.innerHTML = `<b style="color:${d.color}">${d.month}월</b><span>${d.keyword}</span>`;
  const label = new CSS2DObject(el);
  label.position.set(0, -1.3, 0);
  holder.add(label);

  planets.push({ d, holder, planet, glow, el, scale: 1 });
});

// ---------- 마우스: 가리키기, 클릭해서 들어가기 ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(9, 9);
let hovered = null;
let linkHover = null;

window.addEventListener('pointermove', (e) => {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
});

// 고른 행성으로 카메라가 날아가 빨려 들어감
let flight = null;
const tmpV = new THREE.Vector3();
function goTo(key) {
  if (flight) return;
  const p = planets.find((q) => q.d.key === key);
  const target = p.holder.getWorldPosition(new THREE.Vector3());
  const from = camera.position.clone();
  const to = target.clone().add(tmpV.copy(from).sub(target).normalize().multiplyScalar(1.7));
  flight = { t: 0, from, to, target, look0: controls.target.clone(), p };
  controls.enabled = false;
  snd.emit('enter', p);
  setTimeout(() => leave(`months/${key}.html`, { color: p.d.color }), reduced ? 0 : 420);
}

let downX = 0, downY = 0;
canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
canvas.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return; // 드래그는 무시
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  const hit = pick();
  if (hit) goTo(hit.d.key);
});

indexLinks.forEach((a, key) => {
  a.addEventListener('mouseenter', () => { linkHover = key; });
  a.addEventListener('mouseleave', () => { linkHover = null; });
  a.addEventListener('focus', () => { linkHover = key; });
  a.addEventListener('blur', () => { linkHover = null; });
  a.addEventListener('click', (e) => { e.preventDefault(); goTo(key); });
});

function pick() {
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(planets.map((p) => p.planet.hit), false);
  return hits.length ? planets.find((p) => p.planet.hit === hits[0].object) : null;
}

// ---------- 크기 조절 ----------
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  labelRenderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// 뒤로 가기로 돌아오면 날아가던 카메라를 제자리로
window.addEventListener('pageshow', (e) => {
  if (!e.persisted || !flight) return;
  camera.position.copy(flight.from);
  controls.target.copy(flight.look0);
  controls.enabled = true;
  flight = null;
});

// ---------- 소리: 우주의 잔잔한 울림, 행성을 가리키면 그 달의 음, 들어갈 때 빨려 드는 소리 ----------
const NOTES = { '03': 'A4', '04': 'B4', '05': 'C#5', '06': 'E5', '09': 'F#5', '10': 'A5', '11': 'B5', '12': 'C#6' };
const snd = useSound((A) => {
  const pad = A.pad({ freqs: [hz('A2'), hz('E3'), hz('B3'), hz('C#4')], gain: 0.035, cutoff: 650, detune: 7, rev: 0.7 });
  return {
    tick(dt, s) { pad.cutoff(560 + Math.sin(s.t * 0.13) * 160 + (s.focus ? 260 : 0), 0.8); },
    hover(p, x) {
      if (!A.every('hover', 0.12)) return;
      const f = hz(NOTES[p.d.key]);
      A.tone(f, { gain: 0.05, decay: 1.8, pan: x * 0.6, rev: 0.6 });
      A.tone(f * 2, { type: 'triangle', gain: 0.012, decay: 1.1, pan: x * 0.6, rev: 0.6 });
    },
    enter(p) {
      const f = hz(NOTES[p.d.key]);
      A.noise({ type: 'bandpass', freq: 300, sweepTo: 3200, Q: 0.8, gain: 0.11, attack: 0.5, decay: 0.7, rev: 0.5 });
      A.tone(f / 2, { type: 'triangle', gain: 0.06, attack: 0.3, decay: 0.9, glideTo: f * 2, glide: 1.1, rev: 0.6 });
      pad.gain(0, 0.3);
    },
  };
});
let lastFocus = null;

// ---------- 반복 ----------
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const timer = new THREE.Timer();
timer.connect(document);

let shown = false;
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 1 / 30);
  const t = timer.getElapsed();

  hovered = flight ? null : pick();
  const focusKey = flight ? flight.p.d.key : hovered ? hovered.d.key : linkHover;
  canvas.style.cursor = hovered ? 'pointer' : 'grab';
  if (focusKey !== lastFocus && focusKey && !flight) {
    const p = planets.find((q) => q.d.key === focusKey);
    snd.emit('hover', p, tmpV.copy(p.holder.getWorldPosition(tmpV)).project(camera).x);
  }
  lastFocus = focusKey;
  snd.tick(dt, { t, focus: !!focusKey });

  // 무언가를 가리키는 동안에는 공전을 멈춰 누르기 쉽게
  if (!focusKey && !reduced) orbit.rotation.y += ORBIT_SPEED * dt;

  planets.forEach((p, i) => {
    const active = p.d.key === focusKey;
    p.scale = THREE.MathUtils.lerp(p.scale, active ? 1.4 : 1, 1 - Math.exp(-10 * dt));
    p.planet.holder.scale.setScalar(p.scale);
    p.planet.update(dt, t);
    p.glow.scale.setScalar(2.4 * p.scale * (1 + Math.sin(t * 1.5 + i) * 0.06));
    p.glow.material.opacity = active ? 0.2 : 0.1;
    p.el.classList.toggle('active', active);
    indexLinks.get(p.d.key)?.classList.toggle('active', active);
  });

  core.scale.setScalar(1 + Math.sin(t * 1.2) * 0.03); // 마음의 맥박
  if (flight) {
    flight.t += dt;
    const k = Math.min(flight.t / 1.15, 1);
    const ease = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(flight.from, flight.to, ease);
    controls.target.lerpVectors(flight.look0, flight.target, 1 - Math.pow(1 - Math.min(flight.t / 0.55, 1), 3));
    camera.lookAt(controls.target);
  } else controls.update(dt);
  composer.render();
  labelRenderer.render(scene, camera);
  if (!shown) { shown = true; arrive(); }
});
