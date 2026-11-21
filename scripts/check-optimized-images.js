"use strict";
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const dir = path.join(__dirname, "..", "public");
const assets = [
  { source: "logo.png", optimized: "logo.webp", maxWidth: 512 },
  { source: "poster.png", optimized: "poster.webp", maxWidth: 1200 }
];

(async () => {
  for (const item of assets) {
    const source = path.join(dir, item.source);
    const optimized = path.join(dir, item.optimized);
    if (!fs.existsSync(source)) throw new Error("Missing original image: " + item.source);
    if (!fs.existsSync(optimized)) throw new Error("Missing optimized image: " + item.optimized);
    const metadata = await sharp(optimized).metadata();
    if (metadata.format !== "webp") throw new Error("Invalid WebP output: " + item.optimized);
    if (!metadata.width || metadata.width > item.maxWidth) throw new Error("Unexpected image dimensions: " + item.optimized);
    const originalBytes = fs.statSync(source).size;
    const optimizedBytes = fs.statSync(optimized).size;
    console.log("[assets-check] " + item.optimized + ": " + originalBytes + " -> " + optimizedBytes + " bytes (" + Math.round((1 - optimizedBytes / originalBytes) * 100) + "% change)");
  }
  console.log("[assets-check] Original PNG files preserved; optimized WebP files valid.");
})().catch(error => {
  console.error("[assets-check] " + error.message);
  process.exitCode = 1;
});
