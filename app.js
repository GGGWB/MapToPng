const STORAGE_KEY = "map-print-markers-v1";

const map = L.map("map", { zoomControl: true, preferCanvas: true }).setView([31.2304, 121.4737], 11);
const boundaryRenderer = L.canvas({ padding: 0.5 });
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

const markerList = document.getElementById("markerList");
const importBtn = document.getElementById("importBtn");
const exportBtn = document.getElementById("exportBtn");
const openImportBtn = document.getElementById("openImportBtn");
const openExportBtn = document.getElementById("openExportBtn");
const bulkInput = document.getElementById("bulkInput");
const bulkDrawer = document.getElementById("bulkDrawer");
const drawerCloseBtn = document.getElementById("drawerCloseBtn");
const drawerMask = document.getElementById("drawerMask");
const fitBtn = document.getElementById("fitBtn");
const savePngBtn = document.getElementById("savePngBtn");
const saveCurrentPngBtn = document.getElementById("saveCurrentPngBtn");
const exportPreset = document.getElementById("exportPreset");
const exportPresetHint = document.getElementById("exportPresetHint");
const clearBtn = document.getElementById("clearBtn");
const searchForm = document.getElementById("searchForm");
const searchInput = document.getElementById("searchInput");
const searchStatus = document.getElementById("searchStatus");
const searchResults = document.getElementById("searchResults");
const searchClearBtn = document.getElementById("searchClearBtn");
const minimalModeBtn = document.getElementById("minimalModeBtn");
const advancedSettings = document.getElementById("advancedSettings");
const boundaryForm = document.getElementById("boundaryForm");
const boundaryInput = document.getElementById("boundaryInput");
const boundaryStatus = document.getElementById("boundaryStatus");
const boundaryResults = document.getElementById("boundaryResults");
const selectedBoundaries = document.getElementById("selectedBoundaries");
const clearBoundariesBtn = document.getElementById("clearBoundariesBtn");
const titleInput = document.getElementById("titleInput");
const mapTitleText = document.getElementById("mapTitleText");
const paperFrameOverlay = document.getElementById("paperFrameOverlay");
const paperFrame = document.getElementById("paperFrame");
const paperFrameLabel = document.getElementById("paperFrameLabel");
const paperFrameHandle = document.getElementById("paperFrameHandle");
const STORAGE_META_KEY = "map-print-meta-v1";
const STORAGE_BOUNDARY_KEY = "map-boundaries-v1";
const STORAGE_UI_KEY = "map-ui-v1";
const STORAGE_EXPORT_KEY = "map-export-v1";
const BOUNDARY_COLORS = ["#e5522e", "#087f8c", "#7c5cff", "#d99800", "#2f855a", "#c13a80"];
const EXPORT_PRESETS = {
  screen: null,
  "a4-portrait": { width: 2480, height: 3508, label: "A4 竖版 300DPI" },
  "a4-landscape": { width: 3508, height: 2480, label: "A4 横版 300DPI" },
  "a3-portrait": { width: 3508, height: 4961, label: "A3 竖版 300DPI" },
  "a3-landscape": { width: 4961, height: 3508, label: "A3 横版 300DPI" },
};

let points = [];
let leafletMarkers = [];
let currentSearchItems = [];
let boundaries = [];
let boundaryLayers = [];
let boundarySearchItems = [];
let frameRect = null;
let frameAction = null;

function savePoints() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(points));
}

function saveMeta() {
  const meta = { title: titleInput.value.trim() };
  localStorage.setItem(STORAGE_META_KEY, JSON.stringify(meta));
}

function saveUiState(isMinimalMode) {
  localStorage.setItem(STORAGE_UI_KEY, JSON.stringify({ isMinimalMode }));
}

function saveExportPreset(value) {
  localStorage.setItem(STORAGE_EXPORT_KEY, JSON.stringify({ preset: value }));
}

function applyMinimalMode(isMinimalMode) {
  document.body.classList.toggle("minimal-mode", isMinimalMode);
  minimalModeBtn.textContent = isMinimalMode ? "切换完整模式" : "切换极简模式";
  advancedSettings.open = !isMinimalMode;
}

