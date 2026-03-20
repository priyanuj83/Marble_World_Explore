import * as THREE from "three";
import { FBXLoader } from "three/addons/loaders/FBXLoader.js";
import RAPIER from "@dimforge/rapier3d-compat";

const WALK_SPEED = 3;
const RUN_SPEED = 7;
const JUMP_FORCE = 8;
const CAMERA_DISTANCE = 5;
const CAMERA_HEIGHT = 2.5;
const CAPSULE_RADIUS = 0.3;
const CAPSULE_HALF_HEIGHT = 0.5;
const CHARACTER_HEIGHT = 1.0; // target height in world units (adjust to taste)

/**
 * Strip root motion from an animation clip by removing position tracks
 * on the root bone (usually "mixamorigHips" or the first bone).
 * This prevents the animation from fighting with physics-driven movement.
 */
function stripRootMotion(clip) {
  clip.tracks = clip.tracks.filter((track) => {
    // Remove position tracks on the root/hips bone — keep only rotation
    const isPositionTrack = track.name.endsWith(".position");
    const isRootBone =
      track.name.includes("Hips") ||
      track.name.includes("Root") ||
      track.name.includes("mixamorig");
    return !(isPositionTrack && isRootBone);
  });
  return clip;
}

export async function createCharacter(scene, physics, config) {
  const loader = new FBXLoader();
  let model = null;
  let mixer = null;
  const actions = {};
  let currentAction = null;
  let modelYOffset = 0;

  try {
    // Load the base model from idle FBX (includes skeleton + mesh)
    model = await loader.loadAsync(config.characterIdle);

    // Compute bounding box at original scale
    model.updateMatrixWorld(true);
    model.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        if (child.geometry) child.geometry.computeBoundingBox();
      }
    });
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const min = box.min;

    // Scale model to target height
    const scaleFactor = size.y > 0 ? CHARACTER_HEIGHT / size.y : 0.01;
    model.scale.setScalar(scaleFactor);

    // Calculate Y offset so feet sit exactly on the ground
    // min.y * scaleFactor gives us how far below origin the feet are
    modelYOffset = -min.y * scaleFactor;

    console.log(
      `Character: raw height=${size.y.toFixed(2)}, scale=${scaleFactor.toFixed(4)}, ` +
      `final height=${CHARACTER_HEIGHT}, footOffset=${modelYOffset.toFixed(3)}`
    );

    scene.add(model);

    mixer = new THREE.AnimationMixer(model);

    // Register idle animation (strip root motion)
    if (model.animations.length > 0) {
      stripRootMotion(model.animations[0]);
      actions.idle = mixer.clipAction(model.animations[0]);
    }

    // Load additional animation FBX files
    const animFiles = {
      walk: config.characterWalk,
      run: config.characterRun,
      talk: config.characterTalk,
    };

    const loadPromises = Object.entries(animFiles).map(async ([name, url]) => {
      try {
        const anim = await loader.loadAsync(url);
        if (anim.animations.length > 0) {
          stripRootMotion(anim.animations[0]);
          actions[name] = mixer.clipAction(anim.animations[0]);
        }
      } catch (err) {
        console.warn(`Could not load ${name} animation:`, err.message);
      }
    });
    await Promise.all(loadPromises);

    // Start with idle
    if (actions.idle) {
      actions.idle.play();
      currentAction = actions.idle;
    }

    console.log("Character loaded with animations:", Object.keys(actions).join(", "));
  } catch (err) {
    console.warn("Could not load character FBX. Using capsule placeholder.", err.message);
    const geo = new THREE.CapsuleGeometry(CAPSULE_RADIUS, CAPSULE_HALF_HEIGHT * 2, 8, 16);
    const mat = new THREE.MeshStandardMaterial({ color: 0x4488ff });
    model = new THREE.Mesh(geo, mat);
    model.castShadow = true;
    scene.add(model);
  }

  // --- Physics body (kinematic capsule) ---
  const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(
    config.spawnPosition.x,
    config.spawnPosition.y,
    config.spawnPosition.z
  );
  const body = physics.world.createRigidBody(bodyDesc);
  const colliderDesc = RAPIER.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS);
  physics.world.createCollider(colliderDesc, body);

  // --- Character controller ---
  const controller = physics.createCharacterController();

  // --- State ---
  let verticalVelocity = 0;
  let isGrounded = false;
  const _moveDir = new THREE.Vector3();
  const _forward = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _desiredMovement = new THREE.Vector3();

  function playAnimation(name) {
    if (!mixer || !actions[name]) return;
    const action = actions[name];
    if (action === currentAction) return;
    if (currentAction) currentAction.fadeOut(0.2);
    action.reset().fadeIn(0.2).play();
    currentAction = action;
  }

  function update(dt, controls, camera) {
    if (mixer) mixer.update(dt);

    // Get camera-relative directions
    _forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    _forward.y = 0;
    _forward.normalize();
    _right.crossVectors(_forward, THREE.Object3D.DEFAULT_UP).normalize();

    // Build movement vector from input
    _moveDir.set(0, 0, 0);
    if (controls.keys.forward) _moveDir.add(_forward);
    if (controls.keys.backward) _moveDir.sub(_forward);
    if (controls.keys.left) _moveDir.sub(_right);
    if (controls.keys.right) _moveDir.add(_right);

    const isMoving = _moveDir.lengthSq() > 0.001;
    const isRunning = controls.keys.run && isMoving;
    const speed = isRunning ? RUN_SPEED : WALK_SPEED;

    if (isMoving) {
      _moveDir.normalize();
      // Rotate model to face movement direction
      const angle = Math.atan2(_moveDir.x, _moveDir.z);
      if (model) {
        model.rotation.y = angle;
      }
    }

    // Animation state machine
    if (controls.keys.talk && !isMoving) {
      playAnimation("talk");
    } else if (isRunning) {
      playAnimation("run");
    } else if (isMoving) {
      playAnimation("walk");
    } else {
      playAnimation("idle");
    }

    // Gravity + jump
    if (isGrounded && controls.keys.jump) {
      verticalVelocity = JUMP_FORCE;
      isGrounded = false;
    }
    verticalVelocity += physics.world.gravity.y * dt;

    // Compute desired movement
    _desiredMovement.copy(_moveDir).multiplyScalar(speed * dt);
    _desiredMovement.y = verticalVelocity * dt;

    // Use Rapier character controller
    const collider = body.collider(0);
    controller.computeColliderMovement(collider, _desiredMovement);
    const corrected = controller.computedMovement();

    // Apply movement
    const pos = body.translation();
    body.setNextKinematicTranslation({
      x: pos.x + corrected.x,
      y: pos.y + corrected.y,
      z: pos.z + corrected.z,
    });

    // Ground check
    isGrounded = controller.computedGrounded();
    if (isGrounded && verticalVelocity < 0) {
      verticalVelocity = 0;
    }

    // Sync model to physics body — place feet on ground
    const p = body.translation();
    if (model) {
      model.position.set(
        p.x,
        p.y - CAPSULE_HALF_HEIGHT - CAPSULE_RADIUS + modelYOffset,
        p.z
      );
    }
  }

  function updateCamera(camera, controls) {
    const pos = body.translation();

    const phi = controls.pitch;
    const theta = controls.yaw;

    camera.position.set(
      pos.x + CAMERA_DISTANCE * Math.sin(theta) * Math.cos(phi),
      pos.y + CAMERA_HEIGHT + CAMERA_DISTANCE * Math.sin(phi),
      pos.z + CAMERA_DISTANCE * Math.cos(theta) * Math.cos(phi)
    );
    camera.lookAt(pos.x, pos.y + 1, pos.z);
  }

  return { model, body, update, updateCamera };
}
