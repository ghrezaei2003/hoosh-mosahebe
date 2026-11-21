process.env.DATABASE_URL ||= "postgres://test:test@127.0.0.1:5432/test";
const test = require("node:test");
const assert = require("node:assert/strict");
const { assessEvidence, validateEngineeringBrief, determineReadiness } = require("./research-quality");

test("evidence gate rejects generic vendor lists without implementation evidence", () => {
  const result = assessEvidence([
    { title: "ERP platform", url: "https://example.com/erp", snippet: "Product features", evidence_grade: "weak_snippet" },
    { title: "Automation", url: "https://example.org/automation", snippet: "Overview", evidence_grade: "weak_snippet" },
    { title: "AI", url: "https://example.net/ai", snippet: "Capabilities", evidence_grade: "weak_snippet" }
  ], "فهرست ابزارها و فناوری‌ها");
  assert.equal(result.status, "needs_attention");
  assert.ok(result.issues.includes("fewer_than_2_implementation_cases"));
  assert.ok(result.issues.includes("no_independent_evidence"));
});

test("engineering gate requires operational design, not generic section headings", () => {
  const result = validateEngineeringBrief("## معماری\n## امنیت\n## فازها");
  assert.equal(result.status, "needs_attention");
  assert.ok(result.failed_checks.includes("workflows"));
  assert.ok(result.failed_checks.includes("measurable_acceptance"));
  assert.ok(result.failed_checks.includes("data_design"));
});

test("a build cannot pass without an independent review", () => {
  const result = determineReadiness({
    brief: "## گردش‌کار workflow\nFR-1 نیازمندی عملکردی؛ معیار پذیرش قابل آزمون\nمعماری API و اتصال سرویس\nمدل داده و موجودیت\nامنیت و کنترل دسترسی\nاستقرار شبکه داخلی آفلاین\nنقشه ساخت فاز اول؛ نخستین گام اجرایی\nفرض مهندسی با سطح اطمینان و آزمون کشف\nتصمیم مالک",
    evidence: { status: "passed", issues: [] },
    reviewerStatus: "not_configured"
  });
  assert.equal(result.readiness, "not_ready_for_build");
  assert.ok(result.blockers.includes("independent_review_not_passed"));
});
