"use strict";

const CASE_STUDY_GRADES = new Set([
  "case_study_primary",
  "vendor_case_study",
  "independent_report"
]);

function hasAny(text, patterns) {
  return patterns.some(pattern => pattern.test(text));
}

function assessEvidence(sources = [], dossier = "") {
  const usable = (Array.isArray(sources) ? sources : []).filter(source =>
    source && typeof source.url === "string" &&
    /^https?:\/\//i.test(source.url) &&
    typeof source.title === "string" && source.title.trim() &&
    typeof source.snippet === "string" && source.snippet.trim()
  );
  const grades = usable.map(source => {
    const label = String(source.evidence_grade || source.grade || "").toLowerCase();
    return { source, grade: CASE_STUDY_GRADES.has(label) ? label : "unverified" };
  });
  const cases = grades.filter(item => item.grade === "case_study_primary" || item.grade === "vendor_case_study");
  const independent = grades.filter(item => item.grade === "independent_report");
  const urls = new Set(usable.map(item => item.url));
  const hasCaseNarrative = /(?:نمونه|مطالعه موردی|case study|پیاده.?سازی|مستقرشده)/i.test(dossier);
  const issues = [];
  if (usable.length < 3) issues.push("fewer_than_3_usable_sources");
  if (cases.length < 2) issues.push("fewer_than_2_implementation_cases");
  if (!independent.length) issues.push("no_independent_evidence");
  if (!hasCaseNarrative) issues.push("no_case_study_synthesis");
  return {
    status: issues.length ? "needs_attention" : "passed",
    usable_source_count: urls.size,
    implementation_case_count: cases.length,
    independent_source_count: independent.length,
    issues
  };
}

function validateEngineeringBrief(analysis = "") {
  const text = String(analysis || "");
  const checks = {
    workflows: hasAny(text, [/گردش.?کار|جریان کار|workflow/i]),
    functional_requirements: hasAny(text, [/\bFR[- ]?\d+/i, /نیازمندی عملکردی/i]),
    measurable_acceptance: hasAny(text, [/معیار پذیرش|آزمون پذیرش|قابل آزمون/i]),
    architecture: hasAny(text, [/معماری/i]) && hasAny(text, [/API|اتصال|سرویس/i]),
    data_design: hasAny(text, [/مدل داده|موجودیت|طرح داده|schema/i]),
    security: hasAny(text, [/امنیت|مجوزدهی|کنترل دسترسی/i]),
    deployment: hasAny(text, [/استقرار|شبکه داخلی|آفلاین|on.?prem/i]),
    delivery_plan: hasAny(text, [/نقشه ساخت|برنامه ساخت|فاز|مرحله اجرایی/i]),
    actionable_first_step: hasAny(text, [/نخستین گام|اولین گام|شروع اجرایی|اولین خروجی/i]),
    assumptions_and_validation: hasAny(text, [/فرضیه|فرض مهندسی|سطح اطمینان/i]) &&
      hasAny(text, [/آزمون کشف|روش کشف|اعتبارسنجی/i]),
    owner_blockers: hasAny(text, [/تصمیم.?های لازم|تصمیم مالک|موارد نیازمند تأیید/i])
  };
  const failed = Object.entries(checks).filter(([, value]) => !value).map(([key]) => key);
  return { status: failed.length ? "needs_attention" : "passed", checks, failed_checks: failed };
}

function determineReadiness({ brief, evidence, reviewerStatus = "not_configured", reviewerFindings = "" }) {
  const briefResult = validateEngineeringBrief(brief);
  const evidenceResult = evidence && evidence.status ? evidence : assessEvidence(evidence?.sources, evidence?.dossier);
  const reviewerPassed = reviewerStatus === "passed" &&
    (!String(reviewerFindings || "").trim() || /بدون ایراد|no blocking issues|passed/i.test(String(reviewerFindings)));
  const blockers = [];
  if (briefResult.status !== "passed") blockers.push("engineering_brief_incomplete");
  if (evidenceResult.status !== "passed") blockers.push("evidence_insufficient");
  if (reviewerStatus !== "passed") blockers.push("independent_review_not_passed");
  if (reviewerStatus === "passed" && !reviewerPassed) blockers.push("reviewer_findings_unresolved");
  return {
    status: blockers.length ? "needs_attention" : "passed",
    readiness: blockers.length ? "not_ready_for_build" : "ready_for_build",
    blockers,
    brief: briefResult,
    evidence: evidenceResult,
    reviewer_status: reviewerStatus
  };
}

module.exports = { assessEvidence, validateEngineeringBrief, determineReadiness };