function updateExportPresetHint() {
  const preset = EXPORT_PRESETS[exportPreset.value];
  if (!preset) {
    exportPresetHint.textContent = "当前：屏幕比例导出。";
    paperFrameOverlay.classList.remove("show");
    return;
  }
  exportPresetHint.textContent = `当前：${preset.label}（${preset.width} x ${preset.height}）`;
  ensurePaperFrame();
}

function getActivePaperPreset() {
  return EXPORT_PRESETS[exportPreset.value] || null;
}

function clampFrameRect(next) {
  const stageRect = document.querySelector(".map-stage").getBoundingClientRect();
  const minWidth = 120;
  const minHeight = 120;
  const width = Math.min(stageRect.width, Math.max(minWidth, next.width));
  const height = Math.min(stageRect.height, Math.max(minHeight, next.height));
  const x = Math.min(Math.max(0, next.x), Math.max(0, stageRect.width - width));
  const y = Math.min(Math.max(0, next.y), Math.max(0, stageRect.height - height));
  return { x, y, width, height };
}

function applyPaperFrameRect() {
  if (!frameRect) return;
  paperFrame.style.left = `${frameRect.x}px`;
  paperFrame.style.top = `${frameRect.y}px`;
  paperFrame.style.width = `${frameRect.width}px`;
  paperFrame.style.height = `${frameRect.height}px`;
}

function initPaperFrameByAspect(aspect) {
  const stageRect = document.querySelector(".map-stage").getBoundingClientRect();
  let width = stageRect.width * 0.7;
  let height = width / aspect;
  if (height > stageRect.height * 0.78) {
    height = stageRect.height * 0.78;
    width = height * aspect;
  }
  frameRect = clampFrameRect({
    x: (stageRect.width - width) / 2,
    y: (stageRect.height - height) / 2,
    width,
    height,
  });
  applyPaperFrameRect();
}

function ensurePaperFrame() {
  const preset = getActivePaperPreset();
  if (!preset) {
    paperFrameOverlay.classList.remove("show");
    return;
  }
  const aspect = preset.width / preset.height;
  paperFrameOverlay.classList.add("show");
  paperFrameLabel.textContent = `${preset.label} 选区`;
  if (!frameRect) {
    initPaperFrameByAspect(aspect);
    return;
  }
  const currentAspect = frameRect.width / frameRect.height;
  if (Math.abs(currentAspect - aspect) > 0.02) {
    initPaperFrameByAspect(aspect);
    return;
  }
  frameRect = clampFrameRect(frameRect);
  applyPaperFrameRect();
}

function saveBoundaries() {
  localStorage.setItem(STORAGE_BOUNDARY_KEY, JSON.stringify(boundaries));
}

function renderMapTitle() {
  const title = titleInput.value.trim();
  mapTitleText.textContent = title;
  mapTitleText.classList.toggle("show", Boolean(title));
}

function createPopupHtml(point, index) {
  const addressHtml = point.address ? `<div>${escapeHtml(point.address)}</div>` : "";
  const noteHtml = point.note ? `<div>${escapeHtml(point.note)}</div>` : "";
  return `<strong>${index + 1}. ${escapeHtml(point.name)}</strong><div>${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}</div>${addressHtml}${noteHtml}`;
}

function addLeafletMarker(point, index) {
  const marker = L.marker([point.lat, point.lng]).addTo(map);
  marker.bindPopup(createPopupHtml(point, index));
  marker.bindTooltip(getShortLabel(point), {
    permanent: true,
    direction: "top",
    offset: [0, -14],
    className: "marker-label",
  });
  leafletMarkers.push(marker);
}

function redrawMarkers() {
  leafletMarkers.forEach((m) => m.remove());
  leafletMarkers = [];
  points.forEach((point, index) => addLeafletMarker(point, index));
}

function redrawBoundaries() {
  boundaryLayers.forEach((layer) => layer.remove());
  boundaryLayers = [];

  boundaries.forEach((item) => {
    const layer = L.geoJSON(item.geojson, {
      renderer: boundaryRenderer,
      style: {
        color: item.color,
        weight: 3,
        fillColor: item.color,
        fillOpacity: 0.16,
      },
    }).addTo(map);
    layer.bindTooltip(item.name, { sticky: true });
    boundaryLayers.push(layer);
  });
}

