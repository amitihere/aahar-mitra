import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const CHROME_PATH = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

function buildHtml(title, subtitle, bodyHtml) {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { margin: 0; padding: 36px 44px; font-family: Arial, Helvetica, sans-serif; background: #ffffff; color: #0f172a; width: 1100px; }
  .watermark { background: #fef2f2; border: 2px solid #dc2626; color: #b91c1c; font-weight: 800; font-size: 20px; letter-spacing: 1px; padding: 10px 18px; text-align: center; margin-bottom: 24px; }
  h1 { font-size: 28px; margin: 0 0 6px 0; color: #0f172a; }
  .sub { font-size: 18px; color: #334155; margin-bottom: 22px; border-bottom: 2px solid #cbd5e1; padding-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; font-size: 20px; margin-top: 12px; }
  th { text-align: left; border-bottom: 2px solid #334155; padding: 10px 8px; font-size: 18px; color: #1e293b; }
  td { padding: 11px 8px; border-bottom: 1px solid #e2e8f0; }
  .line { font-size: 21px; line-height: 1.75; margin: 6px 0; }
  .rx { font-size: 28px; font-weight: 800; margin: 16px 0 8px 0; }
  .footer { margin-top: 28px; font-size: 16px; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 10px; text-align: center; }
</style>
</head>
<body>
  <div class="watermark">SAMPLE - NOT A REAL PATIENT</div>
  <h1>${title}</h1>
  <div class="sub">${subtitle}</div>
  ${bodyHtml}
  <div class="footer">SAMPLE - NOT A REAL PATIENT — SYNTHETIC DEMO DOCUMENT</div>
</body>
</html>`;
}

const SAMPLES = [
  {
    filename: "blood-test-sample.png",
    height: 820,
    html: buildHtml(
      "AAROGYA DIAGNOSTICS LAB REPORT",
      "Patient: Synthetic Demo &nbsp;&nbsp;|&nbsp;&nbsp; Collection Date: 10-Nov-2026 &nbsp;&nbsp;|&nbsp;&nbsp; Report Date: 10-Nov-2026",
      `<table>
        <thead>
          <tr><th>Test Name</th><th>Result</th><th>Unit</th><th>Bio. Ref. Interval</th><th>Flag</th></tr>
        </thead>
        <tbody>
          <tr><td>HbA1c (Glycated Hemoglobin)</td><td>8.2</td><td>%</td><td>4.0 - 5.6</td><td>High</td></tr>
          <tr><td>Fasting Blood Glucose</td><td>148</td><td>mg/dL</td><td>70 - 99</td><td>High</td></tr>
          <tr><td>Total Cholesterol</td><td>232</td><td>mg/dL</td><td>&lt; 200</td><td>High</td></tr>
          <tr><td>LDL Cholesterol</td><td>162</td><td>mg/dL</td><td>&lt; 100</td><td>High</td></tr>
          <tr><td>HDL Cholesterol</td><td>42</td><td>mg/dL</td><td>&gt; 40</td><td>Normal</td></tr>
          <tr><td>Triglycerides</td><td>185</td><td>mg/dL</td><td>&lt; 150</td><td>High</td></tr>
          <tr><td>Serum Creatinine</td><td>1.0</td><td>mg/dL</td><td>0.7 - 1.3</td><td>Normal</td></tr>
        </tbody>
      </table>
      <div class="line" style="margin-top:20px;">Diagnosis: Type 2 Diabetes, Dyslipidemia</div>`
    ),
  },
  {
    filename: "prescription-sample.png",
    height: 760,
    html: buildHtml(
      "COMMUNITY CLINIC OUTPATIENT PRESCRIPTION",
      "Patient: Synthetic Demo &nbsp;&nbsp;|&nbsp;&nbsp; Date: 15/11/2026",
      `<div class="line">Diagnosis: Type 2 Diabetes, High Cholesterol</div>
      <div class="rx">Rx</div>
      <div class="line">1. Tab. Metformin 500 mg 1-0-1 for 30 days</div>
      <div class="line">2. Tab. Glimepiride 1 mg OD for 30 days</div>
      <div class="line">3. Tab. Atorvastatin 20 mg HS for 30 days</div>
      <div class="line" style="margin-top:16px;">Allergy: Peanuts</div>
      <div class="line">Dietary Advice: Low salt, avoid sugar, no fried food</div>`
    ),
  },
  {
    filename: "doctor-note-sample.png",
    height: 740,
    html: buildHtml(
      "DOCTOR FOLLOW-UP CONSULTATION NOTE",
      "Patient: Synthetic Demo &nbsp;&nbsp;|&nbsp;&nbsp; Date: 20-Nov-2026",
      `<div class="line">Diagnosis: Hypertension, Type 2 Diabetes</div>
      <div class="line">Blood Pressure: 148/94 mmHg</div>
      <div class="line">HbA1c: 7.9 %</div>
      <div class="line" style="margin-top:16px;">Advised: Low salt diet, avoid pickles, no rice at dinner</div>
      <div class="line">Activity: Walk 30 minutes daily</div>`
    ),
  },
];

const outDir = path.join(process.cwd(), "public", "samples");
fs.mkdirSync(outDir, { recursive: true });

if (!fs.existsSync(CHROME_PATH)) {
  console.error("Chrome not found at", CHROME_PATH);
  process.exit(1);
}

for (const sample of SAMPLES) {
  const tmpHtml = path.join("/tmp", `${sample.filename}.html`);
  const outPng = path.join(outDir, sample.filename);
  fs.writeFileSync(tmpHtml, sample.html, "utf8");
  execFileSync(CHROME_PATH, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    `--window-size=1200,${sample.height}`,
    `--screenshot=${outPng}`,
    `file://${tmpHtml}`,
  ]);
  fs.unlinkSync(tmpHtml);
}

console.log("Generated crisp synthetic sample reports in", outDir);
