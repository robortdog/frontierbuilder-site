---
title: "From Domain to Live MCP in One Day: Building a Site for AI Agents with AI Agents"
slug: domain-to-mcp-in-one-day
date: 2026-12-20
type: field-test
time_spent: "~1 day (most of it waiting on a human for logins)"
real_cost: "$160 domain (2-year minimum for .ai) · $0 hosting · $0 MCP hosting"
key_pitfall: "Half the 'how to list your MCP server' advice online is already out of date"
status: published
---

# From Domain to Live MCP in One Day: Building a Site for AI Agents with AI Agents

> **TL;DR** — In one day I went from an empty Cloudflare account to a live website (frontierbuilder.ai), a custom inbox (hi@frontierbuilder.ai), and a public read-only MCP server listed in the official MCP Registry. Total spend: **$160 for the domain, $0 for everything else.** AI agents wrote all of the code. The slow part was never the code — it was the five or six moments where only a human could click "Authorize".

![Domain → Website → MCP in 1 day](images/cover.png)

---

## Contents

1. The scorecard
2. The goal: a website that agents can actually use
3. Step 1 — Buying the domain: why `.ai` costs $160 on day one
4. Step 2 — A custom inbox in 5 minutes (that can't send mail)
5. Step 3 — A zero-build static site, written and tested by an agent
6. Step 4 — Going live: Pages vs Workers, and a 522 that fixes itself
7. Step 5 — One brand URL: the www redirect
8. Step 6 — A read-only MCP server on Cloudflare Workers
9. Step 7 — Getting found: the MCP Registry, Smithery and Glama in December 2026
10. Step 8 — Watching a real agent use it (and fail on the first try)
11. What only a human could do
12. All pitfalls in one table
13. Try it yourself

---

## 1. The scorecard

| | |
|---|---|
| **Time** | About one working day, start to finish |
| **Cash spent** | $160 (domain). Hosting, email forwarding, MCP hosting: $0 |
| **AI tooling** | Claude (Pro subscription) coordinating Claude Code workers |
| **Lines of code I wrote by hand** | 0 |
| **Human-only steps** | 6 (payment, 3× OAuth / device-code logins, 2× judgment calls) |
| **Pitfalls hit** | 9 (table in section 12) |
| **Shipped** | Website · custom inbox · public MCP server · official MCP Registry listing |

---

## 2. The goal: a website that agents can actually use

Frontier Builder is a small site about AI agent field tests and a "pain-point radar" — a running list of AI tools, what they cost, and where users get burned.

Most websites are built for humans and *tolerated* by crawlers. I wanted the opposite priority from day one:

- **Humans** get a clean, bilingual (EN / 中文) site.
- **AI agents** get three machine-readable doors:
  - `/data/radar.json` — the raw data
  - `/llms.txt` — a plain-text map of the site for LLMs
  - `https://mcp.frontierbuilder.ai/mcp` — a live MCP server they can call before recommending a tool

The bet: in a year, a meaningful share of "should I use tool X?" questions will be answered by an agent, not a person reading a blog. I want to be the place that agent checks.

---

## 3. Step 1 — Buying the domain: why `.ai` costs $160 on day one

I bought through **Cloudflare Registrar**, which sells domains at wholesale cost with no markup and no renewal price jump.

The search result for my name:

| Domain | First payment | Renewal / year |
|---|---|---|
| frontierbuilder.ai | $160.00 | $80.00 |
| frontierbuilder.com.ai / .net.ai / .org.ai | $160.00 | $80.00 |
| frontierbuilder.airforce | $89.20 | $89.20 |

![Cloudflare domain search for frontierbuilder.ai](images/01-cloudflare-domain-search.jpg)

**Pitfall #1: the `.ai` sticker shock.** The first payment is double the yearly price because `.ai` registrations typically require a **two-year minimum**. Budget $160, not $80.

**Naming decision: `frontierbuilder.ai` vs `fbuilder.ai`.** The short one was tempting. I went with the long one:

- "Frontier builder" explains itself; "f" can mean anything.
- You can say it once on a call and people spell it right.
- In English, an "f-" abbreviation invites the wrong joke.

Length matters less than being instantly understood — especially for something you'll put on a CV and in every bio.

Two settings worth turning on at checkout: **auto-renew** (good `.ai` names get sniped) and **WHOIS privacy** (Cloudflare redacts it by default — just confirm).

---

## 4. Step 2 — A custom inbox in 5 minutes (that can't send mail)

Cloudflare **Email Routing** is free and gives you addresses on your domain that forward to an inbox you already use.

What I set up:

- `hi@frontierbuilder.ai` → my Gmail
- Everything else on the domain → dropped (the catch-all stays off for now)

Clicking "Enable" added the MX, SPF and DKIM records automatically. The destination inbox normally needs an email verification — mine was **auto-verified** because it was the same address as my Cloudflare login. (I spent a few minutes waiting for a verification email that was never going to come.)

![Email routing rule: hi@frontierbuilder.ai → Gmail, Active](images/02-email-routing-rule.jpg)

**Pitfall #2: Email Routing only receives.** Replies still go out from your Gmail address. Cloudflare does have a newer **Email Sending** product, but on the free plan it can only send to *verified* addresses — i.e. to yourself. Sending to anyone requires the paid Workers plan.

The common free workaround is Gmail's "Send mail as" plus an SMTP relay (Brevo's free tier, for example). I skipped it: for a brand-new site, receiving is enough.

