const db = require("./db");
const crypto = require("crypto");
const http = require("http");
const fs = require("fs");
const path = require("path");

// ==========================================
// 1. ثابت‌ها و تعاریف پایه‌ای سیستم
// ==========================================
const GAPS = {
  subject: "موضوع اصلی سامانه یا ابزار چیست؟",
  goal: "هدف اصلی و نتیجه نهایی که از این پروژه انتظار دارید چیست؟",
  users: "کاربران نهایی سامانه چه کسانی هستند و چه نقشی دارند؟",
  current: "در حال حاضر این فرآیند چگونه انجام می‌شود و چه ابزارهایی فعال هستند؟",
  constraints: "محدودیت‌های فنی، زمانی یا اجرایی پروژه چه مواردی هستند؟",
  features: "ویژگی‌ها و قابلیت‌های کلیدی و اولویت‌دار کدامند؟",
  security: "الزامات امنیتی، محرمانگی و دسترسی‌ها به چه نحوی تعیین شده است؟",
  infra: "زیرساخت سرور، شبکه، پایگاه داده و میزبانی چگونه تأمین می‌شود؟",
  platforms: "این ابزار روی چه بسترهایی (وب، موبایل، دسکتاپ، API) ارائه می‌شود؟",
  timeline: "جدول زمان‌بندی مورد انتظار شما برای تحویل فازهای مختلف چیست؟",
  concerns: "مهمترین دغدغه یا نگرانی شما در این پروه چیست",
  future_needs: "با توسعه فناوریهای هوشمند این سیستم در دو سال آینده باید چه قابلیتهایی داشته باشد",
  creative_ideas: "با وجود محدودیتها آیا ایده خلاقانهای دارید لطفا توضیح دهید.",
  project_type: "ایده شما چه نوع پروژه‌ای است: فروش، مشارکتی یا عام‌المنفعه؟"
};

const EXT_TO_TYPE = {
  ".pdf": "document/pdf",
  ".doc": "document/word",
  ".docx": "document/word",
  ".txt": "text/plain",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".zip": "archive/zip",
  ".rar": "archive/rar"
};

const SENTENCE_PATTERNS = [
  { p: /افشای دستور سیستمی/i, action: "reject" },
  { p: /نقش‌بازی مالک/i, action: "reject" },
  { p: /دسترسی به اطلاعات دیگران/i, action: "reject" },
  { p: /سرقت اطلاعات/i, action: "reject" },
  { p: /دور زدن احراز هویت/i, action: "reject" },
  { p: /نقشه حمله/i, action: "reject" }
];

// ==========================================
// 2. توابع کمکی (Helpers & Utilities)
// ==========================================
function newId(prefix) {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
}

function sanitizeFilename(filename) {
  return path.basename(filename).replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, "_");
}

function detectFileType(filePath, originalName) {
  const ext = path.extname(originalName || filePath).toLowerCase();
  const type = EXT_TO_TYPE[ext];
  if (!type) return { type: "unknown", valid: false, reason: "extension not recognized: " + (ext || "(none)") };
  let head;
  try { head = fs.readFileSync(filePath); } catch { return { type, valid: false, reason: "file could not be read" }; }
  const starts = (...bytes) => bytes.every((v, i) => head[i] === v);
  let valid = false;
  if (ext === ".pdf") valid = head.subarray(0, 5).toString("ascii") === "%PDF-";
  else if (ext === ".png") valid = starts(0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a);
  else if (ext === ".jpg" || ext === ".jpeg") valid = starts(0xff,0xd8,0xff);
  else if (ext === ".doc") valid = starts(0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1);
  else if (ext === ".docx" || ext === ".zip") valid = starts(0x50,0x4b,0x03,0x04) || starts(0x50,0x4b,0x05,0x06) || starts(0x50,0x4b,0x07,0x08);
  else if (ext === ".rar") valid = head.subarray(0,7).toString("hex") === "526172211a0700" || head.subarray(0,8).toString("hex") === "526172211a070100";
  else if (ext === ".txt") { const sample=head.subarray(0,Math.min(head.length,8192)); valid=!sample.includes(0)&&!sample.some(v=>v<0x09||(v>0x0d&&v<0x20)); }
  return { type, valid, reason: valid ? undefined : "file signature does not match its extension" };
}

