# TOMATIME: Save La Tomatina

A fast-paced, Megabonk-style retro pixel-art 3D movement FPS built with **Three.js** and **Vite**. Race down a sunlit 750-unit Spanish festival street, surf crimson tomato splatter, catch incoming Hard Tomatoes in Slow-Mo, unleash `TOMA-RUSH!!`, and drench **El Alcalde Limpio's Water-Sweeper Bus** before he scrubs Buñol clean.

Zero external 3D models, zero external textures, and zero external audio files — every surface, character sprite, particle, and sound effect is procedurally synthesized in real time.

## Gameplay Highlights

- **750-Unit Tiled Pixel-Paint Street (`TurfSystem.js` + `Arena.js`)**: Five seamless `NearestFilter` road canvas tiles span the festival boulevard with 3 jumpable Fountain Plazas, climbing crates, bouncy market awnings, and cheering sidewalk civilians actively tossing red tomatoes onto the road.
- **High-Speed Arcade Movement (`Player.js`)**: Default auto-sprint with dynamic velocity FOV, outer radial speed-lines, 3D peripheral wind streaks, `SPACE x2` Double Jump, Auto-Vault, `SHIFT` Crouch-Slide / Slide-Jump (boosted on red paint), and airborne Air Slam Dunk — protected by strict per-state speed caps and sub-stepped inner-wall collision clamping.
- **Catch-Parry & Hard-Tomato-Only `TOMA-RUSH!!`**: Snatch incoming Hard Tomatoes out of mid-air with `L-CLICK` (resetting slide cooldown & refilling Slow-Mo), then press **`Q`** to crunch them and ignite Goku-style `TOMA-RUSH!!` (`CHILI TOMA-RUSH!!` for Fiery Chili Hard Tomatoes) — eliminating thugs on contact!
- **Air Slam Dunks & Domino Carts**: Slam-dunking onto a wooden tomato cart or hitting it with a Chili/Hard Tomato triggers a massive chain detonation across neighboring carts.
- **Seamless 2-Stage Boss Chase (`MayorBoss.js`)**: Intercept **El Alcalde Limpio** riding his faster Water-Sweeper Bus (with scrolling cyan pixel water jets and high-RPM sweeper brushes scrubbing away red paint). Stage 1 (**Golden Noon**) seamlessly carries the Mayor's exact remaining HP into Stage 2 (**Crimson Dusk — Final Stretch**) if he reaches the first gate alive.
- **3-State Tactical Predictive Thugs (`Thug.js`)**: 26 street thugs + rooftop bus bodyguards weave for line-of-sight, **stop and plant their feet** to aim predictive ballistic arcs, and evade/reposition after throwing.
- **Zero-Dependency Web Audio (`SoundManager.js`)**: Procedural arcade SFX paired with a reactive E-Phrygian Spanish/Flamenco chiptune groove featuring a **Slow-Mo low-pass filter sweep** (~380 Hz) and tempo ramp (134 BPM → 146 BPM in Stage 2 / `TOMA-RUSH!!`).

## Controls

| Key | Action |
| --- | --- |
| `WASD` / Arrows | Auto-Sprint / Move |
| `SPACE` (×2) | Jump / Double Jump / Slide-Jump |
| `SHIFT` | Ground Crouch-Slide · Airborne Air Slam Dunk |
| `L-CLICK` | Grab Cart Tomato · Catch Incoming Hard Tomato · Throw |
| `Q` | Eat Caught Hard Tomato (`TOMA-RUSH!!`) |
| `R-CLICK` / `E` | Hold Manual Slow-Mo (usable anytime ≥ 6%) |
| `M` | Toggle Audio Mute |
| `ESC` | Pause Menu (`RESUME` / `RESTART` / `MUTE`) |
| `R` | Instant Retry on End Screen |

## Projectile & Tomato Guide

| Visual | Type | Behavior |
| --- | --- | --- |
| **Red Round** | **Normal Tomato** | Safe — thrown by crowd & carts; paints red speed-turf & deals light damage to Mayor. Not edible. |
| **Dark Spiky + Gold Ring** | **Hard Tomato** | Dangerous — catch mid-air (`L-CLICK`), power-throw back, or press `Q` to eat for `TOMA-RUSH!!`. |
| **Flaming Orange Cone** | **Chili Tomato** | Explosive AoE stun & mega splat; eating a caught Chili Hard Tomato triggers `CHILI TOMA-RUSH!!`. |
| **Flashing Cyan Bomb** | **Soap-Bomb** | Uncatchable — dodge it! Damages player, drains Slow-Mo, and scrubs away red paint. |

## Tech Stack

- **Three.js (`0.172`)** — low-res pixelated retro 3D renderer (`antialias: false`, `image-rendering: pixelated`)
- **Vite (`6.x`)** — fast dev server & production bundler (Vercel-ready)
- **Vanilla JavaScript (ES Modules)** — clean modular architecture (`src/config`, `src/engine`, `src/graphics`, `src/entities`, `src/systems`, `src/audio`, `src/ui`)
- **Procedural Canvas Textures** — `16×16` / `32×32` `THREE.NearestFilter` textures with zero mipmaps
- **Procedural Web Audio API** — real-time SFX synthesis & dynamic music scheduler

## Local Setup

```bash
npm install
npm run dev      # Start local Vite dev server (default http://localhost:5173)
npm run build    # Create optimized production bundle in /dist
npm run preview  # Preview the production build locally
```
