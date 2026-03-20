import * as THREE from "three";
import { SparkRenderer } from "@sparkjsdev/spark";
import { initPhysics } from "./physics.js";
import { createCharacter } from "./character.js";
import { loadSplatWorld } from "./world.js";
import { setupControls } from "./controls.js";

const CONFIG = {
  // -- Drop your files into public/ and update these paths --
  splatWorld: "/worlds/world.spz",
  colliderMesh: "/worlds/collider.glb",
  characterIdle: "/models/Man_Idle.fbx",
  characterWalk: "/models/Man_Walking.fbx",
  characterRun: "/models/Man_Running.fbx",
  characterTalk: "/models/Man_Talking.fbx",
  spawnPosition: new THREE.Vector3(0, 2, 0),
  gravity: -20,
};

async function main() {
  // --- Renderer ---
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  document.body.appendChild(renderer.domElement);

  // --- Scene & Camera ---
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a12);

  // --- Spark Renderer (Gaussian Splat engine) ---
  const spark = new SparkRenderer({ renderer });
  scene.add(spark);
  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
  );

  // --- Lighting ---
  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(10, 20, 10);
  scene.add(ambient, sun);

  // --- Progress tracking ---
  const progress = { loaded: 0, total: 3 };
  const updateProgress = () => {
    const pct = Math.round((progress.loaded / progress.total) * 100);
    document.getElementById("load-progress").style.width = `${pct}%`;
    if (progress.loaded >= progress.total) {
      document.getElementById("loading").classList.add("hidden");
    }
  };
  const tick = () => {
    progress.loaded++;
    updateProgress();
  };

  // --- Initialize physics (Rapier) ---
  const physics = await initPhysics(CONFIG.gravity);
  tick();

  // --- Load Gaussian splat world + collider ---
  await loadSplatWorld(scene, physics, CONFIG, renderer);
  tick();

  // --- Load character ---
  const character = await createCharacter(scene, physics, CONFIG);
  tick();

  // --- Controls ---
  const controls = setupControls(renderer.domElement);

  // --- Resize handler ---
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // --- Game loop ---
  const clock = new THREE.Clock();
  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);

    // Step physics
    physics.world.step();

    // Update character (movement + physics)
    character.update(dt, controls, camera);

    // Update camera to follow character
    character.updateCamera(camera, controls);

    renderer.render(scene, camera);
  }

  loop();
}

main().catch((err) => {
  console.error("Failed to start:", err);
  document.getElementById("loading").innerHTML = `
    <div style="color:#f66">Failed to load. Check console for details.</div>
    <div style="margin-top:8px;font-size:12px;color:#999">${err.message}</div>
  `;
});
