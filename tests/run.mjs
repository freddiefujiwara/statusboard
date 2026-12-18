// Test runner wrapper: runs the Node test suite with coverage,
// prints the full output, and surfaces the coverage table as a
// GitHub Actions annotation + job summary so the measured numbers
// are visible on the run page (the raw log is not always handy).
// Exits with the test run's exit code.

import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const result = spawnSync(
  process.execPath,
  ["--experimental-test-coverage", "--test", "tests/statusboard.test.mjs"],
  { encoding: "utf8" }
);

const output = `${result.stdout || ""}${result.stderr || ""}`;
process.stdout.write(output);

// The coverage table rows look like:
//   StatusBoard.js | 100.00 | 95.00 | 100.00 |
const rows = output
  .split("\n")
  .filter((line) => line.includes("|") && /%|\d+\.\d+/.test(line))
  .map((line) => line.replace(/^[^A-Za-z]*/, "").trim())
  .filter((line) => line.includes(".js"));

if (rows.length > 0) {
  const table = rows.join("\n");
  const escaped = table
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A");
  console.log(`::notice title=Coverage (file | line % | branch % | funcs % | uncovered)::${escaped}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Coverage\n\n\`\`\`\nfile | line % | branch % | funcs % | uncovered lines\n${table}\n\`\`\`\n`
    );
  }
}

process.exit(result.status === null ? 1 : result.status);
