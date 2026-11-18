// server/index.js â€” Ø³Ø±ÙˆØ± Ù…Ø³ØªÙ‚Ù„ Ù¾ÙˆØ±Øª 8100
const express = require("express");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const multer = require("multer");
const db = require("./db");
const core = require("./core");
const researcher = require("./researcher");

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "config.json"), "utf8"));
const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// static ÙÙ‚Ø· public â€” Ø¨Ø¯ÙˆÙ† Ø¯Ø³ØªØ±Ø³ÛŒ Ø¨Ù‡ data Ùˆ uploads
app.use(express.static(path.join(__dirname, "..", "public")));

// ÙØ§ÛŒÙ„Ù‡Ø§
const upload = multer({
  dest: path.join(__dirname, "..", "uploads", "quarantine"),
  limits: { fileSize: CONFIG.upload.max_size_bytes }
});

// Ø§Ø­Ø±Ø§Ø² Ù‡ÙˆÛŒØª Ù…Ø§Ù„Ú© Ø¨Ø§ Ø±Ù…Ø² manirad
function hashPwd(p) { return crypto.createHash("sha256").update(p).digest("hex"); }
function ownerAuth(req, res, next) {
  const token = req.headers["x-owner-token"] || (req.query.token || "");
  if (!token) return res.status(401).json({ ok: false, error: "unauthorized" });
  const s = db.prepare("SELECT * FROM owner_sessions WHERE token_hash=? AND revoked=0 AND expires_at > CURRENT_TIMESTAMP").get(hashPwd(token));
  if (!s) return res.status(401).json({ ok: false, error: "invalid or expired token" });
  req.ownerSession = s;
  next();
}

// ===== Public API =====
app.post("/api/request/start", (req, res) => {
  const r = core.createRequest();
  res.json({ ok: true, ...r });
});