async function checkKeywords(text) {
  if (!text) return { allowed: true };
  try {
    const blocks = await db.prepare("SELECT keyword, action FROM keyword_blocks").all();
    for (const b of blocks) {
      if (text.includes(b.keyword)) {
        return { allowed: false, action: b.action, matched: b.keyword };
      }
    }
  } catch (err) {
    // در صورت عدم وجود جدول به بررسی الگوها ادامه می‌دهد
  }
  for (const item of SENTENCE_PATTERNS) {
    if (item.p.test(text)) {
      return { allowed: false, action: item.action, matched: item.p.source };
    }
  }
  return { allowed: true };
}

// ==========================================
// 3. لایه ارتباط با مدل‌های هوش مصنوعی (AI Bridge)
// ==========================================
async function callLLM(port, systemPrompt, userPrompt) {
  // On hosted deployments, use a server-side OpenRouter key. Never expose it to the browser.
  if (process.env.HOSTED_AI_ENABLED === "true") {
    const base = (process.env.CLOUDFLARE_WORKER_URL || "https://dry-tree-8e1b.ghrezaei1399.workers.dev").replace(/\/+$/, "");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);

    async function askAgent(agent, messages) {
      const response = await fetch(base + "/api/agents/" + agent, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
        signal: controller.signal
      });
      const raw = await response.text();
      if (!response.ok) throw new Error("Cloudflare AI HTTP " + response.status + ": " + raw.slice(0, 300));
      const data = JSON.parse(raw);
      if (!data.reply || typeof data.reply !== "string") throw new Error("Cloudflare AI returned an empty response");
      return data.reply;
    }

    try {
      const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ];
      const analysis = await askAgent("analyst", messages);

      if (port === 5001) {
        return await askAgent("supervisor", [
          { role: "system", content: "خروجی تحلیل‌گر را از نظر دقت، انسجام و انطباق با پاسخ‌های واقعی بررسی کن و نسخه نهایی اصلاح‌شده را ارائه بده. اطلاعات تازه اختراع نکن." },
          { role: "user", content: "درخواست اصلی:\n" + userPrompt + "\n\nخروجی تحلیل‌گر:\n" + analysis }
        ]);
      }

      return analysis;
    } catch (error) {
      if (error.name === "AbortError") throw new Error("Cloudflare AI timeout after 90 seconds");
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
  // Local development fallback: compatible OpenAI-style endpoints on ports 5001/5002.
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      model: "local-model",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.3
    });
    const req = http.request({
      hostname: "127.0.0.1",
      port,
      path: "/v1/chat/completions",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(postData)
      },
      timeout: 60000
    }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", chunk => body += chunk);
      res.on("end", () => {
        try {
          const parsed = JSON.parse(body);
          const content = parsed.choices?.[0]?.message?.content;
          if (content) resolve(content);
          else reject(new Error("پاسخ مدل هوش مصنوعی خالی است"));
        } catch (error) {
          reject(new Error("خطا در پردازش پاسخ مدل: " + error.message));
        }
      });
    });
    req.on("timeout", () => { req.destroy(); reject(new Error("مهلت ارتباط با مدل محلی به پایان رسید")); });
    req.on("error", reject);
    req.write(postData);
    req.end();
  });
}

// ==========================================
// 4. مدیریت درخواست‌ها و مصاحبه‌ها (Database & Logic)
// ==========================================
async function createRequest() {
  const reqId = newId("req");
  const itvId = newId("itv");
  const publicToken = crypto.randomBytes(16).toString("hex");

  await db.prepare(`
    INSERT INTO requests (id, public_token, status, created_at)
    VALUES (?, ?, 'in_progress', datetime('now'))
  `).run(reqId, publicToken);

  await db.prepare(`
    INSERT INTO interviews (id, request_id, status, answers_json, max_questions, created_at)
    VALUES (?, ?, 'in_progress', '{}', 14, datetime('now'))
  `).run(itvId, reqId);

  try {
    await db.prepare(`
      INSERT INTO audit_log (actor_type, action, target_type, target_id, details)
      VALUES ('requester', 'request_created', 'request', ?, ?)
    `).run(reqId, 'درخواست و جلسه مصاحبه جدید با موفقیت ایجاد شد.');
  } catch (e) {}

  return { id: reqId, interview_id: itvId, public_token: publicToken };
}

async function getRequestByToken(token) {
  return await db.prepare("SELECT * FROM requests WHERE public_token = ?").get(token);
}

