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
  project_type: "ایده شما چه نوع پروهای است: فروشی مشارکتی یا عامالمنفعه"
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
  if (!type) {
    return { type: "unknown", valid: false, reason: "extension not recognized: " + (ext || "(none)") };
  }
  return { type: type, valid: true };
}

function checkKeywords(text) {
  if (!text) return { allowed: true };
  try {
    const blocks = db.prepare("SELECT keyword, action FROM keyword_blocks").all();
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
function callLLM(port, systemPrompt, userPrompt) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      model: "local-model",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.3
    });

    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: port,
        path: "/v1/chat/completions",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(postData)
        },
        timeout: 600000
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(body);
            if (parsed.choices && parsed.choices.length > 0) {
              resolve(parsed.choices[0].message.content);
            } else {
              reject(new Error("پاسخ مدل هوش مصنوعی خالی است"));
            }
          } catch (e) {
            reject(new Error("خطا در پردازش پاسخ JSON مدل: " + e.message));
          }
        });
      }
    );

    req.on("timeout", () => {
      req.destroy();
      reject(new Error("مهلت ارتباط با مدل هوش مصنوعی به پایان رسید (Timeout)"));
    });

    req.on("error", (err) => reject(err));
    req.write(postData);
    req.end();
  });
}

// ==========================================
// 4. مدیریت درخواست‌ها و مصاحبه‌ها (Database & Logic)
// ==========================================
function createRequest() {
  const reqId = newId("req");
  const itvId = newId("itv");
  const publicToken = crypto.randomBytes(16).toString("hex");

  db.prepare(`
    INSERT INTO requests (id, public_token, status, created_at)
    VALUES (?, ?, 'in_progress', datetime('now'))
  `).run(reqId, publicToken);

  db.prepare(`
    INSERT INTO interviews (id, request_id, status, answers_json, max_questions, created_at)
    VALUES (?, ?, 'in_progress', '{}', 14, datetime('now'))
  `).run(itvId, reqId);

  try {
    db.prepare(`
      INSERT INTO audit_log (actor_type, action, target_type, target_id, details)
      VALUES ('requester', 'request_created', 'request', ?, ?)
    `).run(reqId, 'درخواست و جلسه مصاحبه جدید با موفقیت ایجاد شد.');
  } catch (e) {}

  return { id: reqId, interview_id: itvId, public_token: publicToken };
}

function getRequestByToken(token) {
  return db.prepare("SELECT * FROM requests WHERE public_token = ?").get(token);
}

function getInterviewByToken(token) {
  return db.prepare(`
    SELECT i.* 
    FROM interviews i
    JOIN requests r ON i.request_id = r.id
    WHERE r.public_token = ?
  `).get(token);
}

function nextQuestion(interview) {
  if (!interview) return null;
  const answers = typeof interview.answers_json === "string" 
    ? JSON.parse(interview.answers_json || "{}") 
    : (interview.answers_json || {});

  for (const key of Object.keys(GAPS)) {
    if (!answers[key] || !answers[key].value) {
      return { key, question: GAPS[key] };
    }
  }
  return null;
}

function submitAnswer(interviewId, key, value, certainty) {
  const interview = db.prepare("SELECT * FROM interviews WHERE id = ?").get(interviewId);
  if (!interview) throw new Error("جلسه مصاحبه پیدا نشد.");
  if (interview.status !== "in_progress") throw new Error("این جلسه مصاحبه دیگر فعال نیست.");
  if (!GAPS[key]) throw new Error("کلید ورودی ارسالی معتبر نیست.");

  const check = checkKeywords(value);
  if (!check.allowed && check.action === "reject") {
    db.prepare("UPDATE requests SET status = 'blocked' WHERE id = ?").run(interview.request_id);
    db.prepare("UPDATE interviews SET status = 'abandoned' WHERE id = ?").run(interviewId);
    try {
      db.prepare(`
        INSERT INTO audit_log (actor_type, action, target_type, target_id, details)
        VALUES ('requester', 'request_blocked', 'request', ?, ?)
      `).run(interview.request_id, `محتوای نامعتبر: ${check.matched}`);
    } catch (e) {}
    throw new Error("درخواست به دلیل نقض قواعد اخلاقی مسدود شد و برای بررسی مالک علامت‌گذاری شد.");
  }

  const answers = typeof interview.answers_json === "string" 
    ? JSON.parse(interview.answers_json || "{}") 
    : (interview.answers_json || {});

  const expected = nextQuestion({ answers_json: answers });
  if (!expected || expected.key !== key) throw new Error("پاسخ خارج از ترتیب سؤالها است.");
  answers[key] = {
    value: String(value).slice(0, 5000),
    certainty: certainty || "reported",
    flagged: !check.allowed,
    at: new Date().toISOString()
  };

    const next = nextQuestion({ answers_json: answers });
  const count = Object.keys(answers).filter(k => GAPS[k] && answers[k] && answers[k].value).length;
  db.prepare("UPDATE interviews SET answers_json = ?, question_count = ?, current_gap = ? WHERE id = ?").run(JSON.stringify(answers), count, next ? next.key : null, interviewId);

  return { ok: true, next };
}