function renderList() {
  if (!points.length) {
    markerList.innerHTML = "<li>暂无点位，点击地图开始标记。</li>";
    return;
  }

  markerList.innerHTML = points
    .map((point, index) => {
      const note = point.note ? `<div class="marker-note">${escapeHtml(point.note)}</div>` : "";
      const address = point.address
        ? `<div class="marker-note">${escapeHtml(point.address)}</div>`
        : '<div class="marker-note">地址解析中或暂无地址</div>';
      return `
        <li>
          <span class="marker-title">${index + 1}. ${escapeHtml(point.name)}</span>
          ${address}
          ${note}
          <div class="marker-note">${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}</div>
          <span class="item-actions no-print">
            <button type="button" data-action="locate" data-id="${point.id}">定位</button>
            <button type="button" data-action="delete" data-id="${point.id}">删除</button>
          </span>
        </li>
      `;
    })
    .join("");
}

function refreshAll() {
  redrawMarkers();
  redrawBoundaries();
  renderList();
  renderBoundaryList();
  savePoints();
  saveBoundaries();
}

function addPoint({ lat, lng, name, note = "", address = "", shortLabel = "" }) {
  points.push({
    id: crypto.randomUUID(),
    lat: Number(lat),
    lng: Number(lng),
    name: name?.trim() || `点位 ${points.length + 1}`,
    note: note.trim(),
    address: (address || "").trim(),
    shortLabel: (shortLabel || "").trim(),
  });
  refreshAll();
}

function getShortLabel(point) {
  if (point.shortLabel && point.shortLabel.trim()) return point.shortLabel.trim();
  if (point.address && point.address.trim()) {
    return point.address.split(",")[0].trim() || point.name;
  }
  return point.name;
}

function setDrawerOpen(open) {
  bulkDrawer.classList.toggle("open", open);
  drawerMask.classList.toggle("open", open);
}

function fitAll() {
  const bounds = getAllBounds();
  if (!bounds) return;
  map.fitBounds(bounds, {
    paddingTopLeft: [48, 86],
    paddingBottomRight: [48, 48],
    animate: true,
  });
}

function getAllBounds() {
  let bounds = null;
  points.forEach((point) => {
    const ll = L.latLng(point.lat, point.lng);
    bounds = bounds ? bounds.extend(ll) : L.latLngBounds(ll, ll);
  });
  boundaryLayers.forEach((layer) => {
    const b = layer.getBounds();
    if (!b || !b.isValid()) return;
    bounds = bounds ? bounds.extend(b) : b;
  });
  return bounds;
}

function escapeHtml(raw) {
  if (raw === null || raw === undefined) return "";
  return raw
    .toString()
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderSearchResults() {
  if (!currentSearchItems.length) {
    searchResults.innerHTML = "";
    return;
  }

  searchResults.innerHTML = currentSearchItems
    .map(
      (item, index) => `
      <li>
        <div class="search-title">${index + 1}. ${escapeHtml(item.display_name)}</div>
        <div class="search-meta">${Number(item.lat).toFixed(6)}, ${Number(item.lon).toFixed(6)}</div>
        <span class="item-actions">
          <button type="button" data-search-action="locate" data-id="${escapeHtml(item.place_id)}">定位</button>
          <button type="button" data-search-action="add" data-id="${escapeHtml(item.place_id)}">添加点位</button>
        </span>
      </li>
    `
    )
    .join("");
}

function renderBoundaryResults() {
  if (!boundarySearchItems.length) {
    boundaryResults.innerHTML = "";
    return;
  }
  boundaryResults.innerHTML = boundarySearchItems
    .map(
      (item, idx) => `
      <li>
        <div class="search-title">${idx + 1}. ${escapeHtml(item.display_name)}</div>
        <span class="item-actions">
          <button type="button" data-b-action="locate" data-id="${escapeHtml(item.place_id)}">定位</button>
          <button type="button" data-b-action="add" data-id="${escapeHtml(item.place_id)}">标注范围</button>
        </span>
      </li>
    `
    )
    .join("");
}

function renderBoundaryList() {
  if (!boundaries.length) {
    selectedBoundaries.innerHTML = "";
    return;
  }
  selectedBoundaries.innerHTML = boundaries
    .map(
      (item) => `
      <li>
        <div class="boundary-item-head">
          <span class="boundary-chip" style="background:${escapeHtml(item.color)}"></span>
          <strong>${escapeHtml(item.name)}</strong>
        </div>
        <div class="search-meta">${escapeHtml(item.displayName)}</div>
        <span class="item-actions">
          <button type="button" data-bs-action="locate" data-id="${item.id}">定位</button>
          <button type="button" data-bs-action="remove" data-id="${item.id}">移除</button>
        </span>
      </li>
    `
    )
    .join("");
}

async function searchAddress(keyword) {
  const endpoint = new URL("https://nominatim.openstreetmap.org/search");
  endpoint.searchParams.set("q", keyword);
  endpoint.searchParams.set("format", "jsonv2");
  endpoint.searchParams.set("addressdetails", "1");
  endpoint.searchParams.set("limit", "8");
  endpoint.searchParams.set("accept-language", "zh-CN,zh,en");

  const response = await fetch(endpoint.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`请求失败（${response.status}）`);
  }
  return response.json();
}

