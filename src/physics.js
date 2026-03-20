import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export async function initPhysics(gravity = -20) {
  await RAPIER.init();

  const world = new RAPIER.World({ x: 0, y: gravity, z: 0 });

  return {
    RAPIER,
    world,
    createCharacterController() {
      const controller = world.createCharacterController(0.02); // skin width
      controller.enableAutostep(0.4, 0.2, true); // max height, min width, include dynamic
      controller.enableSnapToGround(0.3);
      controller.setApplyImpulsesToDynamicBodies(true);
      return controller;
    },
  };
}

/**
 * Load a GLB file and create trimesh colliders from all its meshes.
 * The collider mesh should be a simplified version of the world geometry.
 */
export async function loadColliderMesh(physics, url, visible = false) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  const colliderGroup = new THREE.Group();
  colliderGroup.name = "colliders";

  gltf.scene.traverse((child) => {
    if (!child.isMesh) return;

    child.updateWorldMatrix(true, false);
    const geo = child.geometry.clone();
    geo.applyMatrix4(child.matrixWorld);

    // Ensure we have an indexed geometry
    if (!geo.index) {
      const pos = geo.attributes.position;
      const indices = [];
      for (let i = 0; i < pos.count; i++) indices.push(i);
      geo.setIndex(indices);
    }

    const vertices = new Float32Array(geo.attributes.position.array);
    const indices = new Uint32Array(geo.index.array);

    const bodyDesc = RAPIER.RigidBodyDesc.fixed();
    const body = physics.world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.trimesh(vertices, indices);
    physics.world.createCollider(colliderDesc, body);

    if (visible) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x00ff00,
        wireframe: true,
        transparent: true,
        opacity: 0.15,
      });
      const mesh = new THREE.Mesh(geo, mat);
      colliderGroup.add(mesh);
    }
  });

  return colliderGroup;
}

/**
 * Create a simple ground plane collider as a fallback
 * (used when no collider mesh is provided)
 */
export function createGroundPlane(physics, size = 100) {
  const bodyDesc = RAPIER.RigidBodyDesc.fixed();
  const body = physics.world.createRigidBody(bodyDesc);
  const colliderDesc = RAPIER.ColliderDesc.cuboid(size / 2, 0.1, size / 2);
  physics.world.createCollider(colliderDesc, body);

  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x444444 });
  return new THREE.Mesh(geo, mat);
}
