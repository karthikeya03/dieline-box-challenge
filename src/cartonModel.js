const SCALE = 10;

const measured = {
  imageWidth: 4029,
  imageHeight: 4079,
  x: {
    outerLeft: 0,
    leftWallEnd: 909,
    frontLeft: 1104,
    frontRight: 2923,
    rightWallStart: 3118,
    outerRight: 4028
  },
  y: {
    topCut: 0,
    topTuckEnd: 165,
    upperPanelEnd: 1287,
    upperDustEnd: 1488,
    wallTop: 1488,
    wallSideTop: 1512,
    wallSideBottom: 2586,
    wallBottom: 2610,
    bottomDustEnd: 2799,
    lockEnd: 3272,
    tuckEnd: 3461,
    lowerFlapEnd: 3803,
    bottomCut: 4077
  }
};

export function createStraightTuckCarton(input = {}) {
  const width = px(measured.x.frontRight - measured.x.frontLeft);
  const depth = px(measured.x.leftWallEnd - measured.x.outerLeft);
  const height = px(measured.y.wallBottom - measured.y.wallTop);
  const glue = px(measured.x.frontLeft - measured.x.leftWallEnd);

  const panels = [
    panel("front", "wall", "Front", measured.x.frontLeft, measured.y.wallTop, measured.x.frontRight, measured.y.wallBottom, "#f9fbff"),
    panel("left", "wall", "Side", measured.x.outerLeft, measured.y.wallTop, measured.x.leftWallEnd, measured.y.wallBottom, "#edf7f3"),
    panel("right", "wall", "Side", measured.x.rightWallStart, measured.y.wallTop, measured.x.outerRight, measured.y.wallBottom, "#edf7f3"),
    panel("back", "wall", "Back", measured.x.frontLeft, measured.y.topTuckEnd, measured.x.frontRight, measured.y.upperPanelEnd, "#fff8ec"),
    panel("left-glue", "glue", "Glue flap", measured.x.leftWallEnd, measured.y.wallTop, measured.x.frontLeft, measured.y.wallBottom, "#f3edf9"),
    panel("right-glue", "glue", "Glue flap", measured.x.frontRight, measured.y.wallTop, measured.x.rightWallStart, measured.y.wallBottom, "#f3edf9"),
    panel("top-tuck", "topFlap", "Top tuck", measured.x.frontLeft, measured.y.topCut, measured.x.frontRight, measured.y.topTuckEnd, "#e9effc"),
    panel("upper-dust", "topFlap", "Top dust", measured.x.frontLeft, measured.y.upperPanelEnd, measured.x.frontRight, measured.y.upperDustEnd, "#e7f4ef"),
    panel("bottom-dust", "bottomFlap", "Bottom dust", measured.x.frontLeft, measured.y.wallBottom, measured.x.frontRight, measured.y.bottomDustEnd, "#f4ead8"),
    panel("bottom-lock", "bottomFlap", "Bottom lock", measured.x.frontLeft, measured.y.bottomDustEnd, measured.x.frontRight, measured.y.lockEnd, "#f4ead8"),
    panel("bottom-tuck", "bottomFlap", "Bottom tuck", measured.x.frontLeft, measured.y.lockEnd, measured.x.frontRight, measured.y.tuckEnd, "#f4ead8"),
    panel("lower-flap", "bottomFlap", "Lower flap", measured.x.frontLeft, measured.y.tuckEnd, measured.x.frontLeft + (measured.x.frontRight - measured.x.frontLeft) * 0.33, measured.y.bottomCut, "#f4ead8")
  ];

  const bounds = panels.reduce(
    (box, item) => ({
      minX: Math.min(box.minX, item.x),
      minY: Math.min(box.minY, item.y),
      maxX: Math.max(box.maxX, item.x + item.width),
      maxY: Math.max(box.maxY, item.y + item.height)
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  );

  return {
    kind: "straight-tuck-end measured from sample_dieline.png",
    source: input.source || "assets/sample_dieline.png measurements",
    width,
    depth,
    height,
    glue,
    flatWidth: bounds.maxX - bounds.minX,
    flatHeight: bounds.maxY - bounds.minY,
    flatOriginX: bounds.minX,
    flatOriginY: bounds.minY,
    panels,
    hinges: [
      { id: "front-left", from: "front", to: "left", axis: "vertical", angle: -90 },
      { id: "front-right", from: "front", to: "right", axis: "vertical", angle: 90 },
      { id: "side-back", from: "left/right", to: "back", axis: "vertical", angle: 90 },
      { id: "front-top", from: "front", to: "top-tuck", axis: "horizontal", angle: -90 },
      { id: "front-bottom", from: "front", to: "bottom-lock", axis: "horizontal", angle: 90 }
    ],
    measurements: measured
  };
}

function panel(id, type, label, x1, y1, x2, y2, color) {
  return {
    id,
    type,
    label,
    x: px(x1),
    y: px(y1),
    width: px(x2 - x1),
    height: px(y2 - y1),
    color
  };
}

function px(value) {
  return Number((value / SCALE).toFixed(2));
}
