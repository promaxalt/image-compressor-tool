const express = require("express");
const multer = require("multer");
const sharp = require("sharp");
const archiver = require("archiver");
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const TEMP_DIR = path.join(__dirname, "temp");

if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

const store = new Map();
const TTL_MS = 60 * 60 * 1000;

function safeBaseName(name) {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_");
}

function chooseQuality(preset, custom) {
  if (preset === "high") return 85;
  if (preset === "medium") return 65;
  if (preset === "low") return 45;

  const num = Number(custom);
  if (!Number.isFinite(num)) return 70;
  return Math.max(1, Math.min(100, Math.round(num)));
}

function resolveOutputMeta(mime, originalName) {
  const ext = path.extname(originalName).toLowerCase();
  if (mime === "image/jpeg" || mime === "image/jpg" || ext === ".jpg" || ext === ".jpeg") {
    return { ext: ".jpg", type: "jpeg" };
  }
  if (mime === "image/png" || ext === ".png") {
    return { ext: ".png", type: "png" };
  }
  if (mime === "image/webp" || ext === ".webp") {
    return { ext: ".webp", type: "webp" };
  }
  return null;
}

async function compressImage(file, quality) {
  const meta = resolveOutputMeta(file.mimetype, file.originalname);
  if (!meta) {
    return { unsupported: true };
  }

  const input = sharp(file.buffer, { failOn: "none" });
  const originalMeta = await input.metadata();

  let pipeline = sharp(file.buffer, { failOn: "none", limitInputPixels: false });
  if (meta.type === "jpeg") {
    pipeline = pipeline.jpeg({ quality, mozjpeg: true });
  } else if (meta.type === "png") {
    pipeline = pipeline.png({ quality, compressionLevel: 9, palette: true });
  } else {
    pipeline = pipeline.webp({ quality, effort: 4 });
  }

  const outputBuffer = await pipeline.toBuffer();
  const compressedMeta = await sharp(outputBuffer).metadata();

  return {
    unsupported: false,
    outputBuffer,
    outputExt: meta.ext,
    original: {
      width: originalMeta.width || 0,
      height: originalMeta.height || 0,
      bytes: file.size,
    },
    compressed: {
      width: compressedMeta.width || 0,
      height: compressedMeta.height || 0,
      bytes: outputBuffer.length,
    },
  };
}

function scheduleDelete(id) {
  setTimeout(async () => {
    const item = store.get(id);
    if (!item) return;
    try {
      await fsp.unlink(item.path);
    } catch (_) {
      // Ignore cleanup errors.
    }
    store.delete(id);
  }, TTL_MS).unref();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 30, fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = ["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(file.mimetype);
    cb(ok ? null : new Error(`不支持的格式: ${file.mimetype}`), ok);
  },
});

app.use(express.static(path.join(__dirname, "public")));

app.post("/api/compress", upload.array("images", 30), async (req, res) => {
  try {
    const files = req.files || [];
    if (!files.length) {
      return res.status(400).json({ message: "请至少上传一张图片。" });
    }

    const quality = chooseQuality(req.body.qualityPreset, req.body.qualityCustom);
    const results = [];

    for (const file of files) {
      const compressed = await compressImage(file, quality);
      if (compressed.unsupported) {
        results.push({
          originalName: file.originalname,
          error: "当前只支持 JPG/PNG/WebP",
        });
        continue;
      }

      const id = crypto.randomUUID();
      const cleanName = safeBaseName(path.parse(file.originalname).name);
      const outName = `${cleanName}_compressed${compressed.outputExt}`;
      const outPath = path.join(TEMP_DIR, `${id}-${outName}`);
      await fsp.writeFile(outPath, compressed.outputBuffer);

      store.set(id, {
        id,
        name: outName,
        path: outPath,
        mime: file.mimetype,
      });
      scheduleDelete(id);

      const ratio = compressed.original.bytes > 0
        ? (1 - compressed.compressed.bytes / compressed.original.bytes) * 100
        : 0;

      results.push({
        id,
        originalName: file.originalname,
        downloadName: outName,
        original: compressed.original,
        compressed: compressed.compressed,
        ratio: Number(ratio.toFixed(2)),
        previewUrl: `/api/file/${id}`,
        downloadUrl: `/api/download/${id}`,
      });
    }

    return res.json({ quality, results });
  } catch (error) {
    return res.status(500).json({ message: error.message || "压缩失败" });
  }
});

app.get("/api/file/:id", async (req, res) => {
  const item = store.get(req.params.id);
  if (!item) {
    return res.status(404).send("文件不存在或已过期");
  }

  return res.sendFile(item.path);
});

app.get("/api/download/:id", async (req, res) => {
  const item = store.get(req.params.id);
  if (!item) {
    return res.status(404).send("文件不存在或已过期");
  }

  return res.download(item.path, item.name);
});

app.get("/api/download-zip", async (req, res) => {
  const ids = String(req.query.ids || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!ids.length) {
    return res.status(400).json({ message: "缺少下载文件 ID" });
  }

  const items = ids
    .map((id) => store.get(id))
    .filter(Boolean);

  if (!items.length) {
    return res.status(404).json({ message: "可下载文件不存在或已过期" });
  }

  res.setHeader("Content-Type", "application/zip");
  res.setHeader("Content-Disposition", 'attachment; filename="compressed-images.zip"');

  const archive = archiver("zip", { zlib: { level: 9 } });
  archive.on("error", (err) => {
    res.status(500).end(err.message);
  });

  archive.pipe(res);
  for (const item of items) {
    archive.file(item.path, { name: item.name });
  }
  archive.finalize();
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ message: `上传失败: ${err.message}` });
  }
  return res.status(400).json({ message: err.message || "请求错误" });
});

app.listen(PORT, () => {
  console.log(`Image Compressor running at http://localhost:${PORT}`);
});