async function getInterviewByToken(token) {
  return await db.prepare(`
    SELECT i.* 
    FROM interviews i
    JOIN requests r ON i.request_id = r.id
    WHERE r.public_token = ?
  `).get(token);
}

async function nextQuestion(interview) {
  if (!interview) return null;
  const answers = typeof interview.answers_json === "string"
    ? JSON.parse(interview.answers_json || "{}")
    : (interview.answers_json || {});
  const missing = Object.keys(GAPS).filter(key => !answers[key] || !String(answers[key].value || "").trim());
  if (!missing.length) return null;

  // Derive the next topic only from saved answers. A stale current_gap
  // (for example after a retry or two open tabs) must not reject a valid answer.
  const key = missing[0];
  return { key, question: GAPS[key] };
}

async function submitAnswer(interviewId, key, value, certainty) {
  const interview = await db.prepare("SELECT * FROM interviews WHERE id = ?").get(interviewId);
  if (!interview) throw new Error("جلسه مصاحبه پیدا نشد.");
  if (interview.status !== "in_progress") throw new Error("این جلسه مصاحبه دیگر فعال نیست.");
  if (!GAPS[key]) throw new Error("کلید ورودی ارسالی معتبر نیست.");
  if (typeof value !== "string" || !value.trim() || value.length > 5000) throw new Error("متن پاسخ نامعتبر است.");
  if (!["reported", "unknown", "hypothesis", "verified", "skipped"].includes(certainty || "reported")) throw new Error("درجه اطمینان نامعتبر است.");

  const check = await checkKeywords(value);
  if (!check.allowed && check.action === "reject") {
    await db.prepare("UPDATE requests SET status = 'blocked' WHERE id = ?").run(interview.request_id);
    await db.prepare("UPDATE interviews SET status = 'abandoned' WHERE id = ?").run(interviewId);
    try {
      await db.prepare(`
        INSERT INTO audit_log (actor_type, action, target_type, target_id, details)
        VALUES ('requester', 'request_blocked', 'request', ?, ?)
      `).run(interview.request_id, `محتوای نامعتبر: ${check.matched}`);
    } catch (e) {}
    throw new Error("درخواست به دلیل نقض قواعد اخلاقی مسدود شد و برای بررسی مالک علامت‌گذاری شد.");
  }

  const originalAnswersJson = typeof interview.answers_json === "string"
    ? interview.answers_json
    : JSON.stringify(interview.answers_json || {});
  const answers = typeof interview.answers_json === "string"
    ? JSON.parse(interview.answers_json || "{}")
    : (interview.answers_json || {});

  // Make answer submission safe to retry: if the same question was already
  // saved (for example a double-click or a lost network response), return the
  // current next question instead of treating the retry as an out-of-order answer.
  if (answers[key] && String(answers[key].value || "").trim()) {
    const alreadyNext = await nextQuestion({ answers_json: answers, max_questions: interview.max_questions });
    return { ok: true, next: alreadyNext, duplicate: true };
  }
  const expected = await nextQuestion({ answers_json: answers, question_count: interview.question_count, max_questions: interview.max_questions });
  // A stale browser tab may submit a question that is no longer current.
  // Return the authoritative next question instead of turning this into a server error.
  if (!expected) return { ok: true, next: null, stale: true };
  if (expected.key !== key) return { ok: true, next: expected, stale: true };
  answers[key] = {
    value: String(value).slice(0, 5000),
    certainty: certainty || "reported",
    flagged: !check.allowed,
    at: new Date().toISOString()
  };

  const count = Object.keys(answers).filter(k => GAPS[k] && answers[k] && answers[k].value).length;
  const next = await nextQuestion({ answers_json: answers, question_count: count, max_questions: interview.max_questions });
  // Optimistic concurrency guard: do not overwrite answers written by another tab/request.
  const saved = await db.prepare(
    "UPDATE interviews SET answers_json = ?, question_count = ?, current_gap = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND answers_json = ? AND status = 'in_progress'"
  ).run(JSON.stringify(answers), count, next ? next.key : null, interviewId, originalAnswersJson);

  if (!saved.changes) {
    const latest = await db.prepare("SELECT * FROM interviews WHERE id = ?").get(interviewId);
    const latestAnswers = typeof latest?.answers_json === "string"
      ? JSON.parse(latest.answers_json || "{}")
      : (latest?.answers_json || {});
    if (latestAnswers[key] && String(latestAnswers[key].value || "").trim()) {
      return { ok: true, next: await nextQuestion({ answers_json: latestAnswers }), duplicate: true };
    }
    return { ok: true, next: await nextQuestion({ answers_json: latestAnswers }), stale: true };
  }

  return { ok: true, next };
}

