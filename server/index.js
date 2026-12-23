// server/index.js — سرور اصلی پورت 8100
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const multer = require("multer");
const db = require("./db");
const core = require("./core");
const researcher = require("./researcher");

// ============ Deep merge helper (fix #1) ============
function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function deepMerge(base, override) {
  if (!isPlainObject(base)) base = {};
  if (!isPlainObject(override)) return base;
  const out = { ...base };
  for (const key of Object.keys(override)) {
    const ov = override[key];
    if (isPlainObject(ov) && isPlainObject(base[key])) {
      out[key] = deepMerge(base[key], ov);
    } else if (ov !== undefined) {
      out[key] = ov;
    }
  }
  return out;
}

// ============ Default config (fix #2, #3) ============
const DEFAULT_CONFIG = {
  owner: {
    password_sha256: ""
  },
  server: {
    port: 8100,
    host: "0.0.0.0"
  },
  upload: {
    max_size_bytes: 5 * 1024 * 1024
  },
  research: {
    enabled: false
  },
  features: {
    uploads: false,
    hosted_ai: false
  },
  rules: {
    reject_topics: [],
    support_topics: []
  }
};

const configPath = path.join(__dirname, "..", "config.json");
let fileConfig = {};
try {
  if (process.env.CONFIG_JSON) {
    fileConfig = JSON.parse(process.env.CONFIG_JSON);
  } else if (fs.existsSync(configPath)) {
    fileConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
  }
} catch (err) {
  console.error("Failed to load config.json, falling back to defaults:", err.message);
  fileConfig = {};
}

const CONFIG = deepMerge(DEFAULT_CONFIG, fileConfig);

// Environment overrides (fix #2)
if (process.env.OWNER_PASSWORD) {
  CONFIG.owner = CONFIG.owner || {};
  CONFIG.owner.password_sha256 = crypto
    .createHash("sha256")
    .update(String(process.env.OWNER_PASSWORD))
    .digest("hex");
}
if (process.env.OWNER_PASSWORD_SHA256) {
  CONFIG.owner = CONFIG.owner || {};
  CONFIG.owner.password_sha256 = String(process.env.OWNER_PASSWORD_SHA256);
}
if (process.env.HOSTED_AI_ENABLED !== undefined) {
  CONFIG.features = CONFIG.features || {};
  CONFIG.features.hosted_ai = process.env.HOSTED_AI_ENABLED === "true";
}
if (process.env.UPLOADS_ENABLED !== undefined) {
  CONFIG.features = CONFIG.features || {};
  CONFIG.features.uploads = process.env.UPLOADS_ENABLED === "true";
}

// ============ Upload size limit (fix #6) ============
// Ensure the configured upload size is a finite, positive number, capped at 5 MB.
const MAX_UPLOAD_BYTES_HARD_CAP = 5 * 1024 * 1024;
const configuredUpload = Number(CONFIG.upload && CONFIG.upload.max_size_bytes);
const effectiveUploadBytes =
  Number.isFinite(configuredUpload) && configuredUpload > 0
    ? Math.min(configuredUpload, MAX_UPLOAD_BYTES_HARD_CAP)
    : MAX_UPLOAD_BYTES_HARD_CAP;
CONFIG.upload = CONFIG.upload || {};
CONFIG.upload.max_size_bytes = effectiveUploadBytes;

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, "..", "uploads", "quarantine");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, defaultCharset: "utf-8" }));

// Static files — public only (fix #11: this stays at the top for static serving,
// but catch-all fallback is moved to the end of the file).
app.use(express.static(path.join(__dirname, "..", "public"), {
  setHeaders(res, filePath) {
    if (/\.(html|js)$/i.test(filePath)) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
    }
    if (/\.(png|jpe?g|webp|svg|woff2?)$/i.test(filePath)) {
      res.setHeader(
        "Cache-Control",
        filePath.toLowerCase().endsWith(".webp")
          ? "public, max-age=2592000, stale-while-revalidate=604800"
          : "public, max-age=604800, stale-while-revalidate=86400"
      );
    }
  }
}));

// Upload middleware
const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: CONFIG.upload.max_size_bytes }
});

// ============ Fix #4: hashPwd safe string conversion ============
function hashPwd(p) {
  return crypto.createHash("sha256").update(String(p == null ? "" : p), "utf8").digest("hex");
}

// ============ Fix #5: safe owner auth ============
const HEX64_RE = /^[a-f0-9]{64}$/i;
function timingSafeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (!HEX64_RE.test(a) || !HEX64_RE.test(b)) return false;
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function ownerAuth(req, res, next) {
  try {
    const rawToken = req.headers["x-owner-token"];
    const token = String(rawToken == null ? "" : rawToken);
    if (!token) return res.status(401).json({ ok: false, error: "unauthorized" });
    const s = await db
      .prepare("SELECT * FROM owner_sessions WHERE token_hash=? AND revoked=0 AND expires_at > NOW()")
      .get(hashPwd(token));
    if (!s) return res.status(401).json({ ok: false, error: "invalid or expired token" });
    req.ownerSession = s;
    return next();
  } catch (e) {
    console.error("Owner authentication failed:", e);
    return res.status(503).json({ ok: false, error: "authentication_unavailable" });
  }
}

// ============ Fix #7: UTF-8 JSON ============
// Express JSON responses are UTF-8 by default (Content-Type: application/json; charset=utf-8).
// Add a helper to guarantee it explicitly.
function sendJsonUtf8(res, status, payload) {
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.send(JSON.stringify(payload));
}

