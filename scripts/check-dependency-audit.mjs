import { readFileSync } from "node:fs";

// NextAuth's withAuth middleware is affected. KEZA uses its own middleware.
// Revisit the exception once npm reports an available fix.
const knownUnfixable = {
  "next-auth": new Set(["https://github.com/advisories/GHSA-6pw8-chrv-7mqx"]),
};

try {
  const report = JSON.parse(readFileSync(0, "utf8"));
  if (report.error || report.auditReportVersion !== 2 || !report.vulnerabilities) {
    throw new Error(report.error?.summary ?? "npm audit did not return a vulnerability report");
  }

  function actionable(name, visited = new Set()) {
    if (visited.has(name)) return false;
    const vulnerability = report.vulnerabilities[name];
    if (!vulnerability?.via?.length) return true;
    const next = new Set([...visited, name]);
    return vulnerability.via.some((cause) =>
      typeof cause === "string"
        ? actionable(cause, next)
        : ["high", "critical"].includes(cause.severity) &&
          (vulnerability.fixAvailable !== false || !knownUnfixable[name]?.has(cause.url))
    );
  }

  for (const [name, vulnerability] of Object.entries(report.vulnerabilities)) {
    const blocking = ["high", "critical"].includes(vulnerability.severity) && actionable(name);
    const details = vulnerability.via.map((cause) => typeof cause === "string" ? cause : cause.url).join(", ");
    console.log(`${blocking ? "::error::" : "::warning::"}${name} (${vulnerability.severity}) — ${details}`);
    if (blocking) process.exitCode = 1;
  }
} catch (error) {
  console.error(`Dependency audit failed: ${error.message}`);
  process.exitCode = 1;
}
