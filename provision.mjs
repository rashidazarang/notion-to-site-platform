#!/usr/bin/env node
/**
 * notion-to-site platform — provisioning kernel (Model A: own-the-code).
 *
 * Turns { theme, name, Notion DB } into a live, user-owned site by scripting the
 * exact flow we proved by hand:
 *   1. Generate a new GitHub repo from a starter THEME template.
 *   2. Create a Vercel project (framework nextjs) and disable team SSO protection.
 *   3. Set env (NOTION_API_KEY, NOTION_DATABASE_ID, optional Resend).
 *   4. Deploy to production from a local clone.
 *   5. Return { repoUrl, projectId, url }.
 *
 * This is the headless core the future dashboard will call. Reusable + idempotent-ish.
 *
 * Usage:
 *   GITHUB_TOKEN=...(or gh auth) VERCEL_TOKEN=... VERCEL_TEAM=... \
 *   NOTION_API_KEY=... NOTION_DATABASE_ID=... \
 *   node provision.mjs --name my-site [--theme rashidazarang/notion-to-site-starter] \
 *     [--owner rashidazarang] [--dry-run]
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function arg(flag, fallback) {
  const i = process.argv.indexOf(flag);
  return i !== -1 ? (process.argv[i + 1]?.startsWith("--") ? true : process.argv[i + 1]) : fallback;
}
const sh = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts });

const NAME = arg("--name");
const THEME = arg("--theme", "rashidazarang/notion-to-site-starter");
const OWNER = arg("--owner", "rashidazarang");
const DRY = process.argv.includes("--dry-run");
if (!NAME) {
  console.error("Missing --name");
  process.exit(1);
}

const GH_TOKEN = process.env.GITHUB_TOKEN || sh("gh", ["auth", "token"]).trim();
const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const VERCEL_TEAM = process.env.VERCEL_TEAM;
const NOTION_API_KEY = process.env.NOTION_API_KEY;
const NOTION_DATABASE_ID = process.env.NOTION_DATABASE_ID;
if (!VERCEL_TOKEN || !VERCEL_TEAM) {
  console.error("Missing VERCEL_TOKEN / VERCEL_TEAM");
  process.exit(1);
}

const vercel = (method, path, body) =>
  fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${VERCEL_TEAM}`, {
    method,
    headers: { Authorization: `Bearer ${VERCEL_TOKEN}`, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }).then(async (r) => {
    const t = await r.text();
    let j;
    try { j = JSON.parse(t); } catch { j = t; }
    if (!r.ok) throw new Error(`Vercel ${method} ${path} -> ${r.status}: ${t.slice(0, 300)}`);
    return j;
  });

const log = (m) => console.log(m);

async function main() {
  log(`\n▸ Provisioning "${NAME}" from theme ${THEME}${DRY ? "  (dry run)" : ""}`);
  if (DRY) {
    log("  would: generate repo, create Vercel project, set env, deploy");
    log(JSON.stringify({ name: NAME, theme: THEME, owner: OWNER, db: NOTION_DATABASE_ID ? "set" : "missing" }, null, 2));
    return;
  }

  // 1. Generate a repo from the starter template.
  log("1/5 generating GitHub repo from template…");
  const gen = JSON.parse(
    sh("gh", ["api", "-X", "POST", `repos/${THEME}/generate`, "-f", `owner=${OWNER}`, "-f", `name=${NAME}`, "-F", "private=false"]),
  );
  const repoUrl = gen.html_url;
  const cloneUrl = gen.clone_url;
  log(`   ✓ ${repoUrl}`);

  // Template generation is async; wait until the files actually land.
  log("   waiting for repo to populate…");
  let ready = false;
  for (let i = 0; i < 30; i++) {
    try {
      const c = sh("gh", ["api", `repos/${OWNER}/${NAME}/contents/package.json`]);
      if (c.includes('"name"')) { ready = true; break; }
    } catch {
      /* not ready yet */
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!ready) throw new Error("repo did not populate from template in time");

  // 2. Create the Vercel project (framework nextjs) + disable SSO protection.
  log("2/5 creating Vercel project…");
  const project = await vercel("POST", "/v10/projects", { name: NAME, framework: "nextjs" });
  await vercel("PATCH", `/v9/projects/${project.id}`, { ssoProtection: null });
  log(`   ✓ project ${project.id}`);

  // 3. Set environment variables.
  log("3/5 setting env vars…");
  const envs = [
    ["NOTION_API_KEY", NOTION_API_KEY],
    ["NOTION_DATABASE_ID", NOTION_DATABASE_ID],
  ].filter(([, v]) => v);
  for (const [key, value] of envs) {
    await vercel("POST", `/v10/projects/${project.id}/env`, {
      key, value, type: "encrypted", target: ["production", "preview"],
    });
  }
  log(`   ✓ ${envs.map(([k]) => k).join(", ") || "(none)"}`);

  // 4. Clone + deploy to production (linked via .vercel/project.json).
  log("4/5 cloning + deploying…");
  const dir = mkdtempSync(join(tmpdir(), "nts-site-"));
  const repoDir = join(dir, NAME);
  sh("git", ["clone", "--depth", "1", cloneUrl.replace("https://", `https://x-access-token:${GH_TOKEN}@`), repoDir]);
  // Link the clone to the project we created (avoids interactive `vercel link`).
  mkdirSync(join(repoDir, ".vercel"), { recursive: true });
  writeFileSync(join(repoDir, ".vercel", "project.json"), JSON.stringify({ projectId: project.id, orgId: VERCEL_TEAM }));
  const deployOut = sh("vercel", ["deploy", "--prod", "--yes", "--token", VERCEL_TOKEN, "--scope", VERCEL_TEAM], { cwd: repoDir });
  const url = (deployOut.match(/https:\/\/[^\s]+\.vercel\.app/g) || []).pop() || "";
  rmSync(dir, { recursive: true, force: true });
  log(`   ✓ deployed`);

  // 5. Done.
  log("5/5 done.\n");
  console.log(JSON.stringify({ repoUrl, projectId: project.id, url, alias: `https://${NAME}.vercel.app` }, null, 2));
}

main().catch((e) => {
  console.error("\n✗ provision failed:", e.message);
  process.exit(1);
});