app.get("/health", (req, res) => res.json({ ok: true }));

app.get("/poster.png", (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.type("png").sendFile(path.join(__dirname, "..", "public", "poster.png"), (err) => {
    if (err) console.error("poster.png send failed:", err.message);
  });
});

app.get("/logo.png", (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.type("png").sendFile(path.join(__dirname, "..", "public", "logo.png"), (err) => {
    if (err) console.error("logo.png send failed:", err.message);
  });
});

app.get("/start", async (req, res) => {
  try {
    const created = await core.createRequest();
    res.redirect(302, "/interview.html?token=" + encodeURIComponent(created.public_token));
  } catch (error) {
    console.error("Could not start interview:", error);
    res.status(503).send("شروع مصاحبه ممکن نشد. لطفاً دوباره تلاش کنید.");
  }
});

// ===== Public API =====
app.post("/api/request/start", async (req, res) => {
  try {
    const r = await core.createRequest();
    res.json({ ok: true, ...r });
  } catch (e) {
    console.error("Could not create request:", e);
    res.status(503).json({ ok: false, error: "request_creation_failed" });
  }
});

app.get("/api/request/:token", async (req, res) => {
  try {
    const reqRow = await core.getRequestByToken(req.params.token);
    if (!reqRow) return res.status(404).json({ ok: false, error: "not found" });
    const itv = await core.getInterviewByToken(req.params.token);
    const answers = JSON.parse(itv.answers_json || "{}");
    const next = await core.nextQuestion(itv);
    if (next?.key && next.key !== itv.current_gap) {
      await db.prepare("UPDATE interviews SET current_gap=? WHERE id=?").run(next.key, itv.id);
    }
    res.json({
      ok: true,
      request: reqRow,
      interview_id: itv.id,
      answers,
      next,
      question_count: itv.question_count,
      max: itv.max_questions
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post("/api/request/:token/answer", async (req, res) => {
  try {
    const itv = await core.getInterviewByToken(req.params.token);
    if (!itv) return res.status(404).json({ ok: false, error: "not found" });
    const r = await core.submitAnswer(itv.id, req.body.key, req.body.value, req.body.certainty);
    res.json(r);
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message || "answer_submission_failed" });
  }
});

app.post("/api/request/:token/summary", async (req, res) => {
  try {
    const itv = await core.getInterviewByToken(req.params.token);
    if (!itv) return res.status(404).json({ ok: false, error: "not found" });
    const existing = await db
      .prepare("SELECT * FROM summaries WHERE request_id=? ORDER BY version DESC LIMIT 1")
      .get(itv.request_id);
    if (existing && itv.status === "completed" && existing.status !== "needs_revision") {
      let saved = {};
      try {
        saved = JSON.parse(existing.content_json || "{}");
      } catch {}
      return res.json({
        ok: true,
        summary_id: existing.id,
        version: existing.version,
        content: saved.summary || saved.content || existing.content_json
      });
    }

    let answers;
    try {
      answers = typeof itv.answers_json === "string"
        ? JSON.parse(itv.answers_json || "{}")
        : (itv.answers_json || {});
    } catch (e) {
      return res.status(400).json({ ok: false, error: "پاسخ‌های مصاحبه قابل خواندن نیستند." });
    }

    let summaryContent = null;
    let smartError = null;
    try {
      if (CONFIG.features?.hosted_ai) {
        const smart = await core.smartSummary(answers);
        if (typeof smart === "string" && smart.trim()) summaryContent = smart.trim();
      }
    } catch (e) {
      smartError = e.message;
    }

    if (!summaryContent) {
      try {
        const rule = await core.buildSummary(itv.id);
        return res.json(rule);
      } catch (e) {
        return res.status(502).json({
          ok: false,
          error: "تولید خلاصه ناموفق بود؛ هم خلاصه هوشمند و هم خلاصه مبتنی بر قواعد شکست خوردند.",
          smart_error: smartError,
          rule_error: e.message
        });
      }
    }

    const sid = "sum_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const prev = await db.prepare("SELECT MAX(version) AS v FROM summaries WHERE request_id=?").get(itv.request_id);
    const version = Number(prev.v || 0) + 1;
    await db
      .prepare("INSERT INTO summaries (id, request_id, version, content_json) VALUES (?, ?, ?, ?)")
      .run(sid, itv.request_id, version, JSON.stringify({ summary: summaryContent, answers }));
    await db.prepare("UPDATE interviews SET status='completed', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(itv.id);
    await db.prepare("UPDATE requests SET status='awaiting_summary_approval', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(itv.request_id);

    return res.json({ ok: true, summary_id: sid, version, content: summaryContent });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

app.post("/api/summary/:id/approve", async (req, res) => {
  try {
    const summary = await db.prepare("SELECT * FROM summaries WHERE id=?").get(req.params.id);
    if (!summary) return res.status(404).json({ ok: false, error: "summary_not_found" });
    const request = await db.prepare("SELECT public_token FROM requests WHERE id=?").get(summary.request_id);
    if (!request || !req.body.token || request.public_token !== req.body.token) {
      return res.status(403).json({ ok: false, error: "invalid_request_token" });
    }
    const result = await core.approveSummary(req.params.id);
    res.json(result);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post("/api/summary/:id/revision", async (req, res) => {
  try {
    const summary = await db.prepare("SELECT * FROM summaries WHERE id=?").get(req.params.id);
    if (!summary) return res.status(404).json({ ok: false, error: "summary_not_found" });
    const request = await db.prepare("SELECT public_token FROM requests WHERE id=?").get(summary.request_id);
    if (!request || !req.body.token || request.public_token !== req.body.token) {
      return res.status(403).json({ ok: false, error: "invalid_request_token" });
    }
    const result = await core.requestRevision(req.params.id, req.body.note);
    res.json(result);
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.post("/api/request/:token/reject", async (req, res) => {
  try {
    const request = await core.getRequestByToken(req.params.token);
    if (!request) return res.status(404).json({ ok: false, error: "request_not_found" });
    if (request.status !== "awaiting_summary_approval") {
      return res.status(409).json({ ok: false, error: "request_cannot_be_rejected_in_current_state" });
    }
    const summary = await db
      .prepare("SELECT id, status FROM summaries WHERE request_id=? ORDER BY version DESC LIMIT 1")
      .get(request.id);
    if (!summary || summary.status === "approved") {
      return res.status(409).json({ ok: false, error: "summary_already_approved_or_missing" });
    }
    await db.prepare("UPDATE requests SET status='rejected', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(request.id);
    await db.prepare("UPDATE interviews SET status='abandoned', updated_at=CURRENT_TIMESTAMP WHERE request_id=?").run(request.id);
    await db
      .prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('requester','request_rejected','request',?,?)")
      .run(request.id, "درخواست توسط ثبت‌کننده رد شد.");
    return res.json({ ok: true, status: "rejected" });
  } catch (e) {
    console.error("Request rejection failed:", e);
    return res.status(500).json({ ok: false, error: "request_rejection_failed" });
  }
});

app.post("/api/request/:token/submit", async (req, res) => {
  try {
    const request = await core.getRequestByToken(req.params.token);
    if (!request) return res.status(404).json({ ok: false, error: "request_not_found" });
    const approved = await db
      .prepare("SELECT id FROM summaries WHERE request_id=? AND status='approved' ORDER BY version DESC LIMIT 1")
      .get(request.id);
    if (!approved) return res.status(409).json({ ok: false, error: "summary_must_be_approved_first" });
    await db.prepare("UPDATE requests SET status='submitted', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(request.id);
    await db
      .prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('requester','request_submitted','request',?,?)")
      .run(request.id, "درخواست برای بررسی آزمایشگاه ارسال شد.");
    res.json({ ok: true, status: "submitted" });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Upload endpoint with Multer error handling (fix #8)
app.post(
  "/api/request/:token/upload",
  (req, res, next) => {
    if (!CONFIG.features?.uploads) return res.status(503).json({ ok: false, error: "uploads_disabled_on_free_host" });
    next();
  },
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return sendJsonUtf8(res, 413, {
            ok: false,
            error: "file_too_large",
            message: "حجم فایل بیش از حد مجاز است. حداکثر " + Math.round(CONFIG.upload.max_size_bytes / (1024 * 1024)) + " مگابایت."
          });
        }
        console.error("Upload middleware error:", err.message);
        return sendJsonUtf8(res, 400, { ok: false, error: "upload_failed", message: "بارگذاری فایل ممکن نشد." });
      }
      return next();
    });
  },
  async (req, res) => {
    if (!req.file) return res.status(400).json({ ok: false, error: "no file" });
    const filePath = req.file.path;
    try {
      const reqRow = await core.getRequestByToken(req.params.token);
      if (!reqRow) {
        fs.unlinkSync(filePath);
        return res.status(404).json({ ok: false, error: "request not found" });
      }
      const existingCount = (
        await db.prepare("SELECT COUNT(*) AS c FROM uploaded_files WHERE request_id=?").get(reqRow.id)
      ).c;
      if (existingCount >= 5) {
        fs.unlinkSync(filePath);
        return res.status(400).json({ ok: false, error: "max_files_reached", message: "حداکثر ۵ فایل در هر درخواست" });
      }
      const detected = core.detectFileType(filePath, req.file.originalname);
      const ext = path.extname(req.file.originalname).toLowerCase();
      const expectedType = core.EXT_TO_TYPE[ext];
      if (!detected.valid) {
        fs.unlinkSync(filePath);
        return res.status(400).json({
          ok: false,
          error: "invalid_file_content",
          message: detected.reason || "unknown file type"
        });
      }
      if (expectedType && detected.type !== expectedType) {
        fs.unlinkSync(filePath);
        return res.status(400).json({ ok: false, error: "extension_mismatch", expected: expectedType, detected: detected.type });
      }
      if (!expectedType) {
        fs.unlinkSync(filePath);
        return res.status(400).json({ ok: false, error: "extension_not_allowed", ext });
      }
      const fileId = "file_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
      const storedName = crypto.randomUUID() + ext;
      const safeOriginal = core.sanitizeFilename(req.file.originalname);
      const fileBuffer = fs.readFileSync(filePath);
      const sha = crypto.createHash("sha256").update(fileBuffer).digest("hex");
      await db
        .prepare(
          "INSERT INTO uploaded_files (id, request_id, original_name, stored_name, mime_type, size_bytes, sha256, status, file_data) VALUES (?, ?, ?, ?, ?, ?, ?, 'quarantined', ?)"
        )
        .run(fileId, reqRow.id, safeOriginal, storedName, req.file.mimetype, req.file.size, sha, fileBuffer);
      fs.unlinkSync(filePath);
      res.json({
        ok: true,
        file_id: fileId,
        status: "quarantined",
        size: req.file.size,
        detected_type: detected.type,
        sha256: sha.slice(0, 16) + "..."
      });
    } catch (e) {
      try {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {}
      res.status(500).json({ ok: false, error: e.message });
    }
  }
);

// ===== Owner login (fix #5) =====
app.post("/api/owner/login", async (req, res) => {
  const p = String(req.body.password == null ? "" : req.body.password);
  const expected = String((CONFIG.owner && CONFIG.owner.password_sha256) || "");
  if (!HEX64_RE.test(expected)) {
    console.error("Owner password hash is missing or invalid in configuration.");
    return res.status(503).json({ ok: false, error: "owner_password_not_configured" });
  }
  const provided = hashPwd(p);
  if (!timingSafeHexEqual(provided, expected)) {
    await db
      .prepare("INSERT INTO audit_log (actor_type, action, details) VALUES ('system','owner_login_failed',?)")
      .run(JSON.stringify({ ip: req.ip }));
    return res.status(401).json({ ok: false, error: "invalid password" });
  }
  const token = crypto.randomBytes(24).toString("hex");
  const id = "sess_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
  const expires = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
  await db
    .prepare("INSERT INTO owner_sessions (id, token_hash, expires_at, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)")
    .run(id, hashPwd(token), expires, req.ip, req.headers["user-agent"] || "");
  await db
    .prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id) VALUES ('owner','login','session',?)")
    .run(id);
  res.json({ ok: true, token, expires });
});

app.post("/api/owner/logout", ownerAuth, async (req, res) => {
  await db.prepare("UPDATE owner_sessions SET revoked=1 WHERE id=?").run(req.ownerSession.id);
  res.json({ ok: true });
});

app.get("/api/owner/requests", ownerAuth, async (req, res) => {
  const rows = await db
    .prepare(
      "SELECT r.*, (SELECT s.content_json FROM summaries s WHERE s.request_id=r.id ORDER BY s.version DESC LIMIT 1) AS latest_summary FROM requests r ORDER BY r.created_at DESC"
    )
    .all();
  res.json({ ok: true, requests: rows });
});

app.get("/api/owner/file/:id/download", ownerAuth, async (req, res) => {
  try {
    const file = await db
      .prepare("SELECT original_name, mime_type, file_data FROM uploaded_files WHERE id=?")
      .get(req.params.id);
    if (!file || !file.file_data) return res.status(404).json({ ok: false, error: "file_not_found" });
    const filename = String(file.original_name || "attachment").replace(/[\r\n"]/g, "_");
    res.setHeader("Content-Type", file.mime_type || "application/octet-stream");
    res.setHeader("Content-Length", file.file_data.length);
    res.setHeader("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(filename));
    return res.send(file.file_data);
  } catch (e) {
    console.error("File download failed:", e);
    return res.status(500).json({ ok: false, error: "file_download_failed" });
  }
});

// Connection test — use CONFIG.features.hosted_ai (fix #13)
app.post("/api/owner/connection-test", ownerAuth, async (req, res) => {
  const results = { openrouter: { ok: false }, tavily: { ok: false } };
  if (!CONFIG.features?.hosted_ai) {
    results.openrouter.message = "قابلیت هوش مصنوعی میزبانی‌شده فعال نیست.";
  } else if (!process.env.OPENROUTER_API_KEY || !process.env.OPENROUTER_MODEL) {
    results.openrouter.message = "کلید یا مدل اصلی تنظیم نشده است.";
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.OPENROUTER_API_KEY,
          "Content-Type": "application/json",
          "HTTP-Referer":
            process.env.SITE_URL || "https://hoosh-mosahebe-gar-laboratory-2cyp.onrender.com",
          "X-Title": "Hoosh Interview Laboratory"
        },
        body: JSON.stringify({
          model: process.env.OPENROUTER_MODEL,
          messages: [{ role: "user", content: "فقط بنویس: اتصال برقرار است." }],
          max_tokens: 20,
          temperature: 0
        }),
        signal: controller.signal
      });
      const raw = await response.text();
      if (!response.ok) {
        let detail = "";
        try {
          detail = JSON.parse(raw).error?.message || "";
        } catch {}
        results.openrouter.message =
          "خطای ارائه‌دهنده (HTTP " + response.status + ")" + (detail ? ": " + detail.slice(0, 180) : "");
      } else {
        const data = JSON.parse(raw);
        results.openrouter.ok = Boolean(data.choices?.[0]?.message?.content?.trim());
        results.openrouter.message = results.openrouter.ok
          ? "پاسخ آزمایشی دریافت شد."
          : "پاسخ مدل خالی بود.";
      }
    } catch (error) {
      results.openrouter.message =
        error.name === "AbortError" ? "مهلت پاسخ مدل تمام شد." : "ارتباط با ارائه‌دهنده برقرار نشد.";
    } finally {
      clearTimeout(timer);
    }
  }

  if (!process.env.TAVILY_API_KEY) {
    results.tavily.message = "کلید Tavily تنظیم نشده است.";
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: process.env.TAVILY_API_KEY,
          query: "OpenAI API documentation",
          search_depth: "basic",
          max_results: 1
        }),
        signal: controller.signal
      });
      const raw = await response.text();
      if (!response.ok) {
        results.tavily.message = "خطای سرویس جست‌وجو (HTTP " + response.status + ").";
      } else {
        const data = JSON.parse(raw);
        results.tavily.ok = Array.isArray(data.results);
        results.tavily.message = results.tavily.ok ? "جست‌وجوی آزمایشی موفق بود." : "پاسخ جست‌وجو معتبر نبود.";
      }
    } catch (error) {
      results.tavily.message =
        error.name === "AbortError" ? "مهلت پاسخ جست‌وجو تمام شد." : "ارتباط با سرویس جست‌وجو برقرار نشد.";
    } finally {
      clearTimeout(timer);
    }
  }

  res.json({ ok: results.openrouter.ok && results.tavily.ok, results });
});

// AI status — use CONFIG.features.hosted_ai (fix #13)
app.get("/api/owner/ai-status", ownerAuth, async (req, res) => {
  res.json({
    ok: true,
    hosted_ai_enabled: Boolean(CONFIG.features?.hosted_ai),
    provider_key_configured: Boolean(process.env.OPENROUTER_API_KEY),
    primary_model_configured: Boolean(process.env.OPENROUTER_MODEL),
    reviewer_model_configured: Boolean(process.env.OPENROUTER_REVIEW_MODEL),
    web_search_configured: Boolean(
      process.env.TAVILY_API_KEY || process.env.SERPAPI_API_KEY || process.env.BRAVE_SEARCH_API_KEY
    ),
    email_provider_configured: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
    uploads_enabled: Boolean(CONFIG.features?.uploads),
    connection_tested: false
  });
});

app.get("/api/owner/request/:id", ownerAuth, async (req, res) => {
  try {
    const r = await db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!r) return res.status(404).json({ ok: false });

    // Fix #9: safely parse answers_json later; here we just pass through.
    const [itv, sums, files, perms, reports] = await Promise.all([
      db.prepare("SELECT * FROM interviews WHERE request_id=?").get(r.id),
      db.prepare("SELECT * FROM summaries WHERE request_id=? ORDER BY version DESC").all(r.id),
      db
        .prepare(
          "SELECT id, original_name, mime_type, size_bytes, sha256, status, created_at FROM uploaded_files WHERE request_id=? ORDER BY created_at DESC"
        )
        .all(r.id),
      db.prepare("SELECT * FROM research_permissions WHERE request_id=?").all(r.id),
      db
        .prepare(
          "SELECT id, status, created_at, completed_at, content_json FROM research_reports WHERE request_id=? ORDER BY created_at DESC, id DESC"
        )
        .all(r.id)
    ]);
    const audit = await db
      .prepare("SELECT * FROM audit_log WHERE target_id=? OR target_id=? ORDER BY created_at DESC")
      .all(r.id, itv ? itv.id : "");

    const reportsLight = reports.map((x) => ({
      id: x.id,
      status: x.status,
      created_at: x.created_at,
      completed_at: x.completed_at,
      content_json: x.content_json
    }));
    const auditLight = audit.slice(0, 20).map((x) => ({
      action: x.action,
      created_at: x.created_at,
      details: x.details
    }));
    const interviewLight = itv
      ? {
          id: itv.id,
          status: itv.status,
          answers_json: itv.answers_json,
          created_at: itv.created_at
        }
      : null;

    res.json({
      ok: true,
      request: r,
      interview: interviewLight,
      summaries: sums,
      files,
      permissions: perms,
      reports: reportsLight,
      audit: auditLight
    });
  } catch (error) {
    console.error("Owner request detail failed:", error);
    res.status(503).json({ ok: false, error: "request_detail_unavailable" });
  }
});

app.post("/api/owner/request/:id/revision", ownerAuth, async (req, res) => {
  try {
    const request = await db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!request) return res.status(404).json({ ok: false, error: "request_not_found" });
    const summary = await db
      .prepare("SELECT * FROM summaries WHERE request_id=? ORDER BY version DESC LIMIT 1")
      .get(request.id);
    if (!summary) return res.status(409).json({ ok: false, error: "summary_not_found" });
    const revised = String(req.body.content || "").trim();
    if (revised.length < 30) return res.status(400).json({ ok: false, error: "revision_too_short" });
    await core.requestRevision(summary.id, revised);
    await db
      .prepare(
        "INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner','summary_returned_for_revision','request',?,?)"
      )
      .run(request.id, JSON.stringify({ summary_id: summary.id, note: String(req.body.reason || "").slice(0, 1000) }));
    return res.json({ ok: true, status: "awaiting_summary_approval" });
  } catch (error) {
    console.error("Owner summary revision failed:", error);
    return res.status(500).json({ ok: false, error: "summary_revision_failed" });
  }
});

app.post("/api/owner/request/:id/research-permission", ownerAuth, async (req, res) => {
  const r = await db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
  if (!r) return res.status(404).json({ ok: false });
  if (!["summary_approved", "submitted"].includes(r.status)) {
    return res.status(400).json({ ok: false, error: "request_not_ready_for_research" });
  }
  const latest = await db
    .prepare("SELECT * FROM summaries WHERE request_id=? AND status='approved' ORDER BY version DESC LIMIT 1")
    .get(r.id);
  if (!latest) return res.status(400).json({ ok: false, error: "no approved summary" });
  const decision = req.body.decision === "granted" ? "granted" : "rejected";
  if (decision === "rejected") {
    await db
      .prepare(
        "INSERT INTO research_permissions (id, request_id, summary_id, owner_decision, decision_note) VALUES (?, ?, ?, ?, ?)"
      )
      .run("perm_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex"), r.id, latest.id, decision, req.body.note || "");
    await db.prepare("UPDATE requests SET status='submitted', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
    await db
      .prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner','research_rejected','request',?,?)")
      .run(r.id, JSON.stringify({ note: req.body.note || "" }));
    return res.json({ ok: true, decision, report: null });
  }
  let permission = await db
    .prepare(
      "SELECT * FROM research_permissions WHERE request_id=? AND summary_id=? AND owner_decision='granted' ORDER BY created_at DESC LIMIT 1"
    )
    .get(r.id, latest.id);
  const pid = permission ? permission.id : "perm_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
  if (!permission) {
    await db
      .prepare(
        "INSERT INTO research_permissions (id, request_id, summary_id, owner_decision, decision_note) VALUES (?, ?, ?, 'granted', ?)"
      )
      .run(pid, r.id, latest.id, req.body.note || "");
  }
  await db.prepare("UPDATE requests SET status='research_permitted', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
  let reportResult;
  try {
    reportResult = await researcher.processResearch(r.id, pid);
  } catch (error) {
    console.error("Research processing failed:", error);
    await db.prepare("UPDATE requests SET status='summary_approved', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
    return res
      .status(502)
      .json({ ok: false, error: "research_processing_failed", message: error.message, permission_id: pid });
  }

  await db
    .prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner',?, 'request', ?, ?)")
    .run("research_" + decision, r.id, JSON.stringify({ permission_id: pid }));

  res.json({
    ok: true,
    permission_id: pid,
    decision,
    report: reportResult,
    note: decision === "granted" ? "بسته پژوهش آماده‌ی تولید شد." : "درخواست پژوهش رد شد."
  });
});

// Sensitive paths — explicit 404
app.use("/data", async (req, res) => res.status(404).send("not found"));
app.use("/uploads", async (req, res) => res.status(404).send("not found"));
app.use("/server", async (req, res) => res.status(404).send("not found"));
app.use("/config.json", async (req, res) => res.status(404).send("not found"));
app.use("/package.json", async (req, res) => res.status(404).send("not found"));

// Track status
app.get("/api/request/:token/status", async (req, res) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  const token = String(req.params.token || "");
  if (!/^[a-f0-9]{32}$/i.test(token)) return res.status(400).json({ ok: false, error: "invalid_tracking_code" });
  try {
    let reqRow = null,
      lastError = null;
    for (let attempt = 0; attempt < 2 && !reqRow; attempt++) {
      try {
        reqRow = await core.getRequestByToken(token);
      } catch (error) {
        lastError = error;
        if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
    if (lastError && !reqRow) {
      console.error("Tracking status lookup failed:", lastError.message);
      return res.status(503).json({ ok: false, error: "status_temporarily_unavailable", retryable: true });
    }
    if (!reqRow) return res.status(404).json({ ok: false, error: "not_found" });

    const summary = await db
      .prepare("SELECT id, status FROM summaries WHERE request_id=? ORDER BY version DESC LIMIT 1")
      .get(reqRow.id);
    const permission = await db
      .prepare("SELECT owner_decision FROM research_permissions WHERE request_id=? ORDER BY created_at DESC LIMIT 1")
      .get(reqRow.id);
    const report = await db
      .prepare("SELECT status, created_at, completed_at FROM research_reports WHERE request_id=? ORDER BY created_at DESC, id DESC LIMIT 1")
      .get(reqRow.id);

    let workflow = { code: reqRow.status, label: "وضعیت درخواست در حال بررسی است." };
    if (report) {
      workflow = {
        code: "research_report_" + report.status,
        label:
          report.status === "completed"
            ? "گزارش پژوهش هوش مصنوعی تولید شده و در انتظار بررسی کیفی است."
            : report.status === "needs_revision"
            ? "پژوهش اجرا شده، اما گزارش هنوز معیارهای کیفیت را نگذرانده و نیازمند تکمیل است."
            : report.status === "failed"
            ? "اجرای پژوهش با خطا روبه‌رو شده و نیازمند بررسی مدیر سامانه است."
            : "پژوهش هوش مصنوعی در حال اجراست."
      };
    } else if (reqRow.status === "research_permitted") {
      workflow = { code: reqRow.status, label: "مجوز پژوهش صادر شده و هوش مصنوعی در حال آماده‌سازی گزارش است." };
    } else if (summary?.status === "approved" && !permission) {
      workflow = {
        code: "awaiting_research_permission",
        label:
          "خلاصه شما تأیید شده است؛ درخواست در انتظار بررسی و صدور مجوز آغاز پژوهش توسط مدیر سامانه است. هنوز گزارش هوش مصنوعی تولید نشده است."
      };
    } else if (summary?.status === "approved" && permission?.owner_decision === "rejected") {
      workflow = {
        code: "research_not_authorized",
        label:
          "پژوهش برای این درخواست مجوز نگرفته است؛ برای تصمیم بعدی نیازمند بررسی مدیر سامانه است."
      };
    } else if (reqRow.status === "submitted") {
      workflow = {
        code: "submitted",
        label: summary
          ? "درخواست ثبت شده و خلاصه آن در انتظار بررسی است."
          : "درخواست ثبت شده است؛ هنوز خلاصه نهایی برای پژوهش آماده نشده است."
      };
    }
    return res.json({
      ok: true,
      status: reqRow.status,
      summary_status: summary?.status || null,
      permission_status: permission?.owner_decision || null,
      report_status: report?.status || null,
      workflow,
      email: reqRow.email || null
    });
  } catch (error) {
    console.error("Tracking status handler failed:", error.message);
    return res.status(503).json({ ok: false, error: "status_temporarily_unavailable", retryable: true });
  }
});

app.get("/api/request/:token/delivery", async (req, res) => {
  try {
    const reqRow = await core.getRequestByToken(req.params.token);
    if (!reqRow) return res.status(404).json({ ok: false, error: "not_found" });
    if (reqRow.status !== "ready_for_delivery") return res.status(403).json({ ok: false, error: "delivery_not_ready" });
    const file = await db
      .prepare(
        "SELECT original_name, mime_type, file_data FROM uploaded_files WHERE request_id=? AND status='ready_for_delivery' ORDER BY created_at DESC LIMIT 1"
      )
      .get(reqRow.id);
    if (!file || !file.file_data) return res.status(404).json({ ok: false, error: "delivery_file_not_found" });
    const filename = String(file.original_name || "deliverable.md").replace(/[\r\n"]/g, "_");
    res.setHeader("Content-Type", file.mime_type || "text/markdown; charset=utf-8");
    res.setHeader("Content-Length", file.file_data.length);
    res.setHeader("Content-Disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(filename));
    return res.send(file.file_data);
  } catch (e) {
    console.error("Public delivery download failed:", e);
    return res.status(500).json({ ok: false, error: "delivery_download_failed" });
  }
});

app.post("/api/request/:token/email", async (req, res) => {
  try {
    const reqRow = await core.getRequestByToken(req.params.token);
    if (!reqRow) return res.status(404).json({ ok: false, error: "not_found" });
    if (reqRow.status !== "ready_for_delivery") return res.status(409).json({ ok: false, error: "delivery_not_ready" });
    const email = String(req.body.email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: "invalid_email" });
    await db.prepare("UPDATE requests SET email=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(email, reqRow.id);
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      return res.json({
        ok: true,
        email_saved: true,
        email_sent: false,
        message: "نشانی ذخیره شد؛ سرویس ارسال ایمیل هنوز پیکربندی نشده است."
      });
    }
    const deliveryUrl =
      (process.env.SITE_URL || "https://hoosh-mosahebe-gar-laboratory-2cyp.onrender.com") +
      "/api/request/" +
      encodeURIComponent(req.params.token) +
      "/delivery";
    const mailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [email],
        subject: "فایل نهایی درخواست آزمایشگاه",
        html:
          "<p>درخواست شما آماده تحویل است.</p><p><a href=\"" +
          deliveryUrl +
          "\">دریافت فایل نهایی</a></p><p>کد رهگیری را نزد خود نگه دارید.</p>"
      })
    });
    const mailBody = await mailResponse.text();
    if (!mailResponse.ok) {
      console.error("Email provider rejected delivery:", mailResponse.status, mailBody.slice(0, 300));
      return res.status(502).json({ ok: false, email_saved: true, error: "email_delivery_failed" });
    }
    return res.json({ ok: true, email_saved: true, email_sent: true });
  } catch (e) {
    console.error("Email registration/delivery failed:", e);
    res.status(500).json({ ok: false, error: "email_delivery_error" });
  }
});

app.post("/api/owner/lab-report/:id/rebuild", ownerAuth, async (req, res) => {
  try {
    const permission = await db
      .prepare(
        "SELECT id FROM research_permissions WHERE request_id=? AND owner_decision='granted' ORDER BY created_at DESC LIMIT 1"
      )
      .get(req.params.id);
    if (!permission) return res.status(403).json({ ok: false, error: "research_permission_required" });
    const result = await researcher.processResearch(req.params.id, permission.id, { force: true });
    if (!result.ok) return res.status(500).json({ ok: false, error: result.error || "research_rebuild_failed" });
    return res.json({ ok: true, report: result.packet, report_type: "regenerated_ai_research_report" });
  } catch (error) {
    console.error("Lab report rebuild failed:", error);
    return res.status(500).json({ ok: false, error: "lab_report_rebuild_failed" });
  }
});

app.get("/api/owner/lab-report/:id", ownerAuth, async (req, res) => {
  try {
    const reqRow = await db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!reqRow) return res.status(404).json({ ok: false, error: "request not found" });

    const permission = await db
      .prepare(
        "SELECT id FROM research_permissions WHERE request_id=? AND owner_decision='granted' ORDER BY created_at DESC LIMIT 1"
      )
      .get(req.params.id);
    if (!permission) return res.status(403).json({ ok: false, error: "research_permission_required" });

    const history = await db
      .prepare(
        "SELECT id, status, created_at, completed_at, content_json FROM research_reports WHERE request_id=? AND permission_id=? ORDER BY created_at DESC, id DESC"
      )
      .all(req.params.id, permission.id);
    const requestedVersion = String(req.query.version || "");
    const existing = requestedVersion ? history.find((item) => item.id === requestedVersion) : history[0];
    if (existing && existing.content_json) {
      const savedReport = JSON.parse(existing.content_json);
      savedReport.meta = { ...(savedReport.meta || {}), report_id: existing.id, report_version: history.length };
      return res.json({
        ok: true,
        report: savedReport,
        history: history.map((item, index) => ({
          id: item.id,
          version: history.length - index,
          status: item.status,
          created_at: item.created_at
        })),
        report_type: savedReport.meta?.ai_research_executed ? "ai_research_report" : "prepared_research_packet"
      });
    }
    if (requestedVersion) return res.status(404).json({ ok: false, error: "report_version_not_found" });

    const latestStatus = await db
      .prepare(
        "SELECT status, created_at FROM research_reports WHERE request_id=? AND permission_id=? ORDER BY created_at DESC, id DESC LIMIT 1"
      )
      .get(req.params.id, permission.id);
    if (latestStatus && latestStatus.status === "failed") {
      return res.status(200).json({
        ok: true,
        report_pending: false,
        status: "failed",
        error: "research_processing_failed",
        message: "research previously failed; use rebuild endpoint"
      });
    }
    setImmediate(() => {
      researcher.processResearch(req.params.id, permission.id).catch((err) => console.error("Background research failed:", err));
    });
    return res.status(202).json({
      ok: true,
      report_pending: true,
      status: "research_pending",
      message: "research started in background"
    });
  } catch (e) {
    console.error("Lab report retrieval failed:", e);
    res.status(500).json({ ok: false, error: "lab_report_unavailable" });
  }
});

const PORT = process.env.PORT || CONFIG.server.port || 8100;

// Owner approve/reject
app.post("/api/owner/request/:id/approve", ownerAuth, async (req, res) => {
  try {
    const reqRow = await db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!reqRow) return res.status(404).json({ ok: false, error: "request_not_found" });
    if (reqRow.status === "ready_for_delivery") {
      const existing = await db
        .prepare(
          "SELECT id FROM uploaded_files WHERE request_id=? AND status='ready_for_delivery' ORDER BY created_at DESC LIMIT 1"
        )
        .get(reqRow.id);
      return res.json({ ok: true, status: "ready_for_delivery", file_id: existing?.id || null });
    }
    const summary = await db
      .prepare("SELECT id FROM summaries WHERE request_id=? AND status='approved' ORDER BY version DESC LIMIT 1")
      .get(reqRow.id);
    if (!summary) return res.status(409).json({ ok: false, error: "approved_summary_required" });
    const permission = await db
      .prepare(
        "SELECT id FROM research_permissions WHERE request_id=? AND owner_decision='granted' ORDER BY created_at DESC LIMIT 1"
      )
      .get(reqRow.id);
    if (!permission) return res.status(409).json({ ok: false, error: "research_permission_required" });
    const report = await db
      .prepare(
        "SELECT status, content_json FROM research_reports WHERE request_id=? AND permission_id=? ORDER BY created_at DESC LIMIT 1"
      )
      .get(reqRow.id, permission.id);
    if (!report || !report.content_json) return res.status(409).json({ ok: false, error: "research_report_required" });
    const reportContent = JSON.parse(report.content_json);
    if (report.status !== "completed" || reportContent.quality_gate?.readiness !== "ready_for_build") {
      return res.status(409).json({ ok: false, error: "research_quality_gate_not_passed" });
    }
    const result = await core.deliverFinalFile(req.params.id);
    if (!result || !result.content) return res.status(500).json({ ok: false, error: "delivery_generation_failed" });
    const bytes = Buffer.from(result.content, "utf8");
    const fileId = "delivery_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
    const sha = crypto.createHash("sha256").update(bytes).digest("hex");
    await db
      .prepare(
        "INSERT INTO uploaded_files (id, request_id, original_name, stored_name, mime_type, size_bytes, sha256, status, file_data) VALUES (?, ?, ?, ?, ?, ?, ?, 'ready_for_delivery', ?)"
      )
      .run(fileId, reqRow.id, result.filename, result.filename, "text/markdown; charset=utf-8", bytes.length, sha, bytes);
    await db.prepare("UPDATE requests SET status='ready_for_delivery', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(reqRow.id);
    await db
      .prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner','request_approved','request',?,?)")
      .run(reqRow.id, JSON.stringify({ file_id: fileId, sha256: sha }));
    return res.json({ ok: true, status: "ready_for_delivery", file_id: fileId, filename: result.filename });
  } catch (e) {
    console.error("Final delivery approval failed:", e);
    res.status(500).json({ ok: false, error: "final_delivery_failed" });
  }
});

app.post("/api/owner/request/:id/reject", ownerAuth, async (req, res) => {
  try {
    const reqRow = await db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!reqRow) return res.status(404).json({ ok: false, error: "request not found" });

    await db.prepare("UPDATE requests SET status='rejected', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
    await db.prepare("UPDATE interviews SET status='abandoned', updated_at=CURRENT_TIMESTAMP WHERE request_id=?").run(req.params.id);

    await db
      .prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner','request_rejected','request',?,?)")
      .run(req.params.id, JSON.stringify({ reason: req.body.reason || "" }));

    res.json({ ok: true, status: "rejected" });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ============ Fix #11: fallback route at the very end ============
app.get("/*splat", async (req, res) => res.sendFile(path.join(__dirname, "..", "public", "index.html")));

async function start() {
  if (!CONFIG.owner?.password_sha256) {
    throw new Error("Set OWNER_PASSWORD or OWNER_PASSWORD_SHA256 before starting the public service.");
  }
  await db.init();
  app.listen(PORT, process.env.HOST || CONFIG.server.host || "0.0.0.0", () => {
    console.log("Server listening on port " + PORT);
    console.log("  - صفحه خوش‌آمد: /");
    console.log("  - پنل مالک: /owner.html");
    // Fix #12: corrected typo
    console.log("  - موتور پژوهشگر: فعال (ایزوله)");
  });
}

start().catch((err) => {
  console.error("Startup failed:", err);
  process.exit(1);
});