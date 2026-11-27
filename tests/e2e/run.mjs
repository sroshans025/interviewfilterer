// End-to-end smoke test: drives the real app in Chrome/Edge and fails on any console error.
// Usage: BASE_URL=http://127.0.0.1:5055 node tests/e2e/run.mjs [--screenshots docs/screenshots]
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE_URL || "http://127.0.0.1:5055";
const shotsArg = process.argv.indexOf("--screenshots");
const SHOTS = shotsArg > -1 ? process.argv[shotsArg + 1] : "tests/e2e/output";
const OUT = "tests/e2e/output";
mkdirSync(SHOTS, { recursive: true });
mkdirSync(OUT, { recursive: true });

const results = [];
const problems = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function launch() {
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ channel, headless: true });
    } catch {
      /* try next */
    }
  }
  throw new Error("No Chrome or Edge installation found");
}

const browser = await launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, colorScheme: "light" });
const page = await context.newPage();
page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("requestfailed", (r) => r.failure()?.errorText !== "net::ERR_ABORTED" && problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
page.on("response", (r) => r.status() >= 500 && problems.push(`HTTP ${r.status()} ${r.url()}`));

async function shot(name, p = page) {
  for (const btn of await p.getByRole("button", { name: "Dismiss notification" }).all()) await btn.click().catch(() => {});
  await p.waitForTimeout(450); // let enter animations settle
  await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: false });
}

