"use strict";
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC_DIR = path.join(__dirname, "..", "public");
const IMAGE_JOBS = [
  { input: "logo.png", output: "logo.webp", width: 512, quality: 82 },
  { input: "poster.png", output: "poster.webp", width: 1200, quality: 80 }
];

async function optimizeImages() {
  const available = IMAGE_JOBS.filter(job => fs.existsSync(path.join(PUBLIC_DIR, job.input)));
  if (!available.length) {
    console.log("[assets] No source images found; skipping WebP generation.");
    return [];
  }
  let sharp;
  try { sharp = require("sharp"); }
  catch (error) { throw new Error("The sharp image processor is required to generate WebP assets.", { cause: error }); }
  const results = [];
  for (const job of available) {
    const input = path.join(PUBLIC_DIR, job.input);
    const output = path.join(PUBLIC_DIR, job.output);
    await sharp(input, { failOn: "error", limitInputPixels: 40000000 })
      .rotate()
      .resize({ width: job.width, withoutEnlargement: true })
      .webp({ quality: job.quality, effort: 5, smartSubsample: true })
      .toFile(output);
    const before = fs.statSync(input).size;
    const after = fs.statSync(output).size;
    results.push({ input: job.input, output: job.output, before, after, saved: Math.max(0, before - after) });
    console.log("[assets] " + job.input + " -> " + job.output + ": " + before + " -> " + after + " bytes");
  }
  return results;
}

if (require.main === module) {
  optimizeImages().catch(error => {
    console.error("[assets] WebP generation failed:", error.message);
    process.exitCode = 1;
  });
}
module.exports = { IMAGE_JOBS, optimizeImages };
