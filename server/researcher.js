// server/researcher.js — ماول پوهشگر تطبیقی و مستقل
const db = require("./db");
const crypto = require("crypto");

function newId(prefix) {
  return prefix + "_" + Date.now() + "_" + crypto.randomBytes(3).toString("hex");
}

// الگوهای تشخیص دادههای هویتی و حساس (PII Masking)
const PII_PATTERNS = [
  { re: /09\d{9}/g, mask: "[PHONE_MASKED]" },
  { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, mask: "[EMAIL_MASKED]" },
  { re: /\b\d{10}\b/g, mask: "[NATIONAL_ID_MASKED]" },
  { re: /(?:رمز|پسورد|password)\s*[:=]\s*\S+/gi, mask: "[CREDENTIAL_REDACTED]" }
];

function sanitizePII(text) {
  if (!text) return "";
  let clean = String(text);
  for (const p of PII_PATTERNS) {
    clean = clean.replace(p.re, p.mask);
  }
  return clean;
}

// تفکیک ۴ بردار اصلی طبق سند ۲ معماری
function extractVectors(summaryContent, answers) {
  const facts = [];
  const hypotheses = [];
  const ambiguities = [];

  for (const [key, item] of Object.entries(answers || {})) {
    const val = sanitizePII(item.value || "");
    if (!val) continue;

    if (item.certainty === "unknown") {
      ambiguities.push({ gap: key, description: val });
    } else if (item.certainty === "hypothesis" || item.certainty === "reported") {
      hypotheses.push({ gap: key, statement: val, source: "requester_report" });
    } else {
      facts.push({ gap: key, fact: val, verified: true });
    }
  }

  return { facts, hypotheses, ambiguities };
}

// تولید بسته پوهشی ایزوله و ذخیره گزارش
function processResearch(requestId, permissionId) {
  const perm = db.prepare("SELECT * FROM research_permissions WHERE id=?").get(permissionId);
  if (!perm || perm.owner_decision !== "granted") {
    return { ok: false, error: "invalid_or_rejected_permission" };
  }

  const summary = db.prepare("SELECT * FROM summaries WHERE id=?").get(perm.summary_id);
  if (!summary) return { ok: false, error: "summary_not_found" };

  const parsedJson = JSON.parse(summary.content_json || "{}");
  const answers = parsedJson.answers || {};
  const vectors = extractVectors(parsedJson.summary || "", answers);

  const researchPacket = {
    meta: {
      request_id: requestId,
      permission_id: permissionId,
      created_at: new Date().toISOString(),
      pii_sanitized: true,
      security_isolation: "local_isolated_box"
    },
    vectors: {
      facts: vectors.facts,
      hypotheses: vectors.hypotheses,
      ambiguities: vectors.ambiguities,
      owner_decisions: [{ note: sanitizePII(perm.decision_note || "مجوز صادر شده توسط مالک") }]
    },
    research_topics: Object.keys(answers).map(k => ({
      topic: k,
      scope: sanitizePII(answers[k]?.value || "").slice(0, 100)
    }))
  };

  const existingRep = db.prepare("SELECT id FROM research_reports WHERE permission_id=?").get(permissionId);
  let repId = existingRep ? existingRep.id : newId("rep");

  if (existingRep) {
    db.prepare(`
      UPDATE research_reports 
      SET status='completed', content_json=?, completed_at=CURRENT_TIMESTAMP 
      WHERE id=?
    `).run(JSON.stringify(researchPacket), repId);
  } else {
    db.prepare(`
      INSERT INTO research_reports (id, request_id, permission_id, status, content_json)
      VALUES (?, ?, ?, 'completed', ?)
    `).run(repId, requestId, permissionId, JSON.stringify(researchPacket));
  }

  db.prepare("UPDATE requests SET status='research_done', updated_at=CURRENT_TIMESTAMP WHERE id=?").run(requestId);

  db.prepare(`
    INSERT INTO audit_log (actor_type, action, target_type, target_id, details)
    VALUES ('researcher', 'report_generated', 'research_report', ?, ?)
  `).run(repId, JSON.stringify({ facts_count: vectors.facts.length, hypotheses_count: vectors.hypotheses.length }));

  return { ok: true, report_id: repId, packet: researchPacket };
}

module.exports = { sanitizePII, extractVectors, processResearch };