try {
  // 0. Public landing page and sign-in page
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.getByRole("heading", { level: 1, name: /Read every resume/ }).waitFor();
  check("landing hero renders", true);
  const heroImg = page.locator('img[alt^="Candidates ranked for"]');
  await heroImg.scrollIntoViewIfNeeded();
  await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await heroImg.elementHandle(), { timeout: 10000 }).catch(() => {});
  check("product screenshot loads", await heroImg.evaluate((img) => img.complete && img.naturalWidth > 0));
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot("00-landing");
  await page.getByText("Is my candidates' data stored?").click();
  check("FAQ accordion opens", await page.getByText(/No resume is stored on the server/).isVisible());
  await page.getByRole("link", { name: "How it works" }).first().click();
  check("nav anchor scrolls", (await page.evaluate(() => window.scrollY)) > 300);
  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /Back to the shortlist/ }).waitFor();
  check("login page renders", await page.getByText("Continue with Google").first().isVisible());
  await shot("00-login");
  await page.goto(BASE + "/login?error=not_allowed", { waitUntil: "networkidle" });
  check("login shows error message", await page.getByRole("alert").filter({ hasText: "doesn't have access" }).isVisible());
  await page.getByRole("link", { name: /Continue to the workspace/ }).click();
  await page.waitForURL(/\/app/);
  check("login continues to app when sign-in disabled", true);

  // 1. Overview (empty state + hero)
  await page.goto(BASE + "/app", { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: /Start with a role/ }).waitFor();
  check("overview hero renders", true);
  await shot("01-overview-empty");
  await page.getByRole("button", { name: "Got it" }).click();
  check("privacy notice dismissible", !(await page.getByRole("region", { name: "Privacy notice" }).isVisible()));

  // 2. Screen page validation
  await page.getByRole("button", { name: "Screen your first batch" }).click();
  await page.waitForURL(/#\/screen/);
  await page.getByRole("button", { name: /^Screen resumes$/ }).click();
  check("empty JD shows validation error", await page.getByText(/Add a job description/).isVisible());
  check("missing files shows validation error", await page.getByText(/Add at least one resume/).isVisible());

  // Template + samples + an invalid file + a skill with regex characters
  await page.getByRole("button", { name: "Templates" }).click();
  await page.getByRole("menuitem", { name: /Senior Machine Learning Engineer/ }).click();
  check("template fills job description", (await page.locator("#jd").inputValue()).includes("Senior Machine Learning Engineer"));
  await page.getByRole("button", { name: "Try sample resumes" }).click();
  await page.getByText("alice_ml_engineer.txt").waitFor();
  await page.locator('input[type="file"][aria-label="Choose resume files"]').setInputFiles([
    { name: "broken.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is not really a pdf file") },
  ]);
  const nice = page.getByLabel("Nice-to-have skills");
  await nice.fill("C++");
  await nice.press("Enter");
  check("queue lists 4 files", (await page.locator("li", { hasText: /\.(txt|pdf)/ }).count()) === 4);
  await shot("02-screen-ready");

  await page.getByRole("button", { name: /Screen 4 resumes/ }).click();
  await page.getByText("Screening complete").waitFor({ timeout: 20000 });
  check("screening completes", true);
  check("invalid PDF reported as skipped", await page.getByText("File is not a valid PDF.").isVisible());
  await shot("03-screen-results");

  // 3. Candidates
  await page.goto(BASE + "/app#/candidates");
  await page.locator("tbody tr").first().waitFor();
  const rows = await page.locator("tbody tr").count();
  check("3 candidates listed", rows === 3, `rows=${rows}`);
  const firstName = await page.locator("tbody tr").first().locator("button").first().innerText();
  check("best match ranked first", firstName.includes("Alice"), firstName);
  await shot("04-candidates");

  await page.getByLabel("Search candidates").fill("spring boot");
  await page.waitForTimeout(150);
  check("search filters rows", (await page.locator("tbody tr").count()) === 1);
  await page.getByLabel("Clear search").click();

  await page.getByRole("button", { name: /^Filters/ }).click();
  await page.getByLabel("Minimum score").fill("70");
  await page.getByRole("button", { name: "Done" }).click();
  check("score filter works", (await page.locator("tbody tr").count()) === 1);
  await page.getByRole("button", { name: /^Filters/ }).click();
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // Drawer
  await page.locator("tbody tr").first().click();
  const drawer = page.getByRole("dialog");
  await drawer.waitFor();
  check("drawer opens", await drawer.getByText("How the score was built").isVisible());
  await shot("05-candidate-drawer");
  await drawer.getByRole("tab", { name: /Skills/ }).click();
  check("skill gap tab", await drawer.getByText("All detected skills").isVisible());
  await drawer.getByRole("tab", { name: "Resume" }).click();
  check("resume highlight renders (C++ safe)", (await drawer.locator("mark").count()) > 3);
  await drawer.getByLabel("Find in resume").fill("MLflow");
  check("find in resume highlights", (await drawer.locator("mark.bg-amber-200").count()) >= 1);
  await drawer.getByRole("tab", { name: "Email" }).click();
  check("email draft generated", (await drawer.getByLabel("Email draft").inputValue()).startsWith("Subject:"));
  await drawer.getByRole("radio", { name: "Proceed" }).click();
  await page.getByText("Decision set to Proceed.").waitFor();
  check("email updates with decision", (await drawer.getByLabel("Email draft").inputValue()).includes("Interview invitation"));
  await drawer.getByRole("radio", { name: "Hold" }).click();
  await page.getByText("Decision set to Hold.").waitFor();
  check("hold email variant", (await drawer.getByLabel("Email draft").inputValue()).includes("under consideration"));
  await drawer.getByLabel("Notes").fill("Strong PyTorch background, check availability.");
  await page.waitForTimeout(700);
  check("ATS button disabled when not configured", await drawer.getByRole("button", { name: "Send to ATS" }).isDisabled());
  await drawer.getByRole("button", { name: "Next candidate" }).click();
  check("next candidate navigation", !(await drawer.getByRole("heading", { level: 2 }).innerText()).includes("Alice"));
  await page.keyboard.press("Escape");
  await drawer.waitFor({ state: "detached" });

  // Bulk + export
  await page.getByLabel("Select all on this page").check();
  await page.getByRole("button", { name: "Mark Reject" }).click();
  check("bulk decision", (await page.getByRole("tab", { name: /Reject/ }).innerText()).includes("3"));
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await page.getByRole("button", { name: /^Export/ }).click();
      await page.getByRole("menuitem", { name: /CSV/ }).click();
    })(),
  ]);
  const csvPath = join(OUT, "export.csv");
  await download.saveAs(csvPath);
  check("CSV export downloads", download.suggestedFilename().endsWith(".csv"));
  const [xdl] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await page.getByRole("button", { name: /^Export/ }).click();
      await page.getByRole("menuitem", { name: /Excel/ }).click();
    })(),
  ]);
  check("Excel export downloads", xdl.suggestedFilename().endsWith(".xlsx"));

  // 4. Persistence across reload
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("tbody tr").first().waitFor();
  check("workspace persists after reload", (await page.locator("tbody tr").count()) === 3);

  // 5. Blind review
  await page.getByRole("button", { name: "Blind review" }).click();
  check("blind review hides names", !(await page.locator("tbody").innerText()).includes("Alice"));
  await page.getByRole("button", { name: /Blind review on/ }).click();

  // 6. Run a second batch with Model B for monitoring comparison
  await page.goto(BASE + "/app#/screen");
  await page.getByRole("radio", { name: "Model B" }).click();
  await page.locator('input[type="file"][aria-label="Choose resume files"]').setInputFiles([
    { name: "dana.txt", mimeType: "text/plain", buffer: Buffer.from("Dana Kim\nEmail: dana@example.com\nLocation: Seattle, WA\nSummary: Machine learning engineer with 3 years of experience in Python, PyTorch, SQL and Docker on AWS. Built deep learning recommendation models.\nEducation: B.S. Computer Science\nExperience: ML Engineer, Shopwise (2022 - Present)") },
    { name: "alice-copy.txt", mimeType: "text/plain", buffer: Buffer.from((await (await fetch(BASE + "/static/samples/alice_ml_engineer.txt")).text())) },
  ]);
  await page.getByRole("button", { name: /Screen 2 resumes/ }).click();
  await page.getByText("Screening complete").waitFor({ timeout: 20000 });
  check("duplicate resume skipped", await page.getByText(/Duplicate of a resume already in this workspace/).isVisible());

  // 7. Monitoring
  await page.goto(BASE + "/app#/monitoring");
  await page.getByText("Score trend").waitFor();
  await page.locator(".viz svg[role=img] circle").first().waitFor();
  check("trend chart renders points", (await page.locator(".viz svg[role=img] circle").count()) >= 2);
  check("model comparison shows both models", (await page.getByText(/Model B · Similarity-weighted/).count()) >= 1);
  await page.locator(".viz svg[role=img]").first().hover({ position: { x: 200, y: 120 } });
  check("trend tooltip on hover", await page.getByRole("status").first().isVisible());
  await shot("06-monitoring");
  await page.locator("tbody tr").first().click();
  await page.getByText("Scores in this run").waitFor();
  check("run detail modal", true);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Recalibrate baseline" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Recalibrate" }).click();
  await page.getByText(/Baseline recalibrated/).waitFor();
  check("baseline recalibration", true);

  // 8. Overview dashboard + settings
  await page.goto(BASE + "/app#/");
  await page.getByText("Score distribution").waitFor();
  check("dashboard shows stats", await page.getByText("Top candidates").isVisible());
  await shot("07-overview-dashboard");
  await page.goto(BASE + "/app#/settings");
  await page.getByText("Email signature").waitFor();
  await page.getByLabel("Your name").fill("Jordan Lee");
  await shot("08-settings");
  await page.getByRole("radio", { name: /Dark/ }).click();
  check("dark theme applies", await page.evaluate(() => document.documentElement.classList.contains("dark")));
  await page.goto(BASE + "/app#/candidates");
  await page.locator("tbody tr").first().waitFor();
  await shot("09-candidates-dark");
  await page.goto(BASE + "/app#/monitoring");
  await page.locator(".viz svg[role=img] circle").first().waitFor();
  await shot("10-monitoring-dark");
  await page.goto(BASE + "/app#/nope");
  check("unknown route shows not-found", await page.getByText("That page doesn't exist.").isVisible());

  // 9. Mobile
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const m = await mobile.newPage();
  m.on("pageerror", (e) => problems.push(`mobile pageerror: ${e.message}`));
  await m.goto(BASE + "/", { waitUntil: "networkidle" });
  await shot("11-mobile-landing", m);
  await m.goto(BASE + "/app", { waitUntil: "networkidle" });
  await m.getByRole("button", { name: "Got it" }).click();
  await m.goto(BASE + "/app#/screen");
  await m.getByRole("button", { name: "Try sample resumes" }).click();
  await m.getByRole("button", { name: /Screen 3 resumes/ }).click();
  await m.getByText("Screening complete").waitFor({ timeout: 20000 });
  await m.goto(BASE + "/app#/candidates");
  await m.locator("main ul li").first().waitFor();
  check("mobile card list renders", (await m.locator("main ul li").count()) === 3);
  const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check("no horizontal overflow on mobile", !overflow);
  await shot("12-mobile-candidates", m);
  await m.locator("main ul li button").first().click();
  await m.getByRole("dialog").waitFor();
  await shot("13-mobile-drawer", m);
  await mobile.close();
} catch (err) {
  check("unexpected failure", false, err.message.split("\n")[0]);
  await shot("failure").catch(() => {});
} finally {
  await browser.close();
}

check("no console/page errors", problems.length === 0, problems.slice(0, 5).join(" | "));
writeFileSync(join(OUT, "results.json"), JSON.stringify({ results, problems }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
