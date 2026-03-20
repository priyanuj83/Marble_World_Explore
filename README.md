# Marble × MeshyAI Explorer

A starter project for exploring a **Marble Labs** Gaussian splat 3D world with a walkable **MeshyAI** character. Built with **Spark.js**, **Three.js**, and **Rapier** physics.

![Milky Way Mountain Path](https://img.shields.io/badge/3D_World-Gaussian_Splats-blueviolet) ![Character](https://img.shields.io/badge/Character-FBX_Animated-green) ![Physics](https://img.shields.io/badge/Physics-Rapier_WASM-orange)

---

## Overview

This project combines three technologies to create an explorable 3D world:

1. **Marble Labs** generates photorealistic 3D environments as Gaussian splats (`.spz` files)
2. **MeshyAI** (or similar) creates animated 3D character models (`.fbx`/`.glb` files)
3. **This starter project** ties them together — letting you walk a character through the splat world with full physics collision

---

## Setup

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+)
- A Gaussian splat world from [Marble Labs](https://www.marble.wiki/)
- A 3D character model from [MeshyAI](https://www.meshy.ai/) or [Mixamo](https://www.mixamo.com/)

### Installation

```bash
git clone <repo-url>
cd Marble_MeshyAI
npm install
npm run dev
```

The app runs at `http://localhost:5173`.

### Adding Your Assets

#### Step 1: Gaussian Splat World (Marble Labs)

1. Go to [Marble Labs](https://www.marble.wiki/) and generate a 3D world
2. Download the **`.spz`** file (the Gaussian splat world)
3. Download the **collider mesh** (`.glb`) — this is a simplified version of the world geometry used for physics collision
4. Place both files in the `public/worlds/` directory:
   ```
   public/worlds/world.spz       ← splat world
   public/worlds/collider.glb    ← collision mesh
   ```

#### Step 2: 3D Character (MeshyAI / Mixamo)

1. Create or download a 3D character with animations
2. You need separate files for each animation state:
   ```
   public/models/Man_Idle.fbx
   public/models/Man_Walking.fbx
   public/models/Man_Running.fbx
   public/models/Man_Talking.fbx
   ```
3. FBX and GLB formats are both supported

#### Step 3: Configure (optional)

Edit the `CONFIG` object in `src/main.js` if your filenames or spawn position differ:

```js
const CONFIG = {
  splatWorld: "/worlds/world.spz",
  colliderMesh: "/worlds/collider.glb",
  characterIdle: "/models/Man_Idle.fbx",
  characterWalk: "/models/Man_Walking.fbx",
  characterRun: "/models/Man_Running.fbx",
  characterTalk: "/models/Man_Talking.fbx",
  spawnPosition: new THREE.Vector3(0, 2, 0),
  gravity: -20,
};
```

---

## Controls

| Key | Action |
|-----|--------|
| `W` `A` `S` `D` / Arrow keys | Move |
| `Shift` + Move | Run |
| `Space` | Jump |
| `T` | Talk animation |
| Mouse (pointer locked) | Look around |
| Right-click drag | Look around (fallback) |
| Left-click | Lock cursor |

---

## Project Structure

```
├── public/
│   ├── models/              ← Character FBX/GLB files (animations)
│   └── worlds/              ← Splat world (.spz) + collider mesh (.glb)
├── src/
│   ├── main.js              ← Entry point, config, game loop
│   ├── world.js             ← Splat world loading + visual ground plane
│   ├── character.js         ← FBX character loader, animation blending, physics body
│   ├── controls.js          ← WASD + mouse input, pointer lock
│   └── physics.js           ← Rapier physics init, trimesh collider builder
├── index.html               ← Loading screen + game-style HUD
├── package.json
└── README.md
```

---

## How the Pipeline Works

### The Problem

Marble Labs generates stunning 3D worlds using **Gaussian Splatting** — a technique that represents scenes as millions of tiny 3D Gaussians (colored blobs) rather than traditional polygon meshes. This creates photorealistic visuals, but there's a catch: **Gaussian splats have no geometry**. They're purely visual. You can't collide with them, walk on them, or interact with them physically.

### The Solution

This project bridges that gap with a three-layer architecture:

```
┌─────────────────────────────────────────────┐
│  Visual Layer (Spark.js)                    │
│  → Renders .spz Gaussian splat world        │
│  → Photorealistic but no geometry           │
├─────────────────────────────────────────────┤
│  Physics Layer (Rapier)                     │
│  → Loads collider mesh (.glb) as trimesh    │
│  → Invisible but provides solid collision   │
│  → Character uses kinematic capsule body    │
├─────────────────────────────────────────────┤
│  Character Layer (Three.js + FBX)           │
│  → Animated 3D character model              │
│  → Synced to physics body position          │
│  → Animation state machine (idle/walk/run)  │
└─────────────────────────────────────────────┘
```

### Step-by-Step Flow

1. **Rapier physics** initializes with gravity
2. **Spark.js** loads and renders the `.spz` Gaussian splat world (visual only)
3. The **collider mesh** (a simplified `.glb` of the world) is loaded and converted into Rapier trimesh colliders (invisible but solid)
4. The **character FBX** is loaded with separate animation files for idle, walk, run, and talk
5. A **kinematic capsule** physics body is created for the character, driven by Rapier's built-in character controller
6. Each frame:
   - Physics world steps
   - Player input is read and converted to camera-relative movement
   - The character controller computes collision-corrected movement
   - The character model is synced to the physics body position
   - Animations blend based on movement state
   - The third-person camera follows the character

---

## Technology Deep Dive

### Three.js — 3D Rendering Engine

[Three.js](https://threejs.org/) is the foundation of the rendering pipeline. It provides:

- **WebGL abstraction** — scene graph, cameras, lights, materials, and mesh rendering
- **GLTFLoader / FBXLoader** — for loading 3D models and animations
- **AnimationMixer** — blends between animation clips (idle ↔ walk ↔ run) with crossfade
- **Render loop** — drives the frame-by-frame update cycle

In this project, Three.js handles everything *except* the Gaussian splat rendering — the character model, lighting, camera, and the visual ground plane all go through Three.js.

### Spark.js — Gaussian Splat Renderer

[Spark.js](https://sparkjs.dev/) (`@sparkjsdev/spark`) is a specialized renderer built on top of Three.js for **3D Gaussian Splatting**. Key concepts:

- **`SparkRenderer`** — extends `THREE.Mesh` and hooks into Three.js's render pipeline. It handles sorting and rendering millions of Gaussians efficiently on the GPU
- **`SplatMesh`** — loads a `.spz` / `.ply` / `.splat` file and represents it as a Three.js object that can be added to the scene
- **`.spz` format** — Niantic's compressed Gaussian splat format (~10x smaller than `.ply` with minimal quality loss). Spark.js decodes it natively via WASM
- **No geometry** — splats are point-based, not mesh-based. They look photorealistic but have no collision surface, which is why we need a separate collider mesh

```js
// How Spark.js integrates with Three.js
const spark = new SparkRenderer({ renderer });  // wraps the WebGL renderer
scene.add(spark);                                 // adds to Three.js scene

const splat = new SplatMesh({ url: "/world.spz" });
await splat.initialized;                          // async load + decode
scene.add(splat);                                 // renders as part of scene
```

### Rapier — Physics Engine

[Rapier](https://rapier.rs/) (`@dimforge/rapier3d-compat`) is a WASM-based physics engine. In this project it provides:

- **Trimesh colliders** — the collider `.glb` mesh is decomposed into triangles and registered as static physics bodies
- **Kinematic character controller** — handles ground detection, autostep (walking up small ledges), and ground snapping
- **Capsule collider** — the character's physics shape, simple and efficient for humanoid characters

### Animation System

The character uses separate FBX files for each animation state. Root motion (translation baked into the animation) is stripped so that movement is driven entirely by the physics engine:

```
Input → Physics Controller → Body Position → Model Synced to Body
                                             ↓
                              Animation State Machine
                              idle ↔ walk ↔ run ↔ talk
```

---

## Collider Mesh Tips

Since Gaussian splats have no geometry, the collider mesh is critical for a good experience:

- Download the **collider mesh** directly from Marble Labs when available
- Alternatively, create collision geometry manually in [Blender](https://www.blender.org/) to match the world layout
- Keep it **low-poly** — only floors, walls, ramps, and barriers. No visual detail needed
- Ensure the collider mesh **aligns** with the splat world. Misalignment = walking through walls or floating above ground
- Test alignment by temporarily setting `visible: true` in `loadColliderMesh()` to see the green wireframe overlay

---

## Customization

### Character Size

Edit `CHARACTER_HEIGHT` in `src/character.js`:

```js
const CHARACTER_HEIGHT = 1.0;  // height in world units
```

### Camera Distance

```js
const CAMERA_DISTANCE = 5;    // distance behind character
const CAMERA_HEIGHT = 2.5;    // height above character
```

### Movement Speed

```js
const WALK_SPEED = 3;
const RUN_SPEED = 7;
const JUMP_FORCE = 8;
```

### Spawn Position

Edit `spawnPosition` in the `CONFIG` object in `src/main.js`.

---

## Tech Stack

| Technology | Role | Package |
|-----------|------|---------|
| [Three.js](https://threejs.org/) | 3D rendering, model loading, animation | `three` |
| [Spark.js](https://sparkjs.dev/) | Gaussian splat rendering | `@sparkjsdev/spark` |
| [Rapier](https://rapier.rs/) | Physics engine (WASM) | `@dimforge/rapier3d-compat` |
| [Vite](https://vitejs.dev/) | Dev server + bundler | `vite` |

---

## License

MIT