async function searchBoundary(keyword) {
  const endpoint = new URL("https://nominatim.openstreetmap.org/search");
  endpoint.searchParams.set("q", keyword);
  endpoint.searchParams.set("format", "jsonv2");
  endpoint.searchParams.set("addressdetails", "1");
  endpoint.searchParams.set("polygon_geojson", "1");
  endpoint.searchParams.set("limit", "10");
  endpoint.searchParams.set("accept-language", "zh-CN,zh,en");

  const response = await fetch(endpoint.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`请求失败（${response.status}）`);
  }
  return response.json();
}

async function reverseGeocode(lat, lng) {
  const endpoint = new URL("https://nominatim.openstreetmap.org/reverse");
  endpoint.searchParams.set("lat", String(lat));
  endpoint.searchParams.set("lon", String(lng));
  endpoint.searchParams.set("format", "jsonv2");
  endpoint.searchParams.set("addressdetails", "1");
  endpoint.searchParams.set("accept-language", "zh-CN,zh,en");

  const response = await fetch(endpoint.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) return { full: "", short: "" };
  const data = await response.json();
  return {
    full: data.display_name || "",
    short: pickShortAddress(data.address, data.display_name || ""),
  };
}

function pickShortAddress(addressObj, fallbackDisplayName = "") {
  if (addressObj && typeof addressObj === "object") {
    const candidates = [
      addressObj.road,
      addressObj.pedestrian,
      addressObj.neighbourhood,
      addressObj.suburb,
      addressObj.residential,
      addressObj.village,
      addressObj.town,
      addressObj.city_district,
      addressObj.city,
    ];
    const first = candidates.find((item) => typeof item === "string" && item.trim());
    if (first) return first.trim();
  }
  return (fallbackDisplayName || "").split(",")[0].trim() || "未命名点位";
}

async function fillAddressForPoint(pointId) {
  const point = points.find((item) => item.id === pointId);
  if (!point || point.address) return;
  try {
    const geo = await reverseGeocode(point.lat, point.lng);
    if (!geo.full) return;
    point.address = geo.full;
    point.shortLabel = geo.short || point.shortLabel || "";
    refreshAll();
  } catch (err) {
    console.warn("反向地址解析失败:", err);
  }
}

function loadFromStorage() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (!saved) return;
  try {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return;
    points = parsed
      .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng))
      .map((item, index) => ({
        id: item.id || `legacy-${index}`,
        name: item.name || `点位 ${index + 1}`,
        note: item.note || "",
        address: item.address || "",
        shortLabel: item.shortLabel || "",
        lat: Number(item.lat),
        lng: Number(item.lng),
      }));
  } catch (err) {
    console.warn("存储数据解析失败:", err);
  }
}

function loadBoundariesFromStorage() {
  const saved = localStorage.getItem(STORAGE_BOUNDARY_KEY);
  if (!saved) return;
  try {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return;
    boundaries = parsed
      .filter((item) => item && item.geojson && item.id)
      .map((item, idx) => ({
        id: item.id,
        name: item.name || `行政区划 ${idx + 1}`,
        displayName: item.displayName || item.name || "",
        color: item.color || BOUNDARY_COLORS[idx % BOUNDARY_COLORS.length],
        geojson: item.geojson,
      }));
  } catch (err) {
    console.warn("行政区划数据解析失败:", err);
  }
}