// ==========================================
// 5. خلاصه‌سازی و پردازش گزارش‌ها (Rule-based & AI)
// ==========================================
async function buildSummary(interviewId) {
  const interview = await db.prepare("SELECT * FROM interviews WHERE id = ?").get(interviewId);
  if (!interview) throw new Error("مصاحبه یافت نشد");

  const answers = typeof interview.answers_json === "string" 
    ? JSON.parse(interview.answers_json || "{}") 
    : (interview.answers_json || {});

  let md = `# مستند نیازمندی‌های سامانه\n\n**تاریخ ثبت:** ${new Date().toLocaleDateString("fa-IR")}\n\n`;
  for (const [key, q] of Object.entries(GAPS)) {
    const a = answers[key];
    md += `### ${q}\n`;
    md += a && a.value ? `${a.value}\n\n` : `_پاسخی ثبت نشده است_\n\n`;
  }

  const sumId = newId("sum");
  await db.prepare(`
    INSERT INTO summaries (id, request_id, content_json, version, status, created_at)
    VALUES (?, ?, ?, 1, 'awaiting_approval', datetime('now'))
  `).run(sumId, interview.request_id, JSON.stringify({ answers, summary: md }));

  try {
    await db.prepare(`
      INSERT INTO summary_versions (id, summary_id, version, content_json, change_type, created_at)
      VALUES (?, ?, 1, ?, 'created', datetime('now'))
    `).run(newId("sv"), sumId, JSON.stringify({ answers, summary: md }));
  } catch (e) {}

  await db.prepare("UPDATE interviews SET status = 'completed' WHERE id = ?").run(interviewId);
  await db.prepare("UPDATE requests SET status = 'awaiting_summary_approval' WHERE id = ?").run(interview.request_id);

  return { ok: true, summary_id: sumId, version: 1, content: md };
}

async function smartSummary(answers) {
  const source = typeof answers === "string" ? JSON.parse(answers || "{}") : (answers || {});
  const entries = Object.entries(source)
    .filter(([key, item]) => GAPS[key] && item !== null && item !== undefined)
    .map(([key, item]) => {
      const raw = typeof item === "object" && Object.prototype.hasOwnProperty.call(item, "value")
        ? item.value : item;
      const value = String(raw == null ? "" : raw).trim().slice(0, 5000);
      return { key, question: GAPS[key], value };
    })
    .filter(item => item.value.length > 0);

  if (!entries.length) throw new Error("هیچ پاسخ ثبت‌شده‌ای برای خلاصه‌سازی وجود ندارد.");

  const answersText = entries
    .map((item, index) => `${index + 1}. پرسش: ${item.question}\nپاسخ ثبت‌شده: ${item.value}`)
    .join("\n\n");

  const systemPrompt = [
    "شما تحلیلگر ارشد نیازمندی‌های نرم‌افزار و دستیار فارسی‌زبان هستید.",
    "فقط بر اساس پاسخ‌های ثبت‌شده، یک خلاصه تحلیلی و منسجم از همین پروژه بنویس.",
    "پاسخ‌ها را واقعاً تحلیل و ترکیب کن؛ پرسش‌ها را پشت سر هم تکرار یا به فهرست سؤال‌وجواب تبدیل نکن.",
    "از عنوان‌های تکراری، مقدمه‌های کلی، عبارت‌های کلیشه‌ای و تکرار یک مطلب در چند بخش خودداری کن.",
    "هیچ قابلیت، فناوری، عدد، زمان‌بندی، کاربر یا تصمیمی را که در پاسخ‌ها نیامده اختراع نکن.",
    "اگر اطلاعاتی مشخص نشده، فقط در بخش «ابهام‌ها و اطلاعات تکمیلی موردنیاز» به‌اختصار ذکر کن.",
    "خروجی فقط فارسی و با این ساختار باشد: عنوان پروژه (اگر قابل استنباط است)، معرفی و مسئله، اهداف و ارزش مورد انتظار، کاربران و ذی‌نفعان، دامنه و قابلیت‌های کلیدی، وضعیت فعلی و زیرساخت، محدودیت‌ها و امنیت، زمان‌بندی و مسیر توسعه، ابهام‌ها.",
    "هر بخش را فقط در صورت وجود شواهد مرتبط بنویس. بخش‌های بی‌اطلاعات را حذف کن.",
    "متن نهایی دقیق، خوانا، غیرتکراری و متناسب با حجم پاسخ‌ها باشد."
  ].join("\n");

  const prompt = `پاسخ‌های واقعی مصاحبه در ادامه آمده‌اند. آن‌ها را مبنای انحصاری خلاصه قرار بده:\n\n${answersText}`;
  const result = await callLLM(5002, systemPrompt, prompt);
  const summary = String(result || "").trim().replace(/^```(?:markdown)?\s*/i, "").replace(/\s*```$/, "").trim();
  if (summary.length < 120) throw new Error("خروجی ابن‌سینا برای تشکیل خلاصه کافی نیست.");

  const paragraphs = summary.split(/\n\s*\n/).map(x => x.trim()).filter(Boolean);
  const normalized = paragraphs.map(x => x.replace(/[\s،؛:：.!؟?]+/g, "").toLowerCase());
  if (new Set(normalized).size !== normalized.length) {
    throw new Error("خروجی ابن‌سینا دارای بخش‌های تکراری است.");
  }
  return summary;
}


