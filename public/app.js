const fileInput = document.getElementById("fileInput");
const chooseBtn = document.getElementById("chooseBtn");
const dropZone = document.getElementById("dropZone");
const qualityPreset = document.getElementById("qualityPreset");
const qualityCustom = document.getElementById("qualityCustom");
const qualityValue = document.getElementById("qualityValue");
const customQualityWrap = document.getElementById("customQualityWrap");
const compressBtn = document.getElementById("compressBtn");
const downloadAllBtn = document.getElementById("downloadAllBtn");
const statusEl = document.getElementById("status");
const resultSection = document.getElementById("resultSection");
const cardTemplate = document.getElementById("cardTemplate");

const previewModal = document.getElementById("previewModal");
const closeModalBtn = document.getElementById("closeModalBtn");
const modalTitle = document.getElementById("modalTitle");
const modalOriginal = document.getElementById("modalOriginal");
const modalCompressed = document.getElementById("modalCompressed");
const modalOriginalMeta = document.getElementById("modalOriginalMeta");
const modalCompressedMeta = document.getElementById("modalCompressedMeta");

const zoomModal = document.getElementById("zoomModal");
const closeZoomBtn = document.getElementById("closeZoomBtn");
const zoomPrevBtn = document.getElementById("zoomPrevBtn");
const zoomNextBtn = document.getElementById("zoomNextBtn");
const zoomImage = document.getElementById("zoomImage");
const zoomIndicator = document.getElementById("zoomIndicator");

let selectedFiles = [];
let compressedIds = [];
let localObjectUrls = [];

const zoomState = {
  images: [],
  labels: [],
  index: 0,
};

let wheelLockUntil = 0;

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "-";
  const units = ["B", "KB", "MB", "GB"];
  let n = bytes;
  let idx = 0;
  while (n >= 1024 && idx < units.length - 1) {
    n /= 1024;
    idx += 1;
  }
  return `${n.toFixed(n < 10 && idx > 0 ? 2 : 1)} ${units[idx]}`;
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#b42318" : "";
}

function clearObjectUrls() {
  localObjectUrls.forEach((url) => URL.revokeObjectURL(url));
  localObjectUrls = [];
}

function updateSelectedFiles(files) {
  const list = Array.from(files || []).filter((f) => f.type.startsWith("image/"));
  selectedFiles = list;
  setStatus(list.length ? `已选择 ${list.length} 张图片。` : "尚未选择图片。");
  downloadAllBtn.disabled = true;
}

function lockBody() {
  document.body.style.overflow = "hidden";
}

function unlockBodyIfNoModal() {
  const anyOpen = !previewModal.classList.contains("hidden") || !zoomModal.classList.contains("hidden");
  if (!anyOpen) {
    document.body.style.overflow = "";
  }
}

function renderZoom() {
  if (!zoomState.images.length) return;
  zoomImage.src = zoomState.images[zoomState.index];
  const name = zoomState.labels[zoomState.index] || `第 ${zoomState.index + 1} 张`;
  zoomIndicator.textContent = `${name}  (${zoomState.index + 1}/${zoomState.images.length})`;
}

function stepZoom(step) {
  const len = zoomState.images.length;
  if (!len) return;
  zoomState.index = (zoomState.index + step + len) % len;
  renderZoom();
}

function openZoom(images, startIndex = 0, labels = []) {
  zoomState.images = images;
  zoomState.labels = labels;
  zoomState.index = Math.max(0, Math.min(startIndex, images.length - 1));
  renderZoom();
  zoomModal.classList.remove("hidden");
  lockBody();
}

function closeZoom() {
  zoomModal.classList.add("hidden");
  zoomImage.src = "";
  zoomIndicator.textContent = "";
  zoomState.images = [];
  zoomState.labels = [];
  zoomState.index = 0;
  unlockBodyIfNoModal();
}

function bindImageZoom(imgEl, images, startIndex, labels) {
  imgEl.classList.add("click-zoom");
  imgEl.onclick = () => openZoom(images, startIndex, labels);
}

function openPreviewModal(payload) {
  modalTitle.textContent = `图片对比预览 - ${payload.originalName}`;
  modalOriginal.src = payload.originalUrl;
  modalCompressed.src = payload.compressedUrl;
  modalOriginalMeta.textContent = payload.originalMeta;
  modalCompressedMeta.textContent = payload.compressedMeta;

  const group = [payload.originalUrl, payload.compressedUrl];
  const labels = ["原图", "压缩后"];
  bindImageZoom(modalOriginal, group, 0, labels);
  bindImageZoom(modalCompressed, group, 1, labels);

  previewModal.classList.remove("hidden");
  lockBody();
}

function closePreviewModal() {
  previewModal.classList.add("hidden");
  unlockBodyIfNoModal();
}

closeModalBtn.addEventListener("click", closePreviewModal);
previewModal.addEventListener("click", (e) => {
  if (e.target === previewModal) closePreviewModal();
});

closeZoomBtn.addEventListener("click", closeZoom);
zoomPrevBtn.addEventListener("click", () => stepZoom(-1));
zoomNextBtn.addEventListener("click", () => stepZoom(1));

