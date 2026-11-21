const assert = require("node:assert/strict");
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://ci:ci@127.0.0.1:5432/ci";
const { sanitizePII, extractVectors, inferProjectProfile, buildFocusedSearchQueries } = require("../server/researcher");
const source = "تماس 09121234567، ایمیل test.person@example.com، کد 1234567890 و password: secret123";
const clean = sanitizePII(source);
assert(!clean.includes("09121234567"));
assert(!clean.includes("test.person@example.com"));
assert(!clean.includes("1234567890"));
assert(!clean.includes("secret123"));
assert(clean.includes("[PHONE_MASKED]"));
assert(clean.includes("[EMAIL_MASKED]"));
assert(clean.includes("[NATIONAL_ID_MASKED]"));
assert(clean.includes("[CREDENTIAL_REDACTED]"));
const vectors = extractVectors("", {
  verified: { value: "واقعیت تأییدشده", certainty: "verified" },
  reported: { value: "گزارش کاربر", certainty: "reported" },
  hypothesis: { value: "فرضیه", certainty: "hypothesis" },
  unknown: { value: "ابهام", certainty: "unknown" }
});
assert.equal(vectors.verified_facts.length, 1);
assert.equal(vectors.requester_reports.length, 1);
assert.equal(vectors.hypotheses.length, 1);
assert.equal(vectors.ambiguities.length, 1);

const dairy = inferProjectProfile({ subject: { value: "هوشمندسازی شرکت تولید و پخش محصولات لبنی" } });
assert.equal(dairy.category, "multi_unit_organization");
const bicycle = inferProjectProfile({ subject: { value: "فروشگاه کوچک فروش دوچرخه" } });
assert.equal(bicycle.category, "small_business");
const maritime = inferProjectProfile({ subject: { value: "شرکت خدمات دریایی بین المللی" } });
assert.equal(maritime.category, "specialized_service");
const queries = buildFocusedSearchQueries({ subject: { value: "شرکت تولید و پخش لبنیات" } }, dairy);
assert(queries.length >= 5);
assert(queries.every(q => q.length <= 360));
console.log("Research privacy, evidence, project classification and search-query tests passed.");

