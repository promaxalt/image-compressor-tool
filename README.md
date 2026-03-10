# 图片压缩工具

一个可本地运行的全栈图片压缩网站，支持 JPG/PNG/WebP 上传压缩、质量调节、前后对比、单图下载与批量 ZIP 下载。

## 功能

- 支持常见图片格式：JPG、PNG、WebP
- 质量设置：高 / 中 / 低 / 自定义百分比
- 压缩前后对比：尺寸、大小、预览图
- 批量处理：多图上传，支持一键下载 ZIP

## 技术栈

- 前端：HTML + CSS + Vanilla JavaScript
- 后端：Node.js + Express
- 图片处理：Sharp
- 上传处理：Multer
- 批量打包：Archiver

## 启动

```bash
cd D:\codex\work\second
npm install
npm run dev
```

打开：`http://localhost:3000`

## 目录

```text
second/
  public/
    index.html
    styles.css
    app.js
  server.js
  package.json
```

## 说明

- 上传文件会先在内存处理，再将压缩结果落地到 `temp/` 目录。
- 压缩结果默认保留 1 小时后自动清理。
- 当前格式支持：`image/jpeg` `image/png` `image/webp`。
