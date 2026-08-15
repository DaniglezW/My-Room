# My Room

Interactive isometric room portfolio (React + Vite + React Three Fiber).

The 3D room itself comes from a Blender export. Interaction, camera, lights, and UI stay in code.

## Setup

```bash
npm install
npm run dev
```

## Blender source

Working file:

```text
blender/my-room.blend
```

Includes desk + lava lamps, warm lighting (desk spot, lava, monitors, rim), emissive materials, and a 120-frame loop (lava / screens).

## Add / update the room GLB

1. In Blender, parent interactive parts under empties named exactly:
   - `Interact_Monitors` → Portfolio
   - `Interact_Laptop` → Projects
   - `Interact_Frames` → About
2. Export as **glTF Binary (`.glb`)** with meshes, materials, lights, and animations.
3. Save the file as:

```text
public/models/room.glb
```

4. Reload the app. Camera framing lives in `src/config/roomModel.ts` if you need to tweak angles after import.

## Scripts

- `npm run dev` — local server
- `npm run build` — production build
