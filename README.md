# notion-to-site platform (parked)

Status: parked historical experiment. This repository is no longer an active
product surface.

The canonical home for `notion-to-site` is:

https://github.com/rashidazarang/notion-to-site

The one-command provisioning kernel that used to live here has been preserved in
the canonical repository at:

`experiments/platform-kernel/`

## What this was

This repo held a one-commit proof that a script could turn a starter theme, a
site name, and Notion credentials into a live site:

1. generate a GitHub repo from `rashidazarang/notion-to-site-starter`,
2. create a Vercel project,
3. set `NOTION_API_KEY` and `NOTION_DATABASE_ID`,
4. deploy to production,
5. return the repo, project, and URL.

That proof generated `rashidazarang/nts-kernel-demo`.

## Current direction

`notion-to-site` is a tool you own, not a hosted platform. Active work belongs
in the library, CLI, starter, docs, themes, and real sites.

Do not extend this repository unless the platform path is explicitly reopened.
If provisioning becomes active again, continue from the canonical repo and
promote the kernel into a tested `nts deploy` command or package there.

