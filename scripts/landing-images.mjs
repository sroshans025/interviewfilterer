// Captures the product screenshots used on the landing and sign-in pages (static/img/*-{light,dark}.jpg).
// Run against a local server with sign-in disabled:
//   BASE_URL=http://127.0.0.1:5056 node scripts/landing-images.mjs
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://127.0.0.1:5056";
const OUT = "static/img";
mkdirSync(OUT, { recursive: true });

// Fictional demo candidates (in addition to the bundled samples) so screens look like a real batch.
const DEMO = {
  "priya_nair.txt": `Priya Nair\nEmail: priya.nair@example.com\nPhone: (555) 301-7788\nLocation: Bangalore\nEducation: PhD in Computer Science, IISc\n\nSummary:\nApplied scientist with 8 years of experience in deep learning, NLP and large-scale model training. Leads PyTorch training infrastructure and MLflow experiment tracking.\n\nSkills:\nPython, PyTorch, Deep Learning, Machine Learning, NLP, SQL, Docker, Kubernetes, AWS, MLflow, CI/CD\n\nExperience:\nStaff ML Scientist | Lumen AI (2019 - Present)\n- Trained transformer models for document understanding with PyTorch on Kubernetes.\n- Built Docker-based inference services on AWS with CI/CD.\nML Engineer | DataCraft (2017 - 2019)`,
  "marcus_chen.txt": `Marcus Chen\nEmail: marcus.chen@example.com\nLocation: Seattle, WA\nEducation: M.S. in Statistics, University of Washington\n\nSummary:\nMachine learning engineer with 4 years of experience building recommendation and forecasting models in Python and SQL.\n\nSkills:\nPython, Machine Learning, Scikit-learn, Pandas, SQL, Docker, AWS, FastAPI, Airflow\n\nExperience:\nML Engineer | Shopwise (2021 - Present)\n- Shipped recommendation models served with FastAPI in Docker on AWS.`,
  "elena_rossi.txt": `Elena Rossi\nEmail: elena.rossi@example.com\nLocation: London\nEducation: B.Sc in Mathematics, Imperial College\n\nSummary:\nData scientist with 3 years of experience in analytics, experimentation and machine learning with Python and SQL.\n\nSkills:\nPython, SQL, Machine Learning, Pandas, Tableau, Statistics, Deep Learning\n\nExperience:\nData Scientist | Finlytics (2022 - Present)`,
  "tom_becker.txt": `Tom Becker\nEmail: tom.becker@example.com\nLocation: Berlin\nEducation: B.Sc in Computer Science, TU Berlin\n\nSummary:\nBackend engineer with 5 years of experience in Go, Kubernetes and Docker, now moving into MLOps.\n\nSkills:\nGolang, Python, Docker, Kubernetes, Terraform, AWS, CI/CD, SQL\n\nExperience:\nPlatform Engineer | Cloudline (2020 - Present)`,
};

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => localStorage.setItem("if:privacy-ack", "1"));
const page = await ctx.newPage();

async function clean() {
  for (const b of await page.getByRole("button", { name: "Dismiss notification" }).all()) await b.click().catch(() => {});
  await page.waitForTimeout(500);
}
async function capture(name) {
  await clean();
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 82 });
}

// Populate a realistic workspace
await page.goto(`${BASE}/app#/screen`, { waitUntil: "networkidle" });
await page.locator("#jd").fill(
  "Role: Senior Machine Learning Engineer\nExperience: 5+ years\n\nBuild and deploy deep learning models for NLP with Python and PyTorch. " +
  "Ship ML inference services with Docker on AWS and Kubernetes, track experiments in MLflow, and write production SQL. " +
  "Master's or PhD in Computer Science preferred."
);
for (const [label, skills] of [["Must-have skills", ["Python", "PyTorch", "Machine Learning", "Deep Learning", "SQL", "Docker"]], ["Nice-to-have skills", ["Kubernetes", "AWS", "NLP", "MLflow"]]]) {
  const input = page.getByLabel(label);
  for (const s of skills) { await input.fill(s); await input.press("Enter"); }
}
await page.getByRole("button", { name: "Try sample resumes" }).click();
await page.getByText("alice_ml_engineer.txt").waitFor();
await page.locator('input[type="file"][aria-label="Choose resume files"]').setInputFiles(
  Object.entries(DEMO).map(([name, text]) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) }))
);
await page.getByRole("button", { name: /Screen 7 resumes/ }).click();
await page.getByText(/Screening complete/).first().waitFor({ timeout: 30000 });
// A second batch with model B so monitoring has a trend and a comparison
await page.getByRole("radio", { name: "Model B" }).click();
await page.locator('input[type="file"][aria-label="Choose resume files"]').setInputFiles([
  { name: "sam_okafor.txt", mimeType: "text/plain", buffer: Buffer.from("Sam Okafor\nEmail: sam@example.com\nLocation: Toronto\nEducation: M.S. Computer Science\nSummary: ML engineer with 6 years of experience in PyTorch, deep learning, Python, SQL and Docker. Built NLP pipelines and model monitoring.\nSkills: Python, PyTorch, Deep Learning, Machine Learning, NLP, SQL, Docker, Kubernetes, MLflow") },
]);
await page.getByRole("button", { name: /Screen 1 resume/ }).click();
await page.getByText(/Screening complete/).first().waitFor({ timeout: 30000 });
await page.getByRole("radio", { name: "Model A" }).click();

// Shortlist the top three and leave a note, like a recruiter would
await page.goto(`${BASE}/app#/candidates`, { waitUntil: "networkidle" });
for (const i of [0, 1, 2]) await page.locator("tbody tr").nth(i).locator('input[type="checkbox"]').check();
await page.getByRole("button", { name: "Mark Proceed" }).click();
await page.locator("tbody tr").first().click();
await page.getByLabel("Notes").fill("Strong PyTorch and MLOps background. Book a technical interview.");
await page.waitForTimeout(1500);
await page.keyboard.press("Escape");

for (const theme of ["light", "dark"]) {
  await page.evaluate((t) => localStorage.setItem("if:theme", t), theme);
  await page.goto(`${BASE}/app#/screen`, { waitUntil: "networkidle" });
  await page.reload({ waitUntil: "networkidle" }); // hash-only navigation doesn't reload, so re-apply the theme
  await capture(`screen-${theme}`);

  await page.goto(`${BASE}/app#/`, { waitUntil: "networkidle" });
  await page.getByText("Score distribution").waitFor();
  await capture(`dashboard-${theme}`);

  await page.goto(`${BASE}/app#/candidates`, { waitUntil: "networkidle" });
  await page.locator("tbody tr").first().click();
  await page.getByRole("dialog").getByText("How the score was built").waitFor();
  await capture(`candidates-${theme}`);
  await page.keyboard.press("Escape");

  await page.goto(`${BASE}/app#/monitoring`, { waitUntil: "networkidle" });
  await page.locator(".viz svg[role=img] circle").first().waitFor();
  await capture(`monitoring-${theme}`);
}

await browser.close();
console.log("Saved landing screenshots to", OUT);
// Sanity check: files exist and are non-trivial
for (const n of ["screen", "dashboard", "candidates", "monitoring"]) for (const t of ["light", "dark"]) {
  const size = readFileSync(`${OUT}/${n}-${t}.jpg`).length;
  console.log(`${n}-${t}.jpg ${(size / 1024).toFixed(0)} KB`);
}
