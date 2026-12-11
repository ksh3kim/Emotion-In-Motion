// 모든 월 페이지가 함께 쓰는 무대(렌더러·카메라·컨트롤·마우스·재시작) 설정입니다.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createStage({
  cameraPos = [0, 0, 5],
  fov = 45,
  background = 0x05050a,
  bloom = null, // { strength, radius, threshold }
  minDistance = 2,
  maxDistance = 16,
  shiftX = 0.12, // 작품을 화면 오른쪽으로 살짝 옮겨 왼쪽 글과 겹치지 않게
} = {}) {
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);

  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 300);
  camera.position.set(...cameraPos);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = minDistance;
  controls.maxDistance = maxDistance;
  controls.rotateSpeed = 0.6;

  let composer = null;
  let bloomPass = null;
  if (bloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), bloom.strength ?? 0.8, bloom.radius ?? 0.5, bloom.threshold ?? 0.6);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (w > 720 && shiftX) camera.setViewOffset(w, h, -w * shiftX, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- 마우스 ----------
  const pointer = new THREE.Vector2();
  let pointerActive = false;
  window.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    pointerActive = true;
  });
  document.addEventListener('pointerleave', () => { pointerActive = false; });

  const raycaster = new THREE.Raycaster();
  const plane = new THREE.Plane();
  const camDir = new THREE.Vector3();
  // 카메라를 마주 보는 평면(컨트롤 중심을 지남) 위의 마우스 위치
  function pointerOnPlane(out = new THREE.Vector3()) {
    if (!pointerActive) return null;
    camera.getWorldDirection(camDir);
    plane.setFromNormalAndCoplanarPoint(camDir, controls.target);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.ray.intersectPlane(plane, out);
  }

  // ---------- 클릭(드래그와 구분)은 각 달의 작품이 정함, R 키 = 처음부터 다시 ----------
  const clickHandlers = [];
  const restartHandlers = [];
  let downX = 0, downY = 0;
  canvas.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) < 6) clickHandlers.forEach((fn) => fn(e));
  });
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'r' || e.key === 'R' || e.key === 'ㄱ') && !e.metaKey && !e.ctrlKey) restartHandlers.forEach((fn) => fn());
  });
  const onClick = (fn) => clickHandlers.push(fn);
  const onRestart = (fn) => restartHandlers.push(fn);

  // ---------- 글 숨기기 버튼, 페이지 전환 효과 ----------
  const toggle = document.querySelector('[data-toggle-text]');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const hidden = document.body.classList.toggle('text-hidden');
      toggle.textContent = hidden ? '글 보기' : '글 숨기기';
      toggle.setAttribute('aria-pressed', String(hidden));
    });
  }
  document.querySelectorAll('a[href]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      document.body.classList.add('leaving');
      setTimeout(() => { location.href = a.href; }, 350);
    });
  });
  window.addEventListener('pageshow', () => document.body.classList.remove('leaving'));
  requestAnimationFrame(() => document.body.classList.add('ready'));

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 반복 실행 ----------
  const timer = new THREE.Timer();
  timer.connect(document);
  // 주소 뒤에 ?at=7 을 붙이면 7초 뒤 장면부터 볼 수 있음 (확인용)
  const skipTo = Number(new URLSearchParams(location.search).get('at')) || 0;
  function run(update) {
    for (let s = 0; s < skipTo; s += 1 / 30) { update(1 / 30, s); controls.update(1 / 30); }
    renderer.setAnimationLoop((time) => {
      timer.update(time);
      const dt = Math.min(timer.getDelta(), 1 / 30) * (reducedMotion ? 0.35 : 1);
      update(dt, timer.getElapsed());
      controls.update(dt);
      if (composer) composer.render();
      else renderer.render(scene, camera);
    });
  }

  return { THREE, renderer, scene, camera, controls, composer, bloomPass, pointer, pointerOnPlane, onClick, onRestart, run, reducedMotion };
}

// 은은한 배경 별 (공통)
export function addStarfield(scene, { count = 900, inner = 18, outer = 60, size = 0.08, opacity = 0.55 } = {}) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = inner + Math.random() * (outer - inner);
    const u = Math.random() * 2 - 1;
    const th = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    pos.set([r * s * Math.cos(th), r * u, r * s * Math.sin(th)], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xc9cbe0, size, sizeAttenuation: true, transparent: true, opacity, depthWrite: false });
  const stars = new THREE.Points(geo, mat);
  scene.add(stars);
  return stars;
}
