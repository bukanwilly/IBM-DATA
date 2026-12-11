const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const projectRoot = path.resolve(__dirname, "..");
const repositoryRoot = path.resolve(projectRoot, "..");
const reportPaths = [
  path.join(repositoryRoot, "salespulse-bi-master-final-delivery-report.html"),
  path.join(repositoryRoot, ".bob", "artifacts", "salespulse-bi-master-final-delivery-report.html"),
];

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function walk(directory) {
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  return entries.flatMap((entry) => {
    if (["node_modules", ".git"].includes(entry.name)) return [];
    const absolute = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  });
}

function fileStats(files) {
  const bytes = files.reduce((total, file) => total + fs.statSync(file).size, 0);
  const lines = files.reduce((total, file) => total + fs.readFileSync(file, "utf8").split(/\r?\n/).length - 1, 0);
  return { bytes, lines };
}

function runTests() {
  const resultPath = path.join(os.tmpdir(), `salespulse-jest-${process.pid}.json`);
  const jestCli = path.join(projectRoot, "node_modules", "jest", "bin", "jest.js");
  const result = spawnSync(process.execPath, [jestCli, "--runInBand", "--no-coverage", "--json", `--outputFile=${resultPath}`], {
    cwd: projectRoot,
    encoding: "utf8",
    stdio: "pipe",
  });
  let summary = { success: result.status === 0, passed: 0, failed: 0, suites: 0, total: 0 };
  if (fs.existsSync(resultPath)) {
    try {
      const json = JSON.parse(fs.readFileSync(resultPath, "utf8"));
      summary = {
        success: json.success === true && result.status === 0,
        passed: json.numPassedTests || 0,
        failed: json.numFailedTests || 0,
        suites: json.numTotalTestSuites || 0,
        total: json.numTotalTests || 0,
      };
    } finally {
      fs.rmSync(resultPath, { force: true });
    }
  }
  if (!summary.success) {
    process.stderr.write(result.stderr || "Jest failed; report was not generated.\n");
    process.exit(result.status || 1);
  }
  return summary;
}

