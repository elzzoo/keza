import { spawnSync } from "node:child_process";

function check(url: string, fixAvailable: boolean) {
  return spawnSync(process.execPath, ["scripts/check-dependency-audit.mjs"], {
    input: JSON.stringify({
      auditReportVersion: 2,
      vulnerabilities: {
        "next-auth": { severity: "high", fixAvailable, via: [{ url, severity: "high" }] },
      },
    }),
    encoding: "utf8",
  });
}

const known = "https://github.com/advisories/GHSA-6pw8-chrv-7mqx";

it("reports the known NextAuth advisory without failing while no fix is available", () => {
  const result = check(known, false);
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(known);
});

it("blocks a fixable known advisory and a new high-severity advisory", () => {
  expect(check(known, true).status).toBe(1);
  const result = check("https://github.com/advisories/GHSA-new", false);
  expect(result.status).toBe(1);
  expect(result.stdout).toContain("GHSA-new");
});
