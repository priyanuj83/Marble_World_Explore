import * as THREE from "three";
import { SplatMesh } from "@sparkjsdev/spark";
import { loadColliderMesh, createGroundPlane } from "./physics.js";

/**
 * Load the Gaussian splat world and its collider mesh.
 * Falls back to a flat ground plane if assets aren't found.
 */
export async function loadSplatWorld(scene, physics, config, renderer) {
  // --- Load Gaussian Splat world ---
  try {
    const splat = new SplatMesh({ url: config.splatWorld });
    await splat.initialized;
    scene.add(splat);
    console.log("Splat world loaded:", config.splatWorld);
  } catch (err) {
    console.warn(
      `Could not load splat world at "${config.splatWorld}".`,
      "Place your .spz/.ply/.splat file in public/worlds/.",
      err.message
    );
  }

  // --- Visual ground plane to hide the void below the splat shell ---
  const groundGeo = new THREE.PlaneGeometry(500, 500);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshBasicMaterial({ color: 0x1a1208, side: THREE.DoubleSide });
  const visualGround = new THREE.Mesh(groundGeo, groundMat);
  visualGround.position.y = -1;
  scene.add(visualGround);

  // --- Load collider mesh ---
  try {
    const colliders = await loadColliderMesh(physics, config.colliderMesh, false);
    scene.add(colliders);
    console.log("Collider mesh loaded:", config.colliderMesh);
  } catch (err) {
    console.warn(
      `Could not load collider mesh at "${config.colliderMesh}".`,
      "Falling back to ground plane.",
      err.message
    );
    const ground = createGroundPlane(physics);
    scene.add(ground);
  }
}