zoomModal.addEventListener("wheel", (e) => {
  if (zoomModal.classList.contains("hidden")) return;
  e.preventDefault();
  const now = Date.now();
  if (now < wheelLockUntil) return;
  if (Math.abs(e.deltaY) < 8) return;
  stepZoom(e.deltaY > 0 ? 1 : -1);
  wheelLockUntil = now + 180;
}, { passive: false });

zoomModal.addEventListener("click", (e) => {
  if (e.target === zoomModal) closeZoom();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!zoomModal.classList.contains("hidden")) {
      closeZoom();
      return;
    }
    if (!previewModal.classList.contains("hidden")) {
      closePreviewModal();
    }
    return;
  }

  if (!zoomModal.classList.contains("hidden")) {
    if (["ArrowRight", "PageDown", "ArrowDown"].includes(e.key)) {
      stepZoom(1);
    } else if (["ArrowLeft", "PageUp", "ArrowUp"].includes(e.key)) {
      stepZoom(-1);
    }
  }
});

chooseBtn.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", (e) => updateSelectedFiles(e.target.files));

["dragenter", "dragover"].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((evt) => {
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    e.stopPropagation();
    dropZone.classList.remove("dragover");
  });
});

dropZone.addEventListener("drop", (e) => {
  updateSelectedFiles(e.dataTransfer.files);
});

qualityPreset.addEventListener("change", () => {
  const show = qualityPreset.value === "custom";
  customQualityWrap.hidden = !show;
});

qualityCustom.addEventListener("input", () => {
  qualityValue.textContent = `${qualityCustom.value}%`;
});

function createCard(originalFile, item) {
  const fragment = cardTemplate.content.cloneNode(true);
  const card = fragment.querySelector(".card");

  card.querySelector(".name").textContent = item.originalName;

  if (item.error) {
    card.querySelector(".preview-grid").remove();
    card.querySelector(".saving").textContent = item.error;
    card.querySelector(".card-actions").remove();
    return fragment;
  }

  const originalUrl = URL.createObjectURL(originalFile);
  localObjectUrls.push(originalUrl);

  const originalImg = card.querySelector(".original-preview");
  const compressedImg = card.querySelector(".compressed-preview");
  originalImg.src = originalUrl;
  compressedImg.src = item.previewUrl;

  const group = [originalUrl, item.previewUrl];
  const labels = ["原图", "压缩后"];
  bindImageZoom(originalImg, group, 0, labels);
  bindImageZoom(compressedImg, group, 1, labels);

  const originalMetaText = `${item.original.width} x ${item.original.height} | ${formatBytes(item.original.bytes)}`;
  const compressedMetaText = `${item.compressed.width} x ${item.compressed.height} | ${formatBytes(item.compressed.bytes)}`;

  card.querySelector(".original-meta").textContent = originalMetaText;
  card.querySelector(".compressed-meta").textContent = compressedMetaText;
  card.querySelector(".saving").textContent = `体积变化：${item.ratio >= 0 ? "减少" : "增加"} ${Math.abs(item.ratio).toFixed(2)}%`;

  const previewBtn = card.querySelector(".preview-btn");
  previewBtn.addEventListener("click", () => {
    openPreviewModal({
      originalName: item.originalName,
      originalUrl,
      compressedUrl: item.previewUrl,
      originalMeta: originalMetaText,
      compressedMeta: compressedMetaText,
    });
  });

  const link = card.querySelector(".download-link");
  link.href = item.downloadUrl;
  link.download = item.downloadName;

  return fragment;
}

compressBtn.addEventListener("click", async () => {
  if (!selectedFiles.length) {
    setStatus("请先选择图片。", true);
    return;
  }

  setStatus("正在压缩，请稍候...");
  compressBtn.disabled = true;
  downloadAllBtn.disabled = true;
  closePreviewModal();
  closeZoom();
  clearObjectUrls();
  resultSection.innerHTML = "";

  const formData = new FormData();
  selectedFiles.forEach((file) => formData.append("images", file));
  formData.append("qualityPreset", qualityPreset.value);
  formData.append("qualityCustom", qualityCustom.value);

  try {
    const response = await fetch("/api/compress", {
      method: "POST",
      body: formData,
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.message || "压缩失败");
    }

    compressedIds = [];
    data.results.forEach((item, index) => {
      const origin = selectedFiles[index];
      if (!origin) return;
      resultSection.appendChild(createCard(origin, item));
      if (!item.error) compressedIds.push(item.id);
    });

    downloadAllBtn.disabled = compressedIds.length === 0;
    setStatus(`压缩完成：成功 ${compressedIds.length} 张，质量 ${data.quality}%`);
  } catch (error) {
    setStatus(error.message || "压缩失败", true);
  } finally {
    compressBtn.disabled = false;
  }
});

downloadAllBtn.addEventListener("click", () => {
  if (!compressedIds.length) return;
  const ids = encodeURIComponent(compressedIds.join(","));
  window.location.href = `/api/download-zip?ids=${ids}`;
});

window.addEventListener("beforeunload", clearObjectUrls);
