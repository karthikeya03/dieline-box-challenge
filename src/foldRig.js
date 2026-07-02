const DEG = Math.PI / 180;

export function computePanelPose(panel, carton, progress) {
  const t = easeInOut(progress);
  const snappedT = progress >= 0.999 ? 1 : t;
  const flat = flatPose(panel, carton);
  const closed = closedPose(panel, carton, snappedT);

  if (panel.id === "left" || panel.id === "right" || panel.type?.includes("Flap")) {
    return closed;
  }

  return lerpPose(flat, closed, snappedT);
}

export function panelRenderHeight(panel, carton) {
  if (!panel.type?.includes("Flap")) return panel.height;

  if (panel.id === "top-tuck" || panel.id === "upper-dust" || panel.id === "bottom-dust" || panel.id === "bottom-tuck") {
    return carton.depth / 2;
  }

  return carton.depth;
}

export function closedPose(panel, carton, t = 1) {
  const w = carton.width;
  const d = carton.depth;
  const h = carton.height;

  if (panel.id === "front") {
    return { x: 0, y: 0, z: d / 2, rx: 0, ry: 0, rz: 0 };
  }

  if (panel.id === "left") {
    return pivotSide({
      hingeX: -w / 2,
      hingeZ: d / 2,
      panelHalfDepth: d / 2,
      angle: -90 * t,
      side: -1
    });
  }

  if (panel.id === "right") {
    return pivotSide({
      hingeX: w / 2,
      hingeZ: d / 2,
      panelHalfDepth: d / 2,
      angle: 90 * t,
      side: 1
    });
  }

  if (panel.id === "back") {
    return { x: 0, y: 0, z: -d / 2, rx: 0, ry: 180, rz: 0 };
  }

  if (panel.id === "left-glue") {
    return { x: -w / 2 + carton.glue / 2, y: 0, z: -d / 2 + 1.2, rx: 0, ry: 180, rz: 0 };
  }

  if (panel.id === "right-glue") {
    return { x: w / 2 - carton.glue / 2, y: 0, z: -d / 2 + 1.4, rx: 0, ry: 180, rz: 0 };
  }

  if (panel.id === "top-tuck") {
    return pivotHorizontalFlap(panel, carton, {
      t,
      flatEdge: "bottom",
      hingeX: 0,
      hingeY: -h / 2,
      hingeZ: -d / 2,
      angle: -90
    });
  }

  if (panel.id === "upper-dust") {
    return pivotHorizontalFlap(panel, carton, {
      t,
      flatEdge: "bottom",
      hingeX: 0,
      hingeY: -h / 2,
      hingeZ: d / 2,
      angle: 90
    });
  }

  if (panel.id === "bottom-dust") {
    return pivotHorizontalFlap(panel, carton, {
      t,
      flatEdge: "top",
      hingeX: 0,
      hingeY: h / 2,
      hingeZ: d / 2,
      angle: -90
    });
  }

  if (panel.id === "bottom-lock") {
    return pivotHorizontalFlap(panel, carton, {
      t,
      flatEdge: "top",
      hingeX: 0,
      hingeY: h / 2,
      hingeZ: d / 2,
      angle: -90
    });
  }

  if (panel.id === "bottom-tuck") {
    return pivotHorizontalFlap(panel, carton, {
      t,
      flatEdge: "top",
      hingeX: 0,
      hingeY: h / 2,
      hingeZ: -d / 2,
      angle: 90
    });
  }

  if (panel.id === "lower-flap") {
    return pivotHorizontalFlap(panel, carton, {
      t,
      flatEdge: "top",
      hingeX: flatCenterX(panel, carton),
      hingeY: h / 2,
      hingeZ: d / 2,
      angle: -90
    });
  }

  return flatPose(panel, carton);
}

function pivotSide({ hingeX, hingeZ, panelHalfDepth, angle, side }) {
  const localX = side * panelHalfDepth;
  const rotated = rotateY(localX, 0, angle);

  return {
    x: hingeX + rotated.x,
    y: 0,
    z: hingeZ + rotated.z,
    rx: 0,
    ry: angle,
    rz: 0
  };
}

function pivotHorizontalFlap(panel, carton, { t, flatEdge, hingeX, hingeY, hingeZ, angle }) {
  const length = panelRenderHeight(panel, carton);
  const flatHinge = flatHorizontalHinge(panel, carton, flatEdge, length);
  const localY = flatEdge === "top" ? length / 2 : -length / 2;
  const folded = rotateX(localY, 0, angle * t);

  return {
    x: lerp(flatHinge.x, hingeX, t),
    y: lerp(flatHinge.y, hingeY, t) + folded.y,
    z: lerp(0, hingeZ, t) + folded.z,
    rx: angle * t,
    ry: 0,
    rz: 0
  };
}

function flatHorizontalHinge(panel, carton, flatEdge, length) {
  const centerY = panel.y + panel.height / 2 - carton.flatOriginY - carton.flatHeight / 2;
  const offset = flatEdge === "top" ? -length / 2 : length / 2;

  return {
    x: flatCenterX(panel, carton),
    y: centerY + offset
  };
}

function flatCenterX(panel, carton) {
  return panel.x + panel.width / 2 - carton.flatOriginX - carton.flatWidth / 2;
}

function flatPose(panel, carton) {
  return {
    x: flatCenterX(panel, carton),
    y: panel.y + panel.height / 2 - carton.flatOriginY - carton.flatHeight / 2,
    z: 0,
    rx: 0,
    ry: 0,
    rz: 0
  };
}

function lerpPose(a, b, t) {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    rx: lerpAngle(a.rx, b.rx, t),
    ry: lerpAngle(a.ry, b.ry, t),
    rz: lerpAngle(a.rz, b.rz, t)
  };
}

function rotateY(x, z, degrees) {
  const r = degrees * DEG;
  return {
    x: x * Math.cos(r) + z * Math.sin(r),
    z: z * Math.cos(r) - x * Math.sin(r)
  };
}

function rotateX(y, z, degrees) {
  const r = degrees * DEG;
  return {
    y: y * Math.cos(r) - z * Math.sin(r),
    z: y * Math.sin(r) + z * Math.cos(r)
  };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let delta = b - a;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return a + delta * t;
}

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