app.get("/api/request/:token", async (req, res) => {
  try {
    const reqRow = core.getRequestByToken(req.params.token);
    if (!reqRow) return res.status(404).json({ ok: false, error: "not found" });
    const itv = core.getInterviewByToken(req.params.token);
    const answers = JSON.parse(itv.answers_json || "{}");
    const next = core.nextQuestion(itv);
    res.json({ ok: true, request: reqRow, interview_id: itv.id, answers, next, question_count: itv.question_count, max: itv.max_questions });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post("/api/request/:token/answer", (req, res) => {
  const itv = core.getInterviewByToken(req.params.token);
  if (!itv) return res.status(404).json({ ok: false, error: "not found" });
  const r = core.submitAnswer(itv.id, req.body.key, req.body.value, req.body.certainty);
  res.json(r);
});

app.post("/api/request/:token/summary", async (req, res) => {
  try {
    const itv = core.getInterviewByToken(req.params.token);
    if (!itv) return res.status(404).json({ ok: false, error: "not found" });

    let answers;
    try {
      answers = typeof itv.answers_json === "string"
        ? JSON.parse(itv.answers_json || "{}")
        : (itv.answers_json || {});
    } catch (e) {
      return res.status(400).json({ ok: false, error: "پاسخ‌های مصاحبه قابل خواندن نیستند." });
    }

    // ابتدا تلاش با خلاصه‌سازی هوشمند (ابن‌سینا، پورت 5002)
    let summaryContent = null;
    let smartError = null;
    try {
      const smart = await core.smartSummary(answers);
      if (typeof smart === "string" && smart.trim()) summaryContent = smart.trim();
    } catch (e) {
      smartError = e.message;
    }

    // اگر خلاصه هوشمند موفق نبود، مسیر جایگزین: خلاصه مبتنی بر قواعد
    if (!summaryContent) {
      try {
        const rule = core.buildSummary(itv.id);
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

    // خلاصه هوشمند موفق بود — در دیتابیس ذخیره می‌شود
    const sid = "sum_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const prev = db.prepare("SELECT MAX(version) AS v FROM summaries WHERE request_id=?").get(itv.request_id);
    const version = (prev.v || 0) + 1;
    db.prepare("INSERT INTO summaries (id, request_id, version, content_json) VALUES (?, ?, ?, ?)")
      .run(sid, itv.request_id, version, JSON.stringify({ summary: summaryContent, answers }));
    db.prepare("UPDATE interviews SET status='completed', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(itv.id);
    db.prepare("UPDATE requests SET status='awaiting_summary_approval', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(itv.request_id);

    return res.json({ ok: true, summary_id: sid, version, content: summaryContent });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
});

app.post("/api/summary/:id/approve", (req, res) => {
  const r = core.approveSummary(req.params.id);
  res.json(r);
});

app.post("/api/summary/:id/revision", (req, res) => {
  const r = core.requestRevision(req.params.id, req.body.note);
  res.json(r);
});

app.post("/api/request/:token/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false, error: "no file" });
  const filePath = req.file.path;
  try {
    const reqRow = core.getRequestByToken(req.params.token);
    if (!reqRow) { fs.unlinkSync(filePath); return res.status(404).json({ ok: false, error: "request not found" }); }
    const existingCount = db.prepare("SELECT COUNT(*) AS c FROM uploaded_files WHERE request_id=?").get(reqRow.id).c;
    if (existingCount >= 5) {
      fs.unlinkSync(filePath);
      return res.status(400).json({ ok: false, error: "max_files_reached", message: "Ø­Ø¯Ø§Ú©Ø«Ø± Ûµ ÙØ§ÛŒÙ„ Ø¯Ø± Ù‡Ø± Ø¯Ø±Ø®ÙˆØ§Ø³Øª" });
    }
    const detected = core.detectFileType(filePath, req.file.originalname);
    const ext = path.extname(req.file.originalname).toLowerCase();
    const expectedType = core.EXT_TO_TYPE[ext];
    if (!detected.valid) {
      fs.unlinkSync(filePath);
      return res.status(400).json({ ok: false, error: "invalid_file_content", message: detected.reason || "unknown file type" });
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
    const finalPath = path.join(__dirname, "..", "uploads", "quarantine", storedName);
    fs.renameSync(filePath, finalPath);
    const safeOriginal = core.sanitizeFilename(req.file.originalname);
    const sha = crypto.createHash("sha256").update(fs.readFileSync(finalPath)).digest("hex");
    db.prepare("INSERT INTO uploaded_files (id, request_id, original_name, stored_name, mime_type, size_bytes, sha256, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'quarantined')")
      .run(fileId, reqRow.id, safeOriginal, storedName, req.file.mimetype, req.file.size, sha);
    res.json({ ok: true, file_id: fileId, status: "quarantined", size: req.file.size, detected_type: detected.type, sha256: sha.slice(0, 16) + "..." });
  } catch (e) {
    try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ===== Owner API =====
app.post("/api/owner/login", (req, res) => {
  const p = req.body.password || "";
  if (hashPwd(p) !== CONFIG.owner.password_sha256) {
    db.prepare("INSERT INTO audit_log (actor_type, action, details) VALUES ('system','owner_login_failed',?)").run(JSON.stringify({ ip: req.ip }));
    return res.status(401).json({ ok: false, error: "invalid password" });
  }
  const token = crypto.randomBytes(24).toString("hex");
  const id = "sess_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
  const expires = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
  db.prepare("INSERT INTO owner_sessions (id, token_hash, expires_at, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)")
    .run(id, hashPwd(token), expires, req.ip, req.headers["user-agent"] || "");
  db.prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id) VALUES ('owner','login','session',?)").run(id);
  res.json({ ok: true, token, expires });
});

app.post("/api/owner/logout", ownerAuth, (req, res) => {
  db.prepare("UPDATE owner_sessions SET revoked=1 WHERE id=?").run(req.ownerSession.id);
  res.json({ ok: true });
});

app.get("/api/owner/requests", ownerAuth, (req, res) => {
  const rows = db.prepare("SELECT * FROM requests ORDER BY created_at DESC").all();
  res.json({ ok: true, requests: rows });
});

app.get("/api/owner/request/:id", ownerAuth, (req, res) => {
  const r = db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
  if (!r) return res.status(404).json({ ok: false });
  const itv = db.prepare("SELECT * FROM interviews WHERE request_id=?").get(r.id);
  const sums = db.prepare("SELECT * FROM summaries WHERE request_id=? ORDER BY version DESC").all(r.id);
  const files = db.prepare("SELECT * FROM uploaded_files WHERE request_id=?").all(r.id);
  const perms = db.prepare("SELECT * FROM research_permissions WHERE request_id=?").all(r.id);
  const reports = db.prepare("SELECT * FROM research_reports WHERE request_id=?").all(r.id);
  const audit = db.prepare("SELECT * FROM audit_log WHERE target_id=? OR target_id=? ORDER BY created_at DESC").all(r.id, itv ? itv.id : "");
  res.json({ ok: true, request: r, interview: itv, summaries: sums, files, permissions: perms, reports, audit });
});

app.post("/api/owner/request/:id/research-permission", ownerAuth, (req, res) => {
  const r = db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
  if (!r) return res.status(404).json({ ok: false });
  if (r.status !== "summary_approved") return res.status(400).json({ ok: false, error: "summary not approved by requester" });
  const latest = db.prepare("SELECT * FROM summaries WHERE request_id=? AND status='approved' ORDER BY version DESC LIMIT 1").get(r.id);
  if (!latest) return res.status(400).json({ ok: false, error: "no approved summary" });
  const decision = req.body.decision === "granted" ? "granted" : "rejected";
  const pid = "perm_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
  db.prepare("INSERT INTO research_permissions (id, request_id, summary_id, owner_decision, decision_note) VALUES (?, ?, ?, ?, ?)")
    .run(pid, r.id, latest.id, decision, req.body.note || "");
  
  let reportResult = null;
  if (decision === "granted") {
    db.prepare("UPDATE requests SET status='research_permitted', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(r.id);
    // Ø§Ø¬Ø±Ø§ÛŒ Ø®Ø· Ù¾Ø±Ø¯Ø§Ø²Ø´ Ù¾ÙˆÙ‡Ø´Ú¯Ø± Ø§ÛŒØ²ÙˆÙ„Ù‡
    reportResult = researcher.processResearch(r.id, pid);
  }
  
  db.prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner',?, 'request', ?, ?)")
    .run("research_" + decision, r.id, JSON.stringify({ permission_id: pid }));
  
  res.json({
    ok: true,
    permission_id: pid,
    decision,
    report: reportResult,
    note: decision === "granted" ? "Ø¨Ø³ØªÙ‡ Ù¾ÙˆÙ‡Ø´ÛŒ Ø§ÛŒØ²ÙˆÙ„Ù‡ ØªÙˆÙ„ÛŒØ¯ Ùˆ Ø«Ø¨Øª Ø´Ø¯." : "Ø¯Ø±Ø®ÙˆØ§Ø³Øª Ù¾ÙˆÙ‡Ø´ Ø±Ø¯ Ø´Ø¯."
  });
});

// Ù…Ø³ÛŒØ±Ù‡Ø§ÛŒ Ø­Ø³Ø§Ø³ â€” 404 ØµØ±ÛŒØ­
app.use("/data", (req, res) => res.status(404).send("not found"));
app.use("/uploads", (req, res) => res.status(404).send("not found"));
app.use("/server", (req, res) => res.status(404).send("not found"));
app.use("/config.json", (req, res) => res.status(404).send("not found"));
app.use("/package.json", (req, res) => res.status(404).send("not found"));
// ==== Track Status & Email API ====
app.get("/api/request/:token/status", (req, res) => {
  try {
    const reqRow = core.getRequestByToken(req.params.token);
    if (!reqRow) return res.status(404).json({ ok: false, error: "not found" });
    let status = reqRow.status;
    if (status === 'archived') {
      const log = db.prepare("SELECT action FROM audit_log WHERE target_id=? AND action IN ('request_approved','request_rejected') ORDER BY created_at DESC LIMIT 1").get(reqRow.id);
      if (log) status = log.action === 'request_approved' ? 'approved' : 'rejected';
    }
    res.json({ ok: true, status, email: reqRow.email || null });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post("/api/request/:token/email", (req, res) => {
  try {
    const reqRow = core.getRequestByToken(req.params.token);
    if (!reqRow) return res.status(404).json({ ok: false, error: "not found" });
    const email = String(req.body.email || "").trim();
    if (!email || !email.includes("@")) return res.status(400).json({ ok: false, error: "invalid email" });
    db.prepare("UPDATE requests SET email=?, updated_at=CURRENT_TIMESTAMP WHERE id=?").run(email, reqRow.id);
    res.json({ ok: true, message: "Ø§ÛŒÙ…ÛŒÙ„ Ø«Ø¨Øª Ø´Ø¯" });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});
// ==== End Track Status ====
// ==== Send to AI API ====
// ==== Lab Report API (دریافت گزارش نهایی هوش برای ادمین) ====
app.get("/api/owner/lab-report/:id", ownerAuth, async (req, res) => {
  try {
    const reqRow = db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!reqRow) return res.status(404).json({ ok: false, error: "request not found" });
    
    // اگر گزارش از قبل وجود دارد آن را برگردان
    let existingReport = null;
    try {
      existingReport = db.prepare("SELECT * FROM research_reports WHERE request_id=?").get(req.params.id);
    } catch (e) {}
    
    if (existingReport && existingReport.content_json) {
      const parsed = JSON.parse(existingReport.content_json);
      return res.json({ ok: true, report: parsed });
    }
    
    // در غیر این صورت گزارش جدید تولید کن
    const result = await core.generateLabReport(req.params.id);
    if (result.error) return res.status(500).json({ ok: false, error: result.error });
    res.json({ ok: true, report: result.report });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
// ==== End Lab Report API ====
app.post("/api/request/:token/send-to-ai", async (req, res) => {
  try {
    const reqRow = core.getRequestByToken(req.params.token);
    if (!reqRow) return res.status(404).json({ ok: false, error: "request not found" });
    
    // Ø§Ø¬Ø±Ø§ÛŒ Ù‡ÙˆØ´ (ÙˆØ¨Ú¯Ø±Ø¯ÛŒ Ùˆ ØªØ­Ù„ÛŒÙ„)
    const result = await core.generateLabReport(reqRow.id);
    
    if (result.error) return res.status(500).json({ ok: false, error: result.error });
    
    res.json({ ok: true, message: "Ú¯Ø²Ø§Ø±Ø´ Ù‡ÙˆØ´ Ø¨Ø§ Ù…ÙˆÙÙ‚ÛŒØª ØªÙˆÙ„ÛŒØ¯ Ø´Ø¯", report: result.report });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
// ==== End Send to AI ====
app.get("/*splat", (req, res) => res.sendFile(path.join(__dirname, "..", "public", "index.html")));

const PORT = CONFIG.server.port || 8100;

// ==== Owner Approve/Reject API ====
app.post("/api/owner/request/:id/approve", ownerAuth, async (req, res) => {
  try {
    const reqRow = db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!reqRow) return res.status(404).json({ ok: false, error: "request not found" });
    
    // ØªØºÛŒÛŒØ± ÙˆØ¶Ø¹ÛŒØª Ø¨Ù‡ approved
    db.prepare("UPDATE requests SET status='archived', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
    
    // ØªÙˆÙ„ÛŒØ¯ ÙØ§ÛŒÙ„ ØªØ­ÙˆÛŒÙ„
    const result = await core.deliverFinalFile(req.params.id);
    if (result.error) return res.status(500).json({ ok: false, error: result.error });
    
    // Ø«Ø¨Øª Ø¯Ø± audit_log
    db.prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner','request_approved','request',?,?)")
      .run(req.params.id, JSON.stringify({ file: result.filePath }));
    
    res.json({ ok: true, status: "approved", file: result.filePath });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

app.post("/api/owner/request/:id/reject", ownerAuth, (req, res) => {
  try {
    const reqRow = db.prepare("SELECT * FROM requests WHERE id=?").get(req.params.id);
    if (!reqRow) return res.status(404).json({ ok: false, error: "request not found" });
    
    db.prepare("UPDATE requests SET status='archived', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(req.params.id);
    
    db.prepare("INSERT INTO audit_log (actor_type, action, target_type, target_id, details) VALUES ('owner','request_rejected','request',?,?)")
      .run(req.params.id, JSON.stringify({ reason: req.body.reason || "" }));
    
    res.json({ ok: true, status: "rejected" });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});
// ==== end Owner Approve/Reject ====

app.listen(PORT, CONFIG.server.host || "127.0.0.1", () => {
  console.log("âœ“ Ø³Ø±ÙˆØ± Ù…Ø³ØªÙ‚Ù„ Ø±ÙˆÛŒ http://" + CONFIG.server.host + ":" + PORT);
  console.log("  - ØµÙØ­Ù‡ Ø®ÙˆØ´Ø¢Ù…Ø¯: /");
  console.log("  - Ù¾Ù†Ù„ Ù…Ø§Ù„Ú©: /owner.html");
  console.log("  - Ù…Ø§ÙˆÙ„ Ù¾ÙˆÙ‡Ø´Ú¯Ø±: ÙØ¹Ø§Ù„ (Ø§ÛŒØ²ÙˆÙ„Ù‡)");
});










