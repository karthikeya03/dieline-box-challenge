# Dieline Folder

Browser app that turns a straight tuck-end carton dieline into animated 3D folding panels.

## Run

```sh
npm install
npm run start -- --port 5173
```

Open `http://127.0.0.1:5173`.

## Walkthrough Pointers

- `src/dielineParser.js` reads the uploaded file, draws a 2D preview, detects rough ink bounds/guide lines for image uploads, and falls back to straight tuck-end assumptions for PDFs or sparse art.
- `src/cartonModel.js` defines the carton panel graph: four wall panels, a glue flap, top tuck/dust flaps, bottom tuck/dust flaps, and the hinge relationships.
- `src/foldRig.js` is the fold math. It interpolates each panel from flat dieline coordinates to the closed carton pose, including flap rotations.
- `src/scene.js` is the Three.js renderer. Each panel becomes a mesh with a labeled texture; `setProgress()` applies the fold rig to the meshes, and `OrbitControls` handles rotate/zoom.
- `src/app.js` wires upload, sample loading, fold buttons, and the progress scrubber.

The implementation intentionally targets the provided cosmetics/pharma-style straight tuck-end carton first. Arbitrary dieline recognition would need stronger vector/PDF parsing and topology detection.
