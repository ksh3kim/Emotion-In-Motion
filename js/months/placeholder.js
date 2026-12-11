// 아직 만들지 않은 달의 임시 화면 (해당 월 작업 시 XX.js로 교체)
import * as THREE from 'three';
import { createStage, addStarfield } from '../stage.js';

const stage = createStage({ cameraPos: [0, 0, 4], bloom: { strength: 0.6, radius: 0.5, threshold: 0.5 } });
const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#ffffff';
stage.scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const light = new THREE.DirectionalLight(0xffffff, 2);
light.position.set(3, 3, 4);
stage.scene.add(light);
addStarfield(stage.scene);

const planet = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.8, 3),
  new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.25, roughness: 0.6, wireframe: true })
);
stage.scene.add(planet);
stage.run((dt) => { planet.rotation.y += dt * 0.3; planet.rotation.x += dt * 0.1; });