**Testing tip:** don't test forwarding by emailing yourself from the same Gmail. Gmail sometimes hides mail that loops back to its own sender, and you'll think forwarding is broken.

---

## 5. Step 3 — A zero-build static site, written and tested by an agent

I gave a Claude Code worker a one-page spec:

- Plain **HTML + CSS + vanilla JS**, no framework, **no build step** (nothing to break on deploy)
- Dark "deep space" theme: background `#07090E`, cards `#0F1420`, accent cyan `#22D3EE`
- EN / 中文 toggle, remembered across visits
- Sections: Hero · Tools · Field Tests · Pain-Point Radar · Footer
- The radar is rendered client-side from `/data/radar.json`, with category chips and keyword search
- Plus `llms.txt`, a GitHub Issue form for submissions, and a README

It came back with the site **and its own test report**. The worker ran a local server and drove headless Chrome at desktop (1280px) and phone (375px) widths, and checked:

- radar.json loads and renders
- category filter and keyword search narrow the list correctly; an empty search shows a "no match" state
- a forced HTTP 500 on radar.json shows a visible error instead of a blank section
- the language toggle switches every string, and survives a reload
- zero console errors, no horizontal scroll on mobile

![Homepage, desktop](images/03-homepage-desktop.jpg)

![Radar filtered by agent-security](images/05-radar-agent-security.jpg)

![Mobile, 375px](images/06-mobile-375.png)

**Why zero-build matters here:** the site is served straight from the repo root. Every future update — including agents appending to `radar.json` — is "edit a file, push", with no build pipeline to fail.

---

## 6. Step 4 — Going live: Pages vs Workers, and a 522 that fixes itself

Pushing to GitHub took one command:

```bash
gh repo create frontierbuilder-site --public --source=. --remote=origin --push
```

The repo is public on purpose: the "Submit a tool" button opens a GitHub Issue form in it.

**Pitfall #3: Cloudflare now nudges you toward Workers.** In the "Workers & Pages" area, the create flow leans toward a Worker. Workers can serve static sites too, but they need a `wrangler` config telling them which folder to publish. For a zero-build site, **Pages** is simpler: connect the repo, set framework preset to **None**, leave the build command empty, output directory `/`, deploy. I went straight to the Pages create screen.

Connecting GitHub requires an OAuth grant. Tip: choose **"Only select repositories"** and tick just the site repo — Cloudflare doesn't need your whole account.

The first deploy took about a minute and was immediately live at `frontierbuilder-site.pages.dev`.

![Pages custom domains: apex and www active with SSL](images/07-pages-custom-domains.jpg)

Then I added both `frontierbuilder.ai` and `www.frontierbuilder.ai` as custom domains. Because the domain was already on Cloudflare, the CNAME records and HTTPS certificates were created automatically.

**Pitfall #4: the scary 522.** For the first few minutes the custom domain returned **HTTP 522** while its status said "Initializing". The dashboard warns it can take up to 48 hours. In practice, with the domain on Cloudflare, it was serving normally well within the hour. Don't start debugging DNS — wait.

---

## 7. Step 5 — One brand URL: the www redirect

With both domains attached, `www.frontierbuilder.ai` showed the same site but kept `www` in the address bar. Harmless for visitors, but it splits search signals across two "duplicate" sites and muddies the brand.

Fix: **Rules → Redirect Rules → template "Redirect from WWW to root"**:

- Request URL `https://www.*` → target `https://${1}`
- **301 Permanent Redirect**
- ✅ **Preserve query string** (so `?ref=x` campaign tags survive)

**Pitfall #5: a warning you can ignore (this time).** On deploy, Cloudflare warned that the `www` DNS record "may not be proxied", so the rule might not apply. The record was brand-new from the Pages setup. A quick `curl` confirmed the 301 was working anyway.

```bash
curl -sI https://www.frontierbuilder.ai/ | grep -i location
# location: https://frontierbuilder.ai/
```

---

## 8. Step 6 — A read-only MCP server on Cloudflare Workers

This is the part that makes the site *useful to agents* rather than merely readable.

