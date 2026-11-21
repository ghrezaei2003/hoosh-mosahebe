process.env.DATABASE_URL ||= "postgres://test:test@127.0.0.1:5432/test";
const test = require("node:test");
const assert = require("node:assert/strict");
const { extractVectors, buildFocusedSearchQueries, isSafeEvidenceUrl, isIndependentEvidenceDomain, isAttachmentEligibleForExtraction } = require("./researcher");

test("reported interview answers are not mislabeled as hypotheses or verified facts", () => {
  const vectors = extractVectors("", {
    subject: { value: "سامانه سازمانی", certainty: "reported" },
    infra: { value: "شبکه داخلی", certainty: "reported" },
    security: { value: "کنترل دسترسی", certainty: "verified" },
    future_needs: { value: "استفاده از هوش مصنوعی", certainty: "hypothesis" },
    timeline: { value: "نامشخص", certainty: "unknown" }
  });
  assert.equal(vectors.requester_reports.length, 2);
  assert.equal(vectors.verified_facts.length, 1);
  assert.equal(vectors.hypotheses.length, 1);
  assert.equal(vectors.ambiguities.length, 1);
  assert.equal(vectors.hypotheses[0].gap, "future_needs");
});

test("focused web queries stay concise and avoid sending the full interview", () => {
  const queries = buildFocusedSearchQueries({
    subject: { value: "سامانه هوشمندسازی سازمانی", certainty: "reported" },
    security: { value: "محرمانگی اطلاعات و دسترسی مدیر فناوری اطلاعات", certainty: "reported" },
    infra: { value: "سرور سازمانی و شبکه داخلی", certainty: "reported" },
    constraints: { value: "هزینه و آموزش کارکنان", certainty: "reported" }
  });
  assert.equal(queries.length, 8);
  assert.ok(queries.every(query => !query.includes("محرمانگی") && !query.includes("هزینه")));
  assert.ok(queries.every(query => query.length > 0 && query.length <= 420));
  assert.ok(queries.every(query => query.length < 1500));
});

test("external evidence URLs reject unsafe schemes, credentials, local hosts and IP literals", () => {
  assert.equal(isSafeEvidenceUrl("https://example.com/case-study"), true);
  assert.equal(isSafeEvidenceUrl("http://example.com/case-study"), false);
  assert.equal(isSafeEvidenceUrl("file:///etc/passwd"), false);
  assert.equal(isSafeEvidenceUrl("https://user:pass@example.com/"), false);
  assert.equal(isSafeEvidenceUrl("https://localhost/private"), false);
  assert.equal(isSafeEvidenceUrl("https://127.0.0.1/private"), false);
  assert.equal(isSafeEvidenceUrl("https://[::1]/private"), false);
});


test("independent evidence domains are classified without escaped-regex false positives", () => {
  assert.equal(isIndependentEvidenceDomain("nist.gov"), true);
  assert.equal(isIndependentEvidenceDomain("www.ieee.org"), true);
  assert.equal(isIndependentEvidenceDomain("acm.org"), true);
  assert.equal(isIndependentEvidenceDomain("vendor-example.com"), false);
  assert.equal(isIndependentEvidenceDomain("notieee.example.com"), false);
});

test("only explicitly malware-cleared attachments can enter text extraction", () => {
  assert.equal(isAttachmentEligibleForExtraction("clean"), true);
  assert.equal(isAttachmentEligibleForExtraction("quarantined"), false);
  assert.equal(isAttachmentEligibleForExtraction("uploaded"), false);
  assert.equal(isAttachmentEligibleForExtraction("blocked"), false);
});
