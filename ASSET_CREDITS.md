# Asset credits

The original city, vehicles, procedural textures, palm foliage, ocean, sky, route shader, interface mark and sound synthesis were created for NeuroCity AI. The supplied reference informed framing and color. No pixels from it form the game background. The city, hospital and road network are fictional. Names help orient players and do not reproduce real street geometry.

- Architecture, signs, streets, vegetation and seafront furniture are generated from the code in frontend/src/city. The Tamil signs use browser font fallback. Installing a Tamil system font can improve coverage.
- Vehicle bodies and the ambulance are original geometry. Regenerate the binary model with `npm.cmd run assets` in frontend. The GLB is served with transport compression. The project does not include third-party car, building or character models.
- Original sound effects use the browser's Web Audio API. Music is an optional local file selected by the player. The release includes no recording or soundtrack.
- The Inter typeface by Rasmus Andersson and contributors is supplied by Fontsource under the SIL Open Font License. See [license](docs/licenses/Inter.txt).
- Lucide icons are supplied by lucide-react under the ISC license with the applicable Feather MIT notice. Three.js, React, React Three Fiber, Drei, Rapier and other library notices are collected in [frontend licensing notes](docs/licenses/frontend.txt). Exact package metadata is in frontend/package-lock.json and the Python lockfiles.
- The model artifact was trained from this project's simulated data. There are no third-party datasets or external services required during normal play.

Third-party terms remain with their respective authors. No separate project-wide distribution license has been selected for the original code.
