# ANGIN KL · SKY-GRAPPLE

A third-person WebGL 2 flight game built in Vite, TypeScript and Three.js. The skyline is a stylized layout designed for swinging. The city, character, effects, and target geometry are generated locally. The cloud panorama and fonts ship with the game. Web Audio starts after interaction.

## Run

Use Node.js 24 and npm. Run `npm ci` after cloning, then `npm run dev` to start Vite. For a production build run `npm run build`. Serve the output from `dist/` at the root of a site or use `npm run preview` locally. Run `npm test` for the flight simulation tests.

## Fly

| Action | Keyboard or mouse |
| --- | --- |
| Start flight | Enter or Space |
| Left and right cables | Hold Q and E or the corresponding mouse buttons |
| Turn left and right | A and D |
| Dive and climb | W and S |
| Gas boost | Space |
| Slash | F or Shift |
| Pause and restart options | Esc or P |
| Toggle sound | M |

On a touchscreen, drag to steer and change altitude. Hold the on-screen buttons for grappling, boost and slash.

The reels select building faces on each side. Release a cable to carry momentum into a turn. When coasting, the suit gently steers toward nearby targets ahead. A gold arrow points back toward the route when targets leave the screen.

Fly through gold rings to score. Slashing adds range and points, and a slash is required to destroy a storm core. Each attached cable adds 100 points per hit before the combo multiplier. Hits restore gas and keep your combo alive for eight seconds. Impacts break the combo. Best score and sound preferences are saved locally when browser storage is available.

Release the last cable when it shines cyan to launch **Pecut**. Tighter, faster arcs reach the cue sooner. You have two seconds to catch a ring before the burst fades. Grappling again ends the burst early.

Each Pecut ring adds 250 points before the combo multiplier and stores one **Petir** charge, up to three. Your next successful core slash spends them all for 8 m of extra reach each. Tap slash on the pink cue for 350 extra base points per charge. Holding slash assists with repeated cuts for 100 points per charge. Impacts drain the bank.

## Implementation

- `flight.ts` integrates velocity, lift, drag, cable tension and collisions at 100 Hz. Tower contacts use simplified bounding volumes.
- `city.ts` batches geometry by district and builds a sun-aligned texture for fog lighting. `renderer.ts` renders an HDR scene, selects bright pixels for bloom, then tone maps the composite. Resolution adjusts during play.
- `runner.ts`, `targets.ts` and `effects.ts` build the character and airborne objects. `route.ts` defines the circuit.
- `audio.ts` synthesizes the flight effects. It loops `public/score.mp3`, plays `public/intro.mp3` at unmuted launch and queues `public/payoff.mp3` on the first unmuted hit each flight. If the score fails to load, procedural music takes over.
- `main.ts` manages input, the camera, UI and game loop.