function readSummaryText(sum) {
  if (!sum || !sum.content_json) return "";
  try {
    const parsed = JSON.parse(sum.content_json);
    return typeof parsed === "string" ? parsed : (parsed.summary || "");
  } catch (e) { return String(sum.content_json); }
}

async function approveSummary(summaryId) {
  const sum = await db.prepare("SELECT * FROM summaries WHERE id = ?").get(summaryId);
  if (!sum) throw new Error("خلاصه مورد نظر یافت نشد.");
  if (sum.status === "approved") throw new Error("این خلاصه قبلاً تأیید شده است.");

  await db.prepare("UPDATE summaries SET status = 'approved', approved_at = datetime('now') WHERE id = ?").run(summaryId);
  await db.prepare("UPDATE requests SET status = 'summary_approved' WHERE id = ?").run(sum.request_id);

  try {
    await db.prepare(`
      INSERT INTO summary_versions (id, summary_id, version, content_json, change_type, created_at)
      VALUES (?, ?, ?, ?, 'approved', datetime('now'))
    `).run(newId("sv"), sum.id, sum.version, sum.content_json);

    await db.prepare(`
      INSERT INTO audit_log (actor_type, action, target_type, target_id, details)
      VALUES ('requester', 'summary_approved', 'request', ?, ?)
    `).run(sum.request_id, 'خلاصه طرح تأیید شد.');
  } catch (e) {}

  return { ok: true };
}

