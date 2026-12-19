# FableDevil

A clean little browser rage-platformer — minimalist look, perfectly planned traps, dark/light themes, and obvious ragebait. **FableDevil** is the prettier, meaner sequel to the classic "is the floor lying to me?" formula.

![Play in browser](https://img.shields.io/badge/play-in%20browser-ffb24d)
![License](https://img.shields.io/badge/license-MIT-blue)

## Play

Serve the folder locally, then open the URL in a browser:

```bash
npx serve .
# or
python -m http.server 8080
```

Then open `http://localhost:8080`.

Do not open `index.html` directly with `file://`. The page loads `analytics.js` as a module and uses an import map, and browsers block that from `file://`.

## Controls

| Key | Action |
|-----|--------|
| ← → / A D | Move |
| ↑ / W / Space | Jump |
| R | Restart level |
| P / Esc | Pause (resume or go back to menu) |
| M | Mute |
| T | Toggle dark/light theme |
| F | Toggle fullscreen |

On mobile the game goes fullscreen with floating, translucent touch controls: move arrows on the left, jump + restart on the right. Pause, theme, sound, and fullscreen toggles live in the top-right corner. In portrait mode the "rotate your phone" hint is a button: tap it to go fullscreen and rotate the game to landscape (it uses the screen orientation lock, with a CSS rotation fallback for browsers that do not support it).

## Install as an app (PWA)

The game ships with `manifest.json`, `sw.js`, and PNG icons, so it can be installed and played offline. When the browser offers install (`beforeinstallprompt`), an install popup appears with INSTALL / NOT NOW buttons. On iOS Safari the popup shows the Share → Add to Home Screen steps instead.

## Features

- **30 handcrafted levels** with a fresh mechanic introduced every few stages
- **Unexpected traps from level 1**: fake doors, ambush falling blocks, and triggered pop spikes start right away, and the early levels keep getting meaner
- **20 trap types:** collapsing floors, pop spikes, falling blocks, crushers, crumbling platforms, sliding floor gaps, static spikes, inverted controls, moving platforms, conveyor belts, springs, spinning saws, telegraphed lasers, teleporters, buttons, gates, blinking platforms, pendulums, turrets, and fake doors
- **Endless mode** with random traps that get faster and denser as you go, plus a best-stage record
- **Per-level timer** with best times, and a fewest-deaths record for a full 30-level run
- **Pause menu** (P / Esc or the top-bar pause button) with resume and back-to-menu
- **Reset progress** button on the menu (clears unlocks, deaths, best times, and endless best)
- **Dark & light themes** with a one-tap toggle (remembers your choice, respects system preference)
- **DEVIL custom mode**: a LIMBO-style occult-horror visual mode. Use the DEVIL MODE button on the menu, or press T to cycle to it. Pitch-black silhouettes, charcoal mid-grounds, crimson traps and occult marks, a heavy vignette, parallax dead trees, hanging chains, inverted crosses and glowing sigils, floating ash, a black player silhouette with glowing blinking eyes, and a death effect with screen shake, red/white flash, black smoke and crimson splatter. The menu gets a distressed serif look and a glowing pentagram emblem
- **Occult traps (DEVIL mode only)**: *Shadow Hands* burst out of the floor when you get close. A giant *Watching Eye* tracks you in the background, turns crimson if you stand still for 1.5 seconds, and drops the floor under you. On trick levels, a *False Ritual Door* burns a crimson pentagram, reverses left/right and glitches the screen before showing the real exit. A procedural Web Audio soundscape adds wind/drone ambience, a heartbeat that speeds up near traps, and a distorted low screech with a thud on death. These traps stay dormant in dark and light themes
- **Mute state is saved** between visits
- **Mobile-first fullscreen** layout that scales to any screen with safe-area-aware floating controls
- **Installable PWA** with manifest, service worker offline cache, app icons, and an install popup (plus iOS instructions)
- Clean, juicy presentation: easing, screen shake, particles, blood stains, a circular scene-wipe transition, and a non-purple amber palette
- Respects `prefers-reduced-motion`: no screen shake, wipe transition, or decorative CSS animations
- Procedural Web Audio sound effects
- Death counter + level unlock progress (saved in `localStorage`)

Note: one button in level 28 has no gate on purpose. That is the joke.

## Tech

Pure HTML, CSS, and JavaScript on a 2D `<canvas>` — no build step, no framework. The only dependency is `@vercel/analytics`, loaded over an import map. Theming is a single runtime palette object on the canvas side plus CSS `data-theme` variables for the DOM.

## License

MIT — see [LICENSE](LICENSE).

This is a fan recreation for learning and fun. Not affiliated with any original game.