// ==========================================
// 5. خلاصه‌سازی و پردازش گزارش‌ها (Rule-based & AI)
// ==========================================
function buildSummary(interviewId) {
  const interview = db.prepare("SELECT * FROM interviews WHERE id = ?").get(interviewId);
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
  db.prepare(`
    INSERT INTO summaries (id, request_id, content_json, version, status, created_at)
    VALUES (?, ?, ?, 1, 'awaiting_approval', datetime('now'))
  `).run(sumId, interview.request_id, JSON.stringify({ answers, summary: md }));

  try {
    db.prepare(`
      INSERT INTO summary_versions (id, summary_id, version, content_json, change_type, created_at)
      VALUES (?, ?, 1, ?, 'created', datetime('now'))
    `).run(newId("sv"), sumId, JSON.stringify({ answers, summary: md }));
  } catch (e) {}

  db.prepare("UPDATE interviews SET status = 'completed' WHERE id = ?").run(interviewId);
  db.prepare("UPDATE requests SET status = 'awaiting_summary_approval' WHERE id = ?").run(interview.request_id);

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

function approveSummary(summaryId) {
  const sum = db.prepare("SELECT * FROM summaries WHERE id = ?").get(summaryId);
  if (!sum) throw new Error("خلاصه مورد نظر یافت نشد.");
  if (sum.status === "approved") throw new Error("این خلاصه قبلاً تأیید شده است.");

  db.prepare("UPDATE summaries SET status = 'approved', approved_at = datetime('now') WHERE id = ?").run(summaryId);
  db.prepare("UPDATE requests SET status = 'summary_approved' WHERE id = ?").run(sum.request_id);

  try {
    db.prepare(`
      INSERT INTO summary_versions (id, summary_id, version, content_json, change_type, created_at)
      VALUES (?, ?, ?, ?, 'approved', datetime('now'))
    `).run(newId("sv"), sum.id, sum.version, sum.content_json);

    db.prepare(`
      INSERT INTO audit_log (actor_type, action, target_type, target_id, details)
      VALUES ('requester', 'summary_approved', 'request', ?, ?)
    `).run(sum.request_id, 'خلاصه طرح تأیید شد.');
  } catch (e) {}

  return { ok: true };
}

function requestRevision(summaryId, note) {
  const sum = db.prepare("SELECT * FROM summaries WHERE id = ?").get(summaryId);
  if (!sum) throw new Error("خلاصه مورد نظر یافت نشد.");

  db.prepare("UPDATE summaries SET status = 'needs_revision', revision_note = ? WHERE id = ?").run(note, summaryId);
  db.prepare("UPDATE requests SET status = 'in_progress' WHERE id = ?").run(sum.request_id);

  try {
    db.prepare(`
      INSERT INTO summary_versions (id, summary_id, version, content_json, change_type, created_at)
      VALUES (?, ?, ?, ?, 'revision_requested', datetime('now'))
    `).run(newId("sv"), sum.id, sum.version, sum.content_json);
  } catch (e) {}

  return { ok: true };
}

// ==========================================
// 6. توابع تخصصی مورد نیاز سرور و آزمایشگاه
// ==========================================
async function generateLabReport(requestId) {
  const interview = db.prepare("SELECT * FROM interviews WHERE request_id = ?").get(requestId);
  if (!interview) throw new Error("مصاحبه متناظر با این درخواست یافت نشد.");

  const summary = db.prepare("SELECT * FROM summaries WHERE request_id = ? ORDER BY version DESC").get(requestId);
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
  const req = db.prepare("SELECT * FROM requests WHERE id = ?").get(requestId);
  if (!req) throw new Error("درخواست معتبر نیست.");

  const summary = db.prepare("SELECT * FROM summaries WHERE request_id = ? ORDER BY version DESC").get(requestId);
  const safeTitle = sanitizeFilename(req.id);
  const outDir = path.join(__dirname, "..", "data", "deliveries");
  
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const outFilePath = path.join(outDir, `deliverable_${safeTitle}.md`);
  const finalContent = `# بسته تحویل نهایی آزمایشگاه ابزارهای هوشمند\n` +
    `شناسه درخواست: ${req.id}\n` +
    `تاریخ تحویل: ${new Date().toISOString()}\n\n` +
    `## خلاصه مصوب و مشخصات طرح\n` +
    `${summary ? readSummaryText(summary) : "مستنداتی ثبت نشده است."}\n`;

  fs.writeFileSync(outFilePath, finalContent, "utf8");
  return { ok: true, filePath: outFilePath };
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
