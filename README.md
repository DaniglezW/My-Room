# My Room

Interactive 3D bedroom portfolio — a Blender scene dropped into a cyber void, with live lighting and a fake Windows desktop that actually works.

Full-stack developer at Atos/Eviden. Microservices by day, this room after midnight.

**EN / ES** · React · Vite · React Three Fiber · Three.js · Blender

## Features

- **Enter gate** — boot screen, language toggle, night radio
- **Desk** — sit down at the left monitor. CV, mail, terminal, projects, sticky note
- **Notebook** — draw on the desk pad (saved in this browser)
- **Decorations** — zoom the shelves (books, plant, Eevee)
- **Hobbies** — posters above the bed
- **Toys** — lava lamp palette, desk lamp, coffee mug, spinning chair
- **Lights** — ceiling switch (“Hágase la luz”)
- **Door** — leave the room, back to the title screen
- **Void** — drag to peek, scroll to pull back

## Stack

| Layer | Tech |
| --- | --- |
| App | React 19, TypeScript, Vite 7 |
| 3D | Three.js, React Three Fiber, Drei |
| Scene | Blender → `public/models/room.glb` |
| Deploy | Vercel (static) |

## Setup

Needs **Node 20+**.

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

```bash
npm run build     # production build
npm run preview   # serve dist locally
```

## Deploy (Vercel)

1. Push this repo to GitHub (already: [DaniglezW/My-Room](https://github.com/DaniglezW/My-Room)).
2. [Import the project](https://vercel.com/new) on Vercel.
3. Framework preset: **Vite**. Build command `npm run build`, output `dist`.
4. Deploy.

No env vars. The GLB is ~80 MB — keep it under Vercel’s 100 MB file limit.

After a model change, bump the cache query in `src/config/roomModel.ts` (`ROOM_MODEL_URL = '/models/room.glb?v=…'`).

## Interactions (Blender names)

Parent interactive meshes under empties named **exactly**:

| Empty | In the app |
| --- | --- |
| `Interact_Monitors` | Desk / Windows desktop |
| `Interact_Laptop` | Side quests (optional) |
| `Interact_Frames` | Shelves / decorations |
| `Interact_BedFrames` | Posters / hobbies |

Also wired by mesh name: shelf boards, `ShelfBook_*`, `Plant_Shelf`, `Figurine_Eevee`, lamps, mug, chair, door, light switch.

The procedural notebook is **not** in the GLB; it is spawned in code (`src/components/scene/DeskNotebook.tsx`).

## Update the room model

1. Open the Blender source (kept **out of git** — the `.blend` is larger than GitHub’s 100 MB limit):

   ```text
   blender/my-room.blend
   ```

2. Export **glTF Binary (`.glb`)** with meshes, materials, and (if you use them) lights / animations.
3. Replace:

   ```text
   public/models/room.glb
   ```

4. Reload. Camera framing lives in `src/config/roomModel.ts`.

## Project layout

```text
public/
  models/room.glb      # Blender export
  images/              # posters + monitor textures
  audio/               # night radio + mug sip
src/
  components/scene/    # R3F room, camera, lights, void
  components/desktop/  # fake Windows on the left monitor
  components/ui/       # enter gate + hover titles
  config/              # camera, hotspots, desktop profile
  i18n/translations.ts # EN / ES copy
  state/               # lights, radio, notebook, sfx
```

## License

MIT — see [LICENSE](LICENSE).
