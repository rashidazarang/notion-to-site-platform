# notion-to-site platform

The open-core platform around [`notion-to-site`](https://github.com/rashidazarang/notion-to-site):
turn a Notion database + a theme into a **live site you own**. The opposite of a
hosted black box. Same idea as super.so, but you keep a real Next.js repo and deploy.

> Status: **provisioning kernel** (the headless core). The dashboard is next.

## Model

**Own-the-code (Model A).** Each site is the user's own GitHub repo (generated from
a starter theme) deployed to their Vercel. We orchestrate; they own everything and
can eject anytime. A managed-hosting tier can come later.

## The kernel: `provision.mjs`

Given a theme, a name, and a Notion database, it:

1. generates a new GitHub repo from a starter theme template,
2. creates a Vercel project (framework `nextjs`, protection off),
3. sets env (`NOTION_API_KEY`, `NOTION_DATABASE_ID`),
4. deploys to production from a clone,
5. returns `{ repoUrl, projectId, url }`.

```bash
VERCEL_TOKEN=... VERCEL_TEAM=team_... \
NOTION_API_KEY=ntn_... NOTION_DATABASE_ID=... \
node provision.mjs --name my-site --theme rashidazarang/notion-to-site-starter
# (GITHUB_TOKEN optional; falls back to `gh auth token`)
```

Proven end to end: it provisioned **nts-kernel-demo.vercel.app** (its own repo at
github.com/rashidazarang/nts-kernel-demo) in one command.

## Roadmap

- **Now:** provisioning kernel (this file).
- **Next:** a thin dashboard (auth, "new site" wizard, sites list, settings, domains)
  that calls this kernel. Themes = the starter gallery. Live updates via a Notion
  webhook to a Vercel deploy hook.
- **Later:** optional managed-hosting tier + billing.

See `../PLATFORM-spec.md` for the architecture, super.so RE, and open decisions.