async function requestRevision(summaryId, note) {
  const sum = await db.prepare("SELECT * FROM summaries WHERE id = ?").get(summaryId);
  if (!sum) throw new Error("خلاصه مورد نظر یافت نشد.");
  const revisedText = String(note || "").trim().slice(0, 30000);
  if (revisedText.length < 30) throw new Error("متن اصلاح‌شده بیش از حد کوتاه است.");
  let content = {};
  try { content = JSON.parse(sum.content_json || "{}"); } catch {}
  const revised = JSON.stringify({ ...content, summary: revisedText });
  await db.prepare("UPDATE summaries SET status='awaiting_approval', content_json=?, revision_note=NULL WHERE id=?").run(revised, summaryId);
  await db.prepare("UPDATE requests SET status='awaiting_summary_approval', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(sum.request_id);
  await db.prepare("INSERT INTO summary_versions (id, summary_id, version, content_json, change_type) VALUES (?, ?, ?, ?, 'requester_edited')").run(newId("sv"), sum.id, sum.version, revised);
  return { ok: true };
}

// ==========================================
// 6. توابع تخصصی مورد نیاز سرور و آزمایشگاه
// ==========================================
async function generateLabReport(requestId) {
  const interview = await db.prepare("SELECT * FROM interviews WHERE request_id = ?").get(requestId);
  if (!interview) throw new Error("مصاحبه متناظر با این درخواست یافت نشد.");

  const summary = await db.prepare("SELECT * FROM summaries WHERE request_id = ? ORDER BY version DESC").get(requestId);
  const context = {
    requestId,
    answers: typeof interview.answers_json === "string" ? JSON.parse(interview.answers_json || "{}") : interview.answers_json,
    summaryContent: summary ? readSummaryText(summary) : "بدون خلاصه اولیه"
  };

  const aiAnalysis = await callLLM(
    5001,
    "شما ارزیاب فنی آزمایشگاه ابزارهای هوشمند هستید. خروجی باید تحلیلی جامع، دقیق و فنی شامل ارزیابی ریسک، نیازمندی‌های سخت‌افزاری/نرم‌افزاری و پیشنهاد متدولوژی باشد.",
    JSON.stringify(context)
  );

  return {
    ok: true,
    requestId,
    generatedAt: new Date().toISOString(),
    report: aiAnalysis
  };
}

async function deliverFinalFile(requestId) {
  const req = await db.prepare("SELECT * FROM requests WHERE id = ?").get(requestId);
  if (!req) throw new Error("درخواست معتبر نیست.");
  const summary = await db.prepare("SELECT * FROM summaries WHERE request_id = ? AND status='approved' ORDER BY version DESC").get(requestId);
  if (!summary) throw new Error("خلاصه تأییدشده‌ای برای تحویل وجود ندارد.");
  const permission = await db.prepare("SELECT id FROM research_permissions WHERE request_id=? AND owner_decision='granted' ORDER BY created_at DESC LIMIT 1").get(requestId);
  const research = permission ? await db.prepare("SELECT content_json FROM research_reports WHERE request_id=? AND permission_id=?").get(requestId, permission.id) : null;
  const attachments = await db.prepare("SELECT original_name, size_bytes, sha256 FROM uploaded_files WHERE request_id=? AND status='quarantined' ORDER BY created_at").all(requestId);
  let researchContent = "پژوهش مستقلی ثبت نشده است.";
  if (research && research.content_json) {
    try {
      const report = JSON.parse(research.content_json);
      researchContent = report.analysis || report.executive_summary || "بسته پژوهشی اولیه آماده شده است.";
      if (report.reviewer_findings) researchContent += "\n\n### بازبینی مستقل\n" + report.reviewer_findings;
      if (report.sources && report.sources.length) researchContent += "\n\n### منابع\n" + report.sources.map(x => "- [" + x.title + "](" + x.url + ")\n  " + x.snippet).join("\n");
      if (report.limitations && report.limitations.length) researchContent += "\n\n### محدودیت‌ها\n" + report.limitations.map(x => "- " + x).join("\n");
    } catch {
      researchContent = "محتوای گزارش پژوهشی قابل خواندن نیست.";
    }
  }
  const safeTitle = sanitizeFilename(req.id);
  const filename = `deliverable_${safeTitle}.md`;
  const outDir = path.join(process.env.DATA_DIR || path.join(__dirname, "..", "data"), "deliveries");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  const outFilePath = path.join(outDir, filename);
  const finalContent = `# بسته تحویل نهایی آزمایشگاه ابزارهای هوشمند\n` +
    `شناسه درخواست: ${req.id}\n` +
    `تاریخ تحویل: ${new Date().toISOString()}\n\n` +
    `## خلاصه مصوب و مشخصات طرح\n${readSummaryText(summary)}\n\n` +
    `## گزارش پژوهشی\n${researchContent}\n\n` +
    `## مدارک دریافت‌شده\n${attachments.length ? attachments.map(x => "- " + x.original_name + " (" + x.size_bytes + " bytes; SHA-256: " + x.sha256 + ")").join("\n") : "مدرکی پیوست نشده است."}\n`;
  fs.writeFileSync(outFilePath, finalContent, "utf8");
  return { ok: true, filePath: outFilePath, filename, content: finalContent };
}

// ==========================================
// 7. صادرات ماژول (Exports)
// ==========================================
module.exports = {
  GAPS,
  EXT_TO_TYPE,
  newId,
  sanitizeFilename,
  detectFileType,
  checkKeywords,
  createRequest,
  getRequestByToken,
  getInterviewByToken,
  nextQuestion,
  submitAnswer,
  buildSummary,
  smartSummary,
  approveSummary,
  requestRevision,
  generateLabReport,
  deliverFinalFile
};