function addBoundaryFromSearch(item) {
  const dup = boundaries.find((b) => b.displayName === item.display_name);
  if (dup) return;
  const name = pickShortAddress(item.address, item.display_name || "");
  boundaries.push({
    id: crypto.randomUUID(),
    name: name || `行政区划 ${boundaries.length + 1}`,
    displayName: item.display_name || "",
    color: BOUNDARY_COLORS[boundaries.length % BOUNDARY_COLORS.length],
    geojson: item.geojson,
  });
  refreshAll();
}

map.on("click", (event) => {
  addPoint({
    lat: event.latlng.lat,
    lng: event.latlng.lng,
    name: `点位 ${points.length + 1}`,
  });
  const newPoint = points[points.length - 1];
  if (newPoint && !newPoint.address) {
    fillAddressForPoint(newPoint.id);
  }
});

markerList.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const pointId = button.getAttribute("data-id");
  const action = button.getAttribute("data-action");
  const index = points.findIndex((item) => item.id === pointId);
  if (index < 0) return;

  if (action === "delete") {
    points.splice(index, 1);
    refreshAll();
  }
  if (action === "locate") {
    map.setView([points[index].lat, points[index].lng], Math.max(map.getZoom(), 15));
    leafletMarkers[index]?.openPopup();
  }
});

importBtn.addEventListener("click", () => {
  const text = bulkInput.value.trim();
  if (!text) return;
  try {
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      alert("导入失败：请提供 JSON 数组。");
      return;
    }
    const validPoints = parsed.filter(
      (item) => Number.isFinite(item.lat) && Number.isFinite(item.lng)
    );
    if (!validPoints.length) {
      alert("导入失败：没有有效经纬度。");
      return;
    }
    validPoints.forEach((item, idx) =>
      addPoint({
        lat: item.lat,
        lng: item.lng,
        name: item.name || `导入点位 ${idx + 1}`,
        note: item.note || "",
        address: item.address || "",
        shortLabel: item.shortLabel || "",
      })
    );
    setDrawerOpen(false);
    fitAll();
  } catch (err) {
    alert(`导入失败：${err.message}`);
  }
});

exportBtn.addEventListener("click", () => {
  bulkInput.value = JSON.stringify(points, null, 2);
  bulkInput.focus();
  bulkInput.select();
});

openImportBtn.addEventListener("click", () => {
  setDrawerOpen(true);
  bulkInput.focus();
});

openExportBtn.addEventListener("click", () => {
  setDrawerOpen(true);
  bulkInput.value = JSON.stringify(points, null, 2);
});

drawerCloseBtn.addEventListener("click", () => setDrawerOpen(false));
drawerMask.addEventListener("click", () => setDrawerOpen(false));

fitBtn.addEventListener("click", fitAll);
savePngBtn.addEventListener("click", () => {
  saveMapAsPng({ fitToAll: true });
});
saveCurrentPngBtn.addEventListener("click", () => {
  saveMapAsPng({ fitToAll: false });
});

