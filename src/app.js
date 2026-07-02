import { parseDielineFile } from "./dielineParser.js";
import { CartonScene } from "./scene.js";

const fileInput = document.querySelector("#fileInput");
const sampleButton = document.querySelector("#sampleButton");
const foldButton = document.querySelector("#foldButton");
const flatButton = document.querySelector("#flatButton");
const foldRange = document.querySelector("#foldRange");
const foldValue = document.querySelector("#foldValue");
const previewCanvas = document.querySelector("#previewCanvas");
const stats = document.querySelector("#stats");
const status = document.querySelector("#status");
const zoneButtons = [...document.querySelectorAll(".zone-button")];

const scene = new CartonScene({
  scene: document.querySelector("#scene"),
  onZoneChange: updateZoneUi,
  onZoneHover: updateZoneHover
});

sampleButton.addEventListener("click", () => loadCarton());
fileInput.addEventListener("change", () => loadCarton(fileInput.files?.[0]));
foldButton.addEventListener("click", () => {
  status.textContent = "Animating fold sequence through wall hinges and tuck flaps.";
  scene.animateTo(1, updateFoldUi);
});
flatButton.addEventListener("click", () => {
  status.textContent = "Flattening carton back to the parsed dieline layout.";
  scene.animateTo(0, updateFoldUi);
});
foldRange.addEventListener("input", () => {
  scene.setProgress(Number(foldRange.value) / 100);
  updateFoldUi(scene.progress);
});
zoneButtons.forEach((button) => {
  const zone = button.dataset.zone;
  button.addEventListener("click", () => {
    scene.toggleZone(zone);
    status.textContent = `Toggling the ${zone} fold zone.`;
  });
  button.addEventListener("pointerenter", () => scene.setHoveredZone(zone));
  button.addEventListener("pointerleave", () => scene.setHoveredZone(null));
});

await loadCarton();

async function loadCarton(file) {
  status.textContent = file ? `Reading ${file.name}...` : "Using the built-in straight tuck-end sample.";
  const carton = await parseDielineFile(file, previewCanvas);
  scene.load(carton);
  updateStats(carton);
  updateFoldUi(0);
  status.textContent = `Parsed ${carton.panels.length} panels and ${carton.hinges.length} fold relationships.`;
}

function updateFoldUi(progress) {
  const value = Math.round(progress * 100);
  foldRange.value = value;
  foldValue.value = `${value}%`;
}

function updateZoneUi(states = {}) {
  zoneButtons.forEach((button) => {
    const state = states[button.dataset.zone] || "open";
    button.classList.toggle("is-closed", state === "closed");
    button.classList.toggle("is-partial", state === "partial");
    button.querySelector("strong").textContent = state[0].toUpperCase() + state.slice(1);
  });
}

function updateZoneHover(zone) {
  zoneButtons.forEach((button) => {
    button.classList.toggle("is-hovered", button.dataset.zone === zone);
  });
}

function updateStats(carton) {
  const rows = [
    ["Type", carton.kind],
    ["Source", carton.source],
    ["Panels", carton.panels.length],
    ["Creases / hinges", carton.hinges.length],
    ["Body", `${carton.width} x ${carton.depth} x ${carton.height}`],
    ["Flat layout", `${carton.flatWidth} x ${carton.flatHeight}`]
  ];

  stats.innerHTML = rows
    .map(([key, value]) => `<dt>${key}</dt><dd>${value}</dd>`)
    .join("");
}