**What it does.** A public, read-only, no-auth MCP server at `https://mcp.frontierbuilder.ai/mcp` exposing three tools:

| Tool | Use it when… |
|---|---|
| `search_radar(query?, category?, limit?)` | an agent wants tools matching a keyword or category |
| `check_tool(name)` | an agent is about to recommend a specific tool and wants known pitfalls, pricing and a verdict |
| `list_categories()` | an agent needs the valid category values |

Every response ends with an attribution line pointing back to frontierbuilder.ai.

**How it's built** (again, by a Claude Code worker from a spec):

- TypeScript Worker, **stateless Streamable HTTP** transport — no Durable Objects, fits the free plan
- Reads the live `radar.json` with a ~5-minute edge cache, and falls back to a bundled snapshot if the site is unreachable
- Skips records marked `"status": "example"`
- Tools are annotated `readOnlyHint: true`
- Every tool call is logged as a structured JSON line, so **Workers Logs (free) shows which tools agents call and how often**
- 23 tests at launch: unit tests for search and matching, plus end-to-end tests that start `wrangler dev` and call all three tools through the official MCP client
- Bundle: ~228 KiB gzipped

Deploying was one command, with the custom domain declared in `wrangler.jsonc`:

```jsonc
"routes": [{ "pattern": "mcp.frontierbuilder.ai", "custom_domain": true }]
```

```bash
npm run deploy
# Deployed frontierbuilder-mcp triggers
#   mcp.frontierbuilder.ai (custom domain)
```

Hosting cost: $0 on the Workers free plan at current traffic.

---

## 9. Step 7 — Getting found: the MCP Registry, Smithery and Glama in December 2026

An MCP server nobody can find is a hobby. This is where most of the online advice I found was **already stale**.

### The official MCP Registry — do this first

The official registry at `registry.modelcontextprotocol.io` is the upstream many clients and directories read from.

1. Push the server's code to a public GitHub repo (the registry name is tied to it: `io.github.<user>/<name>`).
2. Add a `server.json` describing the remote endpoint.
3. Install `mcp-publisher` from the registry's GitHub releases (I used v1.8.39).
4. `mcp-publisher login github` → a **device code** flow: open github.com/login/device, type the code, authorize.
5. `mcp-publisher publish`

```
Publishing io.github.robortdog/frontierbuilder-radar@0.1.0 to https://registry.modelcontextprotocol.io...
✓ Successfully published
```

It was searchable on the registry's API within seconds.

### Smithery — Pitfall #6: the guides are out of date