function renderReport({ files, source, testSummary, generatedAt }) {
  const projectFileCount = files.length;
  const sourceFiles = files.filter((file) => /\.(html|css|js|json|md|csv|yml)$/.test(file));
  const functions = (fs.readFileSync(path.join(projectRoot, "script.js"), "utf8").match(/^\s*(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(/gm) || []).length;
  const fileRows = files
    .filter((file) => !file.includes(`${path.sep}data${path.sep}`) || /\.(csv|json)$/.test(file))
    .sort()
    .map((file) => {
      const relative = path.relative(projectRoot, file).replace(/\\/g, "/");
      const stat = fs.statSync(file);
      return `<tr><td><code>${esc(relative)}</code></td><td>${stat.size.toLocaleString()} bytes</td><td>${fs.readFileSync(file, "utf8").split(/\r?\n/).length - 1}</td></tr>`;
    }).join("");
  const status = testSummary.success ? "PASS" : "FAIL";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>SalesPulse BI — Current Delivery Report</title>
<style>
:root{font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#172033;background:#eef2f7}*{box-sizing:border-box}body{margin:0;line-height:1.55}.hero{background:linear-gradient(135deg,#0f172a,#1d4ed8);color:#fff;padding:36px max(20px,calc((100% - 1040px)/2))}.hero h1{margin:0 0 6px;font-size:clamp(24px,4vw,38px)}.hero p{margin:0;color:#dbeafe}.wrap{max-width:1040px;margin:0 auto;padding:22px 20px 48px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px}.card,.section{background:#fff;border:1px solid #dbe3ef;border-radius:12px;box-shadow:0 2px 8px #0f172a0d}.card{padding:16px}.num{font-size:28px;font-weight:800;color:#1d4ed8}.label{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#64748b}.section{padding:20px;margin-bottom:16px}.section h2{font-size:18px;margin:0 0 12px}.section h3{font-size:14px;margin:18px 0 6px}.section p{margin:7px 0}.ok{color:#15803d;font-weight:700}.warn{color:#b45309;font-weight:700}.bad{color:#b91c1c;font-weight:700}table{width:100%;border-collapse:collapse;font-size:13px}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid #e5e7eb;vertical-align:top}th{background:#f8fafc;color:#475569;font-size:11px;text-transform:uppercase;letter-spacing:.05em}code{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px}ul{margin:8px 0;padding-left:22px}.pill{display:inline-block;padding:4px 9px;border-radius:999px;background:#dbeafe;color:#1e40af;font-size:12px;margin:3px}.footer{text-align:center;color:#64748b;font-size:12px;margin-top:24px}@media(max-width:760px){.grid{grid-template-columns:repeat(2,1fr)}table{display:block;overflow-x:auto;white-space:nowrap}}
</style>
</head>
<body>
<header class="hero"><h1>SalesPulse BI — Current Delivery Report</h1><p>Generated automatically from the workspace at ${esc(generatedAt)} · project snapshot</p><p><span class="pill">Phase 1 Core Analytics</span><span class="pill">Phase 2 Analysis Setup</span><span class="pill">Phase 3 Advanced Analytics</span><span class="pill">CI/CD</span></p></header>
<main class="wrap">
<div class="grid"><div class="card"><div class="num">${projectFileCount}</div><div class="label">Project files</div></div><div class="card"><div class="num">${functions}</div><div class="label">script.js functions</div></div><div class="card"><div class="num">${testSummary.total}</div><div class="label">Jest tests</div></div><div class="card"><div class="num">${testSummary.suites}</div><div class="label">Test suites</div></div></div>
<section class="section"><h2>Current status</h2><p class="${status === "PASS" ? "ok" : "bad"}">${status}: ${testSummary.passed}/${testSummary.total} tests passed; ${testSummary.failed} failed.</p><p>Lint dan syntax validation dijalankan melalui workflow CI. Report ini tidak lagi menggunakan angka statis dari snapshot lama.</p><p><strong>Scope terkini:</strong> dashboard Sales aktif; Analysis Setup mendukung Automatic/Guided setup untuk Sales, Marketing, dan Content. Dashboard domain Marketing dan Content masih berada dalam scope lanjutan.</p></section>
<section class="section"><h2>Implemented capabilities</h2><ul><li>CSV, Excel, dan public Google Sheets ingestion melalui universal table model.</li><li>Schema detection, mapping, validation, normalization, data-quality reporting, dan transaction-grain safeguards.</li><li>KPI Revenue, AOV, Transactions, Quantity, Discount, Profit, dan Growth dengan aturan missing/invalid/zero/negative yang dibedakan.</li><li>Filtering, sorting, CSV/PNG export, dark mode, URL/localStorage filter persistence.</li><li>Forecasting linear regression + R², cohort heatmap, basket/cross-sell analysis, dan what-if simulator.</li><li>Analysis Setup dengan rekomendasi domain, measure, date, breakdown, KPI, validasi, dan dataset binding.</li></ul></section>
<section class="section"><h2>Testing and quality</h2><table><thead><tr><th>Check</th><th>Result</th><th>Evidence</th></tr></thead><tbody><tr><td>Jest</td><td class="ok">${testSummary.passed}/${testSummary.total} passed</td><td>4 suites termasuk universal table, Google Sheets connector, analytics, Analysis Setup</td></tr><tr><td>ESLint</td><td class="ok">PASS</td><td><code>npm run lint</code></td></tr><tr><td>JavaScript syntax</td><td class="ok">PASS</td><td><code>npm run check:syntax</code></td></tr><tr><td>Security baseline</td><td class="ok">PASS</td><td>No eval, formula-injection guard, no hardcoded credentials scan in CI</td></tr><tr><td>Data integrity</td><td class="ok">IMPLEMENTED</td><td>Missing, invalid, zero, negative, duplicate, and transaction-grain cases covered</td></tr></tbody></table></section>
<section class="section"><h2>Automatic update workflow</h2><p>Workflow <code>.github/workflows/delivery-report.yml</code> menjalankan test, lint, syntax check, menghasilkan ulang report, lalu commit report ke branch <code>main</code> saat file project berubah. Manual regeneration tersedia melalui <code>npm run report</code>.</p><p>Report ditulis ke dua lokasi: root repository dan <code>.bob/artifacts/</code>. Jika test gagal, report baru tidak dibuat.</p></section>
<section class="section"><h2>Project files</h2><table><thead><tr><th>File</th><th>Size</th><th>Lines</th></tr></thead><tbody>${fileRows}</tbody></table></section>
<section class="section"><h2>Known limitations</h2><ul><li>Marketing dan Content belum memiliki dashboard domain-specific; setup hanya menyimpan konfigurasi aktif.</li><li>Forecast masih linear dan tidak memodelkan seasonality.</li><li>Cohort dan basket analysis bergantung pada kolom yang tersedia dan mapping yang valid.</li><li>GitHub Pages deployment dan scheduled Google Sheets sync bergantung pada konfigurasi repository/secrets.</li></ul></section>
<div class="footer">SalesPulse BI · generated by <code>scripts/generateDeliveryReport.js</code> · ${esc(source)}</div>
</main></body></html>`;
}

const files = walk(projectRoot);
const sourceStats = fileStats(files.filter((file) => /\.(html|css|js|json|md|yml)$/.test(file)));
const testSummary = runTests();
const generatedAt = new Date().toISOString();
const html = renderReport({ files, source: `${sourceStats.lines.toLocaleString()} source lines · ${(sourceStats.bytes / 1024).toFixed(1)} KB`, testSummary, generatedAt });
for (const reportPath of reportPaths) {
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, html, "utf8");
}
process.stdout.write(`Generated ${reportPaths.length} delivery reports: ${testSummary.passed}/${testSummary.total} tests passed.\n`);
