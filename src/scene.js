import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { computePanelPose, panelRenderHeight } from "./foldRig.js";

const DEG = Math.PI / 180;
const ZONE_ORDER = ["left", "right", "top", "bottom"];
const PANEL_ZONES = new Map([
  ["left", "left"],
  ["left-glue", "left"],
  ["right", "right"],
  ["right-glue", "right"],
  ["back", "right"],
  ["top-tuck", "top"],
  ["upper-dust", "top"],
  ["bottom-dust", "bottom"],
  ["bottom-lock", "bottom"],
  ["bottom-tuck", "bottom"],
  ["lower-flap", "bottom"]
]);

export class CartonScene {
  constructor({ scene, onZoneChange, onZoneHover }) {
    this.host = scene;
    this.onZoneChange = onZoneChange;
    this.onZoneHover = onZoneHover;
    this.carton = null;
    this.meshes = new Map();
    this.manualZoneProgress = new Map();
    this.zoneAnimations = new Map();
    this.hoveredZone = null;
    this.progress = 0;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe8edf2);

    this.camera = new THREE.PerspectiveCamera(45, 1, 1, 5000);
    this.camera.position.set(280, -320, 620);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.host.replaceChildren(this.renderer.domElement);

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = 180;
    this.controls.maxDistance = 1400;
    this.renderer.domElement.addEventListener("pointermove", (event) => this.handlePointerMove(event));
    this.renderer.domElement.addEventListener("pointerleave", () => this.setHoveredZone(null));
    this.renderer.domElement.addEventListener("click", (event) => this.handleClick(event));

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.set(250, -420, 500);
    this.scene.add(key);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
    this.resize();
    this.startRenderLoop();
  }

  load(carton) {
    this.carton = carton;
    this.meshes.clear();
    this.manualZoneProgress.clear();
    this.zoneAnimations.clear();
    this.setHoveredZone(null);
    this.group.clear();

    carton.panels.forEach((panel) => {
      const mesh = createPanelMesh(panel, carton);
      this.group.add(mesh);
      this.meshes.set(panel.id, mesh);
    });

    this.frameCarton();
    this.setProgress(0);
    this.notifyZoneChange();
  }

  setProgress(progress) {
    const previousProgress = this.progress;
    this.progress = Math.max(0, Math.min(1, progress));
    if (!this.carton) return;

    this.zoneAnimations.clear();
    this.manualZoneProgress.clear();
    this.carton.panels.forEach((panel) => {
      this.applyPanelPose(panel);
    });

    this.updateZoneVisuals();
    this.notifyZoneChange();
    this.render();

    if (previousProgress < 0.999 && this.progress >= 0.999) {
      this.frameClosedCarton();
    }
  }

  animateTo(target, onUpdate) {
    this.manualZoneProgress.clear();
    const start = this.progress;
    const delta = target - start;
    const duration = 2300;
    const startTime = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.setProgress(start + delta * eased);
      onUpdate?.(this.progress);
      if (t < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  animateZone(zoneId, target) {
    if (!this.carton) return;
    if (!ZONE_ORDER.includes(zoneId)) return;

    const targets = this.getZoneToggleTargets(zoneId, target);
    const starts = new Map(targets.map(([id]) => [id, this.getEffectiveZoneProgress(id)]));
    const duration = 720;
    const startTime = performance.now();
    const token = Symbol(zoneId);
    this.zoneAnimations.set(zoneId, token);

    const tick = (now) => {
      if (this.zoneAnimations.get(zoneId) !== token) return;
      const t = Math.min(1, (now - startTime) / duration);
      const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      targets.forEach(([id, value]) => {
        const start = starts.get(id);
        this.manualZoneProgress.set(id, start + (value - start) * eased);
      });
      this.applyAllPanelPoses();
      this.updateZoneVisuals();
      this.notifyZoneChange();
      this.render();

      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        this.zoneAnimations.delete(zoneId);
        targets.forEach(([id, value]) => this.manualZoneProgress.set(id, value));
        this.applyAllPanelPoses();
        this.updateZoneVisuals();
        this.notifyZoneChange();
      }
    };

    requestAnimationFrame(tick);
  }

  toggleZone(zoneId) {
    const current = this.getEffectiveZoneProgress(zoneId);
    const target = current > 0.5 ? 0 : 1;
    this.animateZone(zoneId, target);
  }

  getZoneToggleTargets(zoneId, target) {
    const targets = new Map([[zoneId, target]]);

    if (target === 1) {
      if (zoneId === "right") targets.set("left", 1);
      if (zoneId === "top" || zoneId === "bottom") {
        targets.set("left", 1);
        targets.set("right", 1);
      }
    }

    return [...targets.entries()];
  }

  frameCarton() {
    if (!this.carton) return;
    const span = Math.max(this.carton.flatWidth, this.carton.flatHeight);
    this.camera.position.set(span * 0.66, -span * 0.72, span * 1.22);
    this.controls.target.set(0, -this.carton.height * 0.1, 0);
    this.controls.update();
  }

  frameClosedCarton() {
    if (!this.carton) return;
    const span = Math.max(this.carton.width, this.carton.height, this.carton.depth);
    this.camera.position.set(span * 1.25, -span * 0.95, span * 1.35);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
    this.render();
  }

  resize() {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.render();
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  startRenderLoop() {
    const tick = () => {
      this.render();
      requestAnimationFrame(tick);
    };
    tick();
  }

  applyPanelPose(panel) {
    const pose = computePanelPose(panel, this.carton, this.getEffectivePanelProgress(panel.id));
    const mesh = this.meshes.get(panel.id);
    mesh.position.set(pose.x, -pose.y, pose.z);
    mesh.rotation.order = "YXZ";
    mesh.rotation.set(pose.rx * DEG, pose.ry * DEG, pose.rz * DEG);
    const label = mesh.getObjectByName("label");
    if (label) label.visible = this.progress < 0.86 || panel.type === "wall" || panel.type === "glue";
  }

  applyAllPanelPoses() {
    this.carton.panels.forEach((panel) => this.applyPanelPose(panel));
  }

  getEffectivePanelProgress(panelId) {
    const zoneId = getPanelZone(panelId);
    const zoneProgress = zoneId ? this.getEffectiveZoneProgress(zoneId) : this.progress;
    return zoneProgress;
  }

  getEffectiveZoneProgress(zoneId) {
    if (zoneId && this.manualZoneProgress.has(zoneId)) {
      return this.getManualZoneProgress(zoneId);
    }

    return this.progress;
  }

  getManualZoneProgress(zoneId) {
    return this.manualZoneProgress.get(zoneId) ?? 0;
  }

  handlePointerMove(event) {
    const zoneId = this.pickZone(event);
    this.setHoveredZone(zoneId);
  }

  handleClick(event) {
    const zoneId = this.pickZone(event);
    if (!zoneId) return;

    this.toggleZone(zoneId);
  }

  pickZone(event) {
    if (!this.carton) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects([...this.meshes.values()], false);
    return hits.map((hit) => hit.object.userData.zone).find(Boolean) ?? null;
  }

  setHoveredZone(zoneId) {
    if (this.hoveredZone === zoneId) return;
    this.hoveredZone = zoneId;
    this.updateZoneVisuals();
    this.onZoneHover?.(zoneId);
    this.renderer.domElement.style.cursor = zoneId ? "pointer" : "";
  }

  updateZoneVisuals() {
    this.meshes.forEach((mesh) => {
      setPanelZoneState(mesh, {
        hovered: mesh.userData.zone && mesh.userData.zone === this.hoveredZone,
        closed: mesh.userData.zone && this.getZoneState(mesh.userData.zone) === "closed"
      });
    });
  }

  getZoneState(zoneId) {
    const value = this.getEffectiveZoneProgress(zoneId);
    if (value >= 0.98) return "closed";
    if (value <= 0.02) return "open";
    return "partial";
  }

  getZoneStates() {
    return Object.fromEntries(ZONE_ORDER.map((zoneId) => [zoneId, this.getZoneState(zoneId)]));
  }

  notifyZoneChange() {
    this.onZoneChange?.(this.getZoneStates());
  }
}

function createPanelMesh(panel, carton) {
  const geometry = new THREE.BoxGeometry(panel.width, panelRenderHeight(panel, carton), 1.2);
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(panel.color),
    emissive: new THREE.Color(0x000000),
    roughness: 0.64,
    metalness: 0,
    side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = panel.id;
  mesh.userData.panel = panel;
  mesh.userData.zone = getPanelZone(panel.id);

  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geometry),
    new THREE.LineBasicMaterial({ color: panel.type === "glue" ? 0x7c4d91 : 0x1e293b })
  );
  edges.position.z = 0.6;
  mesh.add(edges);
  mesh.add(makeLabelSprite(panel));

  return mesh;
}