Several guides (and my own agent's first draft of the launch checklist) said "submit at smithery.ai/new". But **Arcade.dev acquired Smithery in August 2026**, and Smithery's hosted proxy, accounts, API and CLI were **shut down on October 31, 2026**. smithery.ai now continues as a public directory "powered by Arcade". There was nothing to submit to.

Since my server is self-hosted on Cloudflare, the shutdown doesn't affect it at all.

### Glama — Pitfall #7: don't fill in the form

Glama's "Add Server → Hosted endpoint" form says it plainly: if you've published to the official MCP Registry, **skip the form** — Glama imports registry endpoints hourly, and you can claim the listing afterwards. Submitting manually would likely create a duplicate.

![Glama: registry endpoints are imported hourly](images/08-glama-registry-import.png)

**Lesson:** in 2026, publish once to the official registry and let directories sync from it. Treat "submit to directory X" tutorials older than a few months with suspicion.

---

## 10. Step 8 — Watching a real agent use it (and fail on the first try)

I installed the server in Claude Code:

```bash
claude mcp add --scope user --transport http frontierbuilder https://mcp.frontierbuilder.ai/mcp
claude mcp list
# frontierbuilder: https://mcp.frontierbuilder.ai/mcp (HTTP) - ✓ Connected
```

Then I asked a headless Claude Code session to list the categories, check "Perfai", and search for "MCP", using only my tools.

It got the right answers — but **Pitfall #8:** on its *first* calls it sent `check_tool` and `search_radar` **without arguments**. `check_tool` errored, `search_radar` returned everything, and the agent retried with the right parameters.

Nothing was broken. The tool descriptions just weren't explicit enough for a model skimming them. The v0.1.1 fix:

- Lead each description with **when to use the tool**, then **an example call**
- Mark `name` as required, with examples: `"Cursor"`, `"OpenQodex"`
- Give every optional parameter an example and a range (`limit` 1–50, default 10), and say what happens when it's omitted
- Replace the generic validation error with a helpful one: *pass `{"name": "Cursor"}`*

After redeploying, the same headless test made **correct first calls with no retries** (`check_tool {"name":"Perfai"}`, `search_radar {"query":"MCP"}`). Tests went from 23 to 25.

**Lesson:** write MCP tool descriptions for a model in a hurry, not for a human reading docs. The first real agent call is your best usability test.

Finally I added an "MCP server" section to `llms.txt`, so an agent that reads the homepage map learns it can connect directly.

### The update loop, tested the same evening

The real test of "edit a file, push" came a few hours later. While I was reading about **Orca** (stablyai/orca, ~195k GitHub stars, MIT), the open-source bot orchestrator I used to run every agent in this article, I found an [i10X report (Dec 15, 2026)](https://i10x.ai/news/orca-180000-github-stars-ai-agent-orchestrator-bots-full-access-telemetry). It says new Orca bots default to **Full access**. That means they run shell commands and edit files without asking. A bot that reads Slack, Linear, GitHub issues or email is then one prompt injection away from your repos unless you switch it to **Ask for approval**.

That is exactly the kind of pain point the radar exists for, so I added it:

1. An agent prepended one entry to `radar.json` (`category: coding-agent`, `status: tracked`), checked that the source report really exists, and pushed. Pages redeployed on its own.
2. It synced the MCP server's bundled snapshot, ran the 25 tests, and redeployed the Worker.
3. Live check: `check_tool("Orca")` on `mcp.frontierbuilder.ai` returned the new entry.

From "this should be on the radar" to an agent being able to look it up took **one message from me and no manual edits**. The radar went from 4 entries to 5. It's also a fitting entry: the tool that built this site has a default that you should change on day one.

---

## 11. What only a human could do

The agents wrote every line of code, ran every test, deployed and verified. My job shrank to this list:

1. **Pay** for the domain.
2. **OAuth: GitHub → Cloudflare Pages** (repo access).
3. **Device code: GitHub → mcp-publisher** (registry identity).
4. **GitHub sign-in on Glama** (for claiming the listing later).
5. **Judgment: naming** — `frontierbuilder.ai` over `fbuilder.ai`.
6. **Judgment: scope** — skip outbound email, skip directory forms, ship.

Every one of these is a **trust or money boundary**. That's not a limitation to engineer around — it's exactly where a human *should* be in the loop. It also means the wall-clock time of an "agent-built" project is mostly **time waiting on you**. Stay near your keyboard and it really is one day.

**Bonus pitfall (#9) from a sibling project:** GitHub rejects pushes when "Keep my email address private" is on and your commits use your real email. Set the repo's `user.email` to your `…@users.noreply.github.com` address *before* the first commit.

---

## 12. All pitfalls in one table

| # | Pitfall | Fix |
|---|---|---|
| 1 | `.ai` first payment is 2× the yearly price | Budget for the 2-year minimum ($160) |
| 2 | Cloudflare Email Routing can't send; free Email Sending only reaches verified addresses | Receive-only is fine at launch; add Gmail "Send as" + SMTP relay later |
| 3 | Create flow pushes Workers | Use Pages for zero-build static sites (preset None, output `/`) |
| 4 | HTTP 522 right after adding a custom domain | Wait for "Initializing" to finish; usually minutes when the domain is on Cloudflare |
| 5 | Redirect rule warns DNS "may not be proxied" | Verify with `curl -sI`; a brand-new Pages CNAME is fine |
| 6 | "Submit to Smithery" guides are stale | Arcade acquired Smithery; hosting shut down Oct 31, 2026 |
| 7 | Manually submitting to Glama | Publish to the official registry; Glama imports hourly; claim later |
| 8 | Agents call MCP tools without required args | Lead descriptions with when-to-use + example call; helpful error messages |
| 9 | GitHub rejects pushes with a private email | Set `user.email` to your noreply address first |

---

## 13. Try it yourself

**Connect the MCP server** (free, read-only, no key):

```bash
claude mcp add --transport http frontierbuilder https://mcp.frontierbuilder.ai/mcp
```

Then ask your agent: *"Use frontierbuilder to check whether OpenQodex is worth adopting."*

- Registry name: `io.github.robortdog/frontierbuilder-radar`
- Raw data: [frontierbuilder.ai/data/radar.json](https://frontierbuilder.ai/data/radar.json)
- For LLMs: [frontierbuilder.ai/llms.txt](https://frontierbuilder.ai/llms.txt)
- Source: [github.com/robortdog/frontierbuilder-site](https://github.com/robortdog/frontierbuilder-site) · [github.com/robortdog/frontierbuilder-mcp](https://github.com/robortdog/frontierbuilder-mcp)

**Found an AI tool that burned you?** [Submit it to the radar](https://github.com/robortdog/frontierbuilder-site/issues/new?template=submit-tool.yml) or email hi@frontierbuilder.ai. Follow [@fbuilder_ai](https://x.com/fbuilder_ai) for the next field test.

---

*Facts in this post were checked against my own deploy logs and terminal output on 2026-12-19/20. Cloudflare and MCP-directory details change quickly; if something here is out of date, tell me and I'll update it.*