function waitMapMoveEnd(timeoutMs = 700) {
  return new Promise((resolve) => {
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      resolve();
    };
    map.once("moveend", () => setTimeout(finish, 80));
    setTimeout(finish, timeoutMs);
  });
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const exists = Array.from(document.scripts).some((script) => script.src === src);
    if (exists) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`加载失败: ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureHtml2Canvas() {
  if (typeof window.html2canvas === "function") return;
  const sources = [
    "https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js",
    "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",
  ];
  for (const src of sources) {
    try {
      await loadScriptOnce(src);
      if (typeof window.html2canvas === "function") return;
    } catch (_err) {
      // Continue trying next source.
    }
  }
  throw new Error("html2canvas 加载失败，请检查网络或 CDN 访问权限。");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function drawTitleOnCanvas(canvas, title) {
  const safeTitle = (title || "").trim();
  if (!safeTitle) return;
  const ctx = canvas.getContext("2d");
  const padX = 28;
  const padY = 18;
  const boxX = 34;
  const boxY = 26;
  const fontSize = Math.max(30, Math.round(canvas.width * 0.025));
  ctx.font = `600 ${fontSize}px "Noto Serif SC", "PingFang SC", "Microsoft YaHei", serif`;
  const maxTextWidth = canvas.width - 180;
  const textWidth = Math.min(maxTextWidth, ctx.measureText(safeTitle).width);
  const boxWidth = textWidth + padX * 2;
  const boxHeight = fontSize + padY * 2;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.strokeStyle = "rgba(20,24,32,0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const r = 12;
  ctx.moveTo(boxX + r, boxY);
  ctx.lineTo(boxX + boxWidth - r, boxY);
  ctx.quadraticCurveTo(boxX + boxWidth, boxY, boxX + boxWidth, boxY + r);
  ctx.lineTo(boxX + boxWidth, boxY + boxHeight - r);
  ctx.quadraticCurveTo(boxX + boxWidth, boxY + boxHeight, boxX + boxWidth - r, boxY + boxHeight);
  ctx.lineTo(boxX + r, boxY + boxHeight);
  ctx.quadraticCurveTo(boxX, boxY + boxHeight, boxX, boxY + boxHeight - r);
  ctx.lineTo(boxX, boxY + r);
  ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1c1f26";
  ctx.fillText(safeTitle, boxX + padX, boxY + boxHeight - padY);
}

function applySoftCornerMask(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const radius = Math.max(8, Math.round(Math.min(w, h) * 0.006));
  const masked = document.createElement("canvas");
  masked.width = w;
  masked.height = h;
  const mctx = masked.getContext("2d");
  roundRectPath(mctx, 0, 0, w, h, radius);
  mctx.clip();
  mctx.drawImage(canvas, 0, 0);
  return masked;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function bindPaperFrameInteractions() {
  function beginAction(type, event) {
    const preset = getActivePaperPreset();
    if (!preset || !frameRect) return;
    event.preventDefault();
    event.stopPropagation();
    frameAction = {
      type,
      startX: event.clientX,
      startY: event.clientY,
      origin: { ...frameRect },
      aspect: preset.width / preset.height,
      mapDragEnabled: map.dragging.enabled(),
    };
    if (frameAction.mapDragEnabled) map.dragging.disable();
  }

  paperFrame.addEventListener("pointerdown", (event) => {
    const target = event.target;
    if (target === paperFrameHandle) {
      beginAction("resize", event);
      return;
    }
    beginAction("move", event);
  });

  window.addEventListener("pointermove", (event) => {
    if (!frameAction) return;
    const stageRect = document.querySelector(".map-stage").getBoundingClientRect();
    if (frameAction.type === "move") {
      const dx = event.clientX - frameAction.startX;
      const dy = event.clientY - frameAction.startY;
      frameRect = clampFrameRect({
        x: frameAction.origin.x + dx,
        y: frameAction.origin.y + dy,
        width: frameAction.origin.width,
        height: frameAction.origin.height,
      });
      applyPaperFrameRect();
      return;
    }

    const localX = Math.max(0, Math.min(stageRect.width, event.clientX - stageRect.left));
    let nextWidth = Math.max(120, localX - frameAction.origin.x);
    let nextHeight = nextWidth / frameAction.aspect;
    if (frameAction.origin.y + nextHeight > stageRect.height) {
      nextHeight = stageRect.height - frameAction.origin.y;
      nextWidth = nextHeight * frameAction.aspect;
    }
    frameRect = clampFrameRect({
      x: frameAction.origin.x,
      y: frameAction.origin.y,
      width: nextWidth,
      height: nextHeight,
    });
    applyPaperFrameRect();
  });

  window.addEventListener("pointerup", () => {
    if (!frameAction) return;
    if (frameAction.mapDragEnabled) map.dragging.enable();
    frameAction = null;
  });
}

async function waitForTilesReady(timeoutMs = 3200, stableMs = 220) {
  const root = document.getElementById("map");
  const start = Date.now();
  let stableStart = 0;

  while (Date.now() - start < timeoutMs) {
    const tiles = root.querySelectorAll(".leaflet-tile");
    let ready = tiles.length > 0;
    for (const tile of tiles) {
      if (!tile.complete || tile.naturalWidth === 0) {
        ready = false;
        break;
      }
    }

    if (ready) {
      if (!stableStart) stableStart = Date.now();
      if (Date.now() - stableStart >= stableMs) return;
    } else {
      stableStart = 0;
    }
    await sleep(80);
  }
}

async function saveMapAsPng({ fitToAll = true } = {}) {
  try {
    await ensureHtml2Canvas();
  } catch (err) {
    alert(err.message);
    return;
  }

  const originalCenter = map.getCenter();
  const originalZoom = map.getZoom();
  setDrawerOpen(false);
  const stageElement = document.querySelector(".map-stage");
  const preset = getActivePaperPreset();
  const usePaperFrame = Boolean(preset);
  const titleSnapshot = titleInput.value.trim();
  const hideTopLeftTitle = usePaperFrame && Boolean(titleSnapshot);

  if (hideTopLeftTitle) {
    mapTitleText.classList.add("capture-hidden");
  }
  redrawBoundaries();
  map.invalidateSize();
  if (!usePaperFrame && fitToAll && getAllBounds()) {
    fitAll();
    await waitMapMoveEnd(900);
  } else {
    await sleep(180);
  }

  map.invalidateSize();
  if (!usePaperFrame && fitToAll && getAllBounds()) {
    fitAll();
    await waitMapMoveEnd(900);
  } else {
    await sleep(120);
  }
  await waitForTilesReady();

  try {
    const stageRect = stageElement.getBoundingClientRect();
    const frameRectOnScreen = paperFrame.getBoundingClientRect();
    const dynamicScale =
      usePaperFrame && frameRect
        ? Math.max(
            1,
            Math.min(5, preset.width / Math.max(1, frameRectOnScreen.width))
          )
        : Math.min(window.devicePixelRatio || 2, 2);
    const canvas = await window.html2canvas(stageElement, {
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#ffffff",
      ignoreElements: (element) =>
        element.id === "paperFrameOverlay" || element.id === "drawerMask",
      scale: dynamicScale,
      logging: false,
    });

    let outputCanvas = canvas;
    if (usePaperFrame && frameRect) {
      const sx = Math.max(0, (frameRectOnScreen.left - stageRect.left) * dynamicScale);
      const sy = Math.max(0, (frameRectOnScreen.top - stageRect.top) * dynamicScale);
      const sw = Math.max(1, frameRectOnScreen.width * dynamicScale);
      const sh = Math.max(1, frameRectOnScreen.height * dynamicScale);
      const cropped = document.createElement("canvas");
      cropped.width = preset.width;
      cropped.height = preset.height;
      const ctx = cropped.getContext("2d");
      ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, preset.width, preset.height);
      drawTitleOnCanvas(cropped, titleSnapshot);
      outputCanvas = cropped;
    }
    outputCanvas = applySoftCornerMask(outputCanvas);

    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 19).replaceAll(":", "-");
    const suffix = usePaperFrame ? exportPreset.value : "screen";
    link.download = `map-export-${suffix}-${stamp}.png`;
    link.href = outputCanvas.toDataURL("image/png");
    link.click();
  } catch (err) {
    alert(`保存 PNG 失败：${err.message}`);
  } finally {
    if (hideTopLeftTitle) {
      mapTitleText.classList.remove("capture-hidden");
    }
    map.invalidateSize();
    map.setView(originalCenter, originalZoom, { animate: false });
  }
}

clearBtn.addEventListener("click", () => {
  const ok = window.confirm("确认清空全部点位吗？");
  if (!ok) return;
  points = [];
  refreshAll();
});

clearBoundariesBtn.addEventListener("click", () => {
  boundaries = [];
  refreshAll();
});

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const keyword = searchInput.value.trim();
  if (!keyword) return;

  searchStatus.textContent = "正在搜索地址...";
  currentSearchItems = [];
  renderSearchResults();

  try {
    const result = await searchAddress(keyword);
    if (!Array.isArray(result) || !result.length) {
      searchStatus.textContent = "未找到匹配地址，请尝试更详细的关键词。";
      return;
    }
    currentSearchItems = result.filter(
      (item) => Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lon))
    );
    renderSearchResults();
    searchStatus.textContent = `找到 ${currentSearchItems.length} 条候选地址。`;
    const first = currentSearchItems[0];
    if (first) {
      map.setView([Number(first.lat), Number(first.lon)], 15);
    }
  } catch (err) {
    searchStatus.textContent = `搜索失败：${err.message}`;
  }
});

searchResults.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.getAttribute("data-search-action");
  const id = button.getAttribute("data-id");
  const item = currentSearchItems.find((it) => String(it.place_id) === id);
  if (!item) return;

  const lat = Number(item.lat);
  const lng = Number(item.lon);
  const title = (item.name || item.display_name || "").split(",")[0].trim() || "搜索点位";
  const shortLabel = pickShortAddress(item.address, item.display_name || "");

  if (action === "locate") {
    map.setView([lat, lng], 17);
  }
  if (action === "add") {
    addPoint({
      lat,
      lng,
      name: title,
      note: item.display_name || "",
      address: item.display_name || "",
      shortLabel,
    });
    map.setView([lat, lng], 17);
  }
});

searchClearBtn.addEventListener("click", () => {
  currentSearchItems = [];
  renderSearchResults();
  searchStatus.textContent = "";
});

boundaryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const keyword = boundaryInput.value.trim();
  if (!keyword) return;
  boundaryStatus.textContent = "正在查询行政区划边界...";
  boundarySearchItems = [];
  renderBoundaryResults();

  try {
    const result = await searchBoundary(keyword);
    boundarySearchItems = result.filter(
      (item) =>
        item &&
        item.geojson &&
        (item.class === "boundary" ||
          item.type === "administrative" ||
          item.addresstype === "administrative")
    );
    if (!boundarySearchItems.length) {
      boundaryStatus.textContent = "未找到可用于绘制范围的行政区划。";
      return;
    }
    renderBoundaryResults();
    boundaryStatus.textContent = `找到 ${boundarySearchItems.length} 条可用范围。`;
  } catch (err) {
    boundaryStatus.textContent = `查询失败：${err.message}`;
  }
});

boundaryResults.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.getAttribute("data-b-action");
  const id = button.getAttribute("data-id");
  const item = boundarySearchItems.find((it) => String(it.place_id) === id);
  if (!item) return;

  if (action === "locate") {
    const tempLayer = L.geoJSON(item.geojson);
    const b = tempLayer.getBounds();
    if (b.isValid()) map.fitBounds(b, { padding: [30, 30] });
  }
  if (action === "add") {
    addBoundaryFromSearch(item);
    fitAll();
  }
});

selectedBoundaries.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const action = button.getAttribute("data-bs-action");
  const id = button.getAttribute("data-id");
  const idx = boundaries.findIndex((item) => item.id === id);
  if (idx < 0) return;

  if (action === "remove") {
    boundaries.splice(idx, 1);
    refreshAll();
    return;
  }
  if (action === "locate") {
    const layer = boundaryLayers[idx];
    if (!layer) return;
    const b = layer.getBounds();
    if (b.isValid()) map.fitBounds(b, { padding: [30, 30] });
  }
});

loadFromStorage();
loadBoundariesFromStorage();
refreshAll();
if (getAllBounds()) fitAll();

try {
  const meta = JSON.parse(localStorage.getItem(STORAGE_META_KEY) || "{}");
  if (typeof meta.title === "string") {
    titleInput.value = meta.title;
  }
} catch (_err) {
  // Ignore malformed local meta.
}
renderMapTitle();

titleInput.addEventListener("input", () => {
  renderMapTitle();
  saveMeta();
});

let minimalMode = true;
try {
  const ui = JSON.parse(localStorage.getItem(STORAGE_UI_KEY) || "{}");
  if (typeof ui.isMinimalMode === "boolean") {
    minimalMode = ui.isMinimalMode;
  }
} catch (_err) {
  // Ignore malformed UI state.
}
applyMinimalMode(minimalMode);

minimalModeBtn.addEventListener("click", () => {
  minimalMode = !minimalMode;
  applyMinimalMode(minimalMode);
  saveUiState(minimalMode);
});

try {
  const exportState = JSON.parse(localStorage.getItem(STORAGE_EXPORT_KEY) || "{}");
  if (exportState.preset && EXPORT_PRESETS[exportState.preset] !== undefined) {
    exportPreset.value = exportState.preset;
  }
} catch (_err) {
  // Ignore malformed export state.
}
updateExportPresetHint();

exportPreset.addEventListener("change", () => {
  updateExportPresetHint();
  saveExportPreset(exportPreset.value);
});

bindPaperFrameInteractions();

window.addEventListener("resize", () => {
  if (!getActivePaperPreset()) return;
  ensurePaperFrame();
});