function getPanelZone(panelId) {
  return PANEL_ZONES.get(panelId) ?? null;
}

function setPanelZoneState(mesh, { hovered, closed }) {
  if (hovered) {
    mesh.material.emissive.setHex(0x2f80ed);
    mesh.material.emissiveIntensity = 0.24;
  } else if (closed) {
    mesh.material.emissive.setHex(0x237153);
    mesh.material.emissiveIntensity = 0.12;
  } else {
    mesh.material.emissive.setHex(0x000000);
    mesh.material.emissiveIntensity = 0;
  }
}

function makeLabelSprite(panel) {
  const texture = makeLabelTexture(panel);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.name = "label";
  const labelWidth = Math.min(panel.width * 0.82, 72);
  sprite.scale.set(labelWidth, labelWidth * 0.32, 1);
  sprite.position.set(0, 0, 2.4);
  sprite.renderOrder = 10;
  return sprite;
}

function makeLabelTexture(panel) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  roundedRect(ctx, 42, 42, canvas.width - 84, canvas.height - 84, 22);
  ctx.fill();
  ctx.fillStyle = "rgba(23, 32, 51, 0.74)";
  ctx.font = "700 38px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  wrapText(ctx, panel.label, canvas.width / 2, canvas.height / 2, canvas.width - 110, 44);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function roundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  const lines = [];
  let line = "";

  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  lines.push(line);

  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((value, index) => ctx.fillText(value, x, startY + index * lineHeight));
}
