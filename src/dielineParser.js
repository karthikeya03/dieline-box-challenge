import { createStraightTuckCarton } from "./cartonModel.js";

export async function parseDielineFile(file, previewCanvas) {
  const source = file ? file.name : "built-in sample";

  if (!file) {
    try {
      const image = await loadImageFromUrl("/assets/sample_dieline.png");
      analyzeImage(image, previewCanvas);
      return createStraightTuckCarton({ source: "assets/sample_dieline.png" });
    } catch {
      drawGeneratedDieline(previewCanvas);
      return createStraightTuckCarton({ source });
    }
  }

  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    drawPdfPlaceholder(previewCanvas, file.name);
    return createStraightTuckCarton({ source: `${source} (PDF dimensions assumed)` });
  }

  const image = await loadImage(file);
  const metrics = analyzeImage(image, previewCanvas);
  const inferred = inferStraightTuckDimensions(metrics);
  return createStraightTuckCarton({ ...inferred, source });
}

function loadImageFromUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}

function analyzeImage(image, canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  const ox = (canvas.width - drawWidth) / 2;
  const oy = (canvas.height - drawHeight) / 2;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, ox, oy, drawWidth, drawHeight);

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let minX = canvas.width;
  let minY = canvas.height;
  let maxX = 0;
  let maxY = 0;
  const columnInk = new Array(canvas.width).fill(0);
  const rowInk = new Array(canvas.height).fill(0);

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const i = (y * canvas.width + x) * 4;
      const r = pixels[i];
      const g = pixels[i + 1];
      const b = pixels[i + 2];
      const alpha = pixels[i + 3];
      const ink = alpha > 10 && r + g + b < 650;
      if (ink) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        columnInk[x] += 1;
        rowInk[y] += 1;
      }
    }
  }

  const bounds = minX < maxX ? { minX, minY, maxX, maxY } : { minX: 42, minY: 54, maxX: 378, maxY: 266 };
  const vLines = findLineRuns(columnInk, 26);
  const hLines = findLineRuns(rowInk, 32);
  drawDetectedGuides(ctx, bounds, vLines, hLines);

  return {
    bounds,
    vLines,
    hLines,
    imageWidth: image.width,
    imageHeight: image.height
  };
}

function inferStraightTuckDimensions(metrics) {
  const boxWidth = metrics.bounds.maxX - metrics.bounds.minX;
  const boxHeight = metrics.bounds.maxY - metrics.bounds.minY;
  const width = Math.round(boxWidth / 3.0);
  const depth = Math.round(width * 0.4);
  const height = Math.round(boxHeight * 0.58);

  if (!Number.isFinite(width) || width < 80) {
    return {};
  }

  return { width, depth, height };
}

function findLineRuns(values, minPeak) {
  const max = Math.max(...values);
  if (max < minPeak) return [];
  const threshold = Math.max(minPeak, max * 0.42);
  const runs = [];
  let start = -1;

  values.forEach((value, index) => {
    if (value >= threshold && start === -1) start = index;
    if ((value < threshold || index === values.length - 1) && start !== -1) {
      const end = value < threshold ? index - 1 : index;
      if (end - start >= 1) runs.push(Math.round((start + end) / 2));
      start = -1;
    }
  });

  return runs;
}

function drawDetectedGuides(ctx, bounds, vLines, hLines) {
  ctx.save();
  ctx.strokeStyle = "#1c7c54";
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);
  ctx.strokeStyle = "#2563eb";
  vLines.forEach((x) => line(ctx, x, bounds.minY, x, bounds.maxY));
  hLines.forEach((y) => line(ctx, bounds.minX, y, bounds.maxX, y));
  ctx.restore();
}

function drawGeneratedDieline(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fbfcff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#1f2937";
  ctx.lineWidth = 2;
  ctx.setLineDash([]);

  const x = 42;
  const y = 94;
  const h = 138;
  const widths = [96, 42, 96, 42, 24];
  let cursor = x;
  widths.forEach((w, index) => {
    ctx.strokeRect(cursor, y, w, h);
    if (index < 4) {
      ctx.strokeRect(cursor, y - 42, w, 42);
      ctx.strokeRect(cursor, y + h, w, 38);
    }
    cursor += w;
  });
  ctx.setLineDash([7, 5]);
  cursor = x;
  widths.slice(0, 4).forEach((w) => {
    line(ctx, cursor, y - 42, cursor, y + h + 38);
    cursor += w;
  });
}

function drawPdfPlaceholder(canvas, name) {
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGeneratedDieline(canvas);
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.fillRect(18, 18, canvas.width - 36, 48);
  ctx.fillStyle = "#111827";
  ctx.font = "15px system-ui";
  ctx.fillText(`Loaded ${name}; using straight tuck assumptions`, 30, 49);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
