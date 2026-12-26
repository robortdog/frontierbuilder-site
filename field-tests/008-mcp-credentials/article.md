---
title: "How Do MCP Servers Ask for Your Keys? 1,001 Remote Servers, 106,893 Registry Entries"
slug: mcp-credentials
date: 2026-12-26
type: field-test
time_spent: "1 working session: rules + 4 resumable fetchers + offline classifier (about 35 minutes of network time: registry 10 min, auth probe 3 min, READMEs 20 min)"
real_cost: "No model calls. Network only: 1,069 registry pages, 411 no-credential MCP probes (+ /.well-known GETs), ~2,000 raw.githubusercontent.com requests."
key_pitfall: "Almost nobody says what a key can do. 87% of registry entries that ask for a secret never state its scope, and payment-related servers ask for a full-access secret three times as often as the rest (25.1% vs 8.6%)."
sample: "S: the 1,001 remote servers of the 2026-12-19 MCP Registry audit (Field Test #003), re-probed without credentials on 2026-12-26. P: a fixed-seed sample of 500 of the 12,817 package (stdio) servers that declare a secret. R: metadata of all 106,893 latest registry entries."
harness: "frontierbuilder-mcp repo, field-tests/008-mcp-credentials/ (draft PR #6)"
status: published
---

# How Do MCP Servers Ask for Your Keys? 1,001 Remote Servers, 106,893 Registry Entries

> **TL;DR** — Starting **11 January 2027**, Stripe's MCP server "will no longer accept full-access secret keys or
> non-agent restricted API keys" (docs.stripe.com/mcp). Users have to switch to OAuth or an "agent API key". I checked how the rest of the
> public MCP ecosystem asks for credentials, using the registry and the 1,000-server sample from Field Test #003.
>
> - **Half of remote servers want a credential, and OAuth is now the most common way.** Of 1,001 remote servers,
>   **503 (50.2%)** need one: OAuth **294 (29.4%)**, a static secret declared in the registry **157 (15.7%)**, a
>   credential the *model* passes as a tool argument **44 (4.4%)**, undeclared **8**. **436 (43.6%)** need nothing to
>   connect. **62 (6.2%)** were unclassifiable.
> - **Almost no key says what it can do.** Of **25,648** registry entries that ask for a secret, **87.0%** never state
>   its scope. **8.6%** ask for a full-access secret (secret key, password, personal access token, private key).
>   Only **4.3%** ask for a scoped, restricted, read-only or agent key. The 1,001-server sample (91.1% unstated, 4.5%
>   scoped) and the 500 package servers (80.4%, 4.6%) look the same.
> - **The more money a server touches, the more power its key carries.** Among registry entries about payments,
>   billing, wallets or crypto that ask for a secret, **25.1%** want a full-access one, three times the overall
>   rate. **599 entries ask for a raw crypto wallet private key, mnemonic or seed**, 593 of them as an env var.
> - **Docs put keys in plain config JSON.** That's 67.3% of package-server READMEs and 45.2% of remote-server READMEs. An OS keychain or secrets manager comes up in
>   **5.5%** and **1.7%**.
> - **Agent-specific limits are rare.** A real spending, per-call or per-key cap is documented by **11 of 1,001**
>   remote servers (1.1%) and **14 of 500** package servers (2.8%). Of the 21 sample servers whose tools move or
>   request money, **3** document one.
> - **No leaked live keys** turned up in 860 READMEs or in the registry metadata.

---

## Contents

1. The scorecard
2. Stripe before and after
3. How servers ask: OAuth, static keys, tool arguments
4. What kind of key: full, scoped, or "an API key"
5. Servers that can move money or change data
6. Where the docs tell you to put the secret
7. Scoped keys and spending limits: who already does it
8. Nine named examples
9. What this means for MCP authors and agent builders
10. Honest limits
11. Method
12. Reproduce it

---

## 1. The scorecard

| | |
|---|---|
| **Populations** | S: 1,001 remote servers (2026-12-19 sample). P: 500 random package servers that declare a secret (of 12,817). R: 106,893 latest registry entries (2026-12-26). |
| **S needs a credential** | **503 (50.2%)**: OAuth 294 · static secret 157 · tool argument 44 · undeclared 8 |
| **S needs nothing to connect** | 436 (43.6%) |
| **S unclassifiable** | **62 (6.2%)**: 25 unreachable both times, 18 HTTP 404, 3 HTTP 402, 16 other errors |
| **R entries that declare a secret** | **25,648 (24.0%)** |
| **Key scope not stated (R / S / P)** | **87.0% / 91.1% / 80.4%** |
| **Full-access secret (R / S / P)** | 8.6% / 4.5% / 15.0% |
| **Scoped, restricted or agent key (R / S / P)** | **4.3% / 4.5% / 4.6%** |
| **Full-access share, payment-related R entries** | **25.1%** (540 of 2,150) |
| **Wallet private key / mnemonic / seed requested** | **599** registry entries |
| **Docs: plain config JSON (P / S)** | 67.3% / 45.2% of READMEs |
| **Docs: keychain or secrets manager (P / S)** | 5.5% / 1.7% |
| **Documented spend / per-call cap (S / P)** | 11 (1.1%) / 14 (2.8%) |
| **Leaked live secrets** | 0 |
| **Model calls** | 0 |

## 2. Stripe before and after

**After** (docs.stripe.com/mcp, read 2026-12-26):

- "Starting 11 January 2027, Stripe MCP will no longer accept full-access secret keys or non-agent restricted API
  keys." Unsupported keys "receive a `401` response with an OAuth discovery challenge."
- Two ways in. "Use OAuth for interactive MCP clients." "For autonomous clients that can't use OAuth, create an agent
  API key with only the permissions the client needs."
- On docs.stripe.com/keys, agent-tagged keys "are automatically subject to approval rules, which require a designated
  reviewer to approve sensitive actions," with defaults covering "payouts and refunds".
- The Claude Code example reads the key from an env var (`"Authorization": "Bearer ${AGENT_API_KEY}"`), and the docs
  say not to pass it on the command line.
- I found **no per-call or spending limit** for agent keys on either page. The controls are permissions and approvals.

**What the server answers today.** My no-credential probe of `https://mcp.stripe.com` got `401` with
`WWW-Authenticate: Bearer resource_metadata=".../.well-known/oauth-protected-resource"`. The metadata points to
`https://access.stripe.com/mcp`, which offers dynamic client registration and one scope, `mcp`. The fine-grained
permissions are picked on Stripe's consent screen, not in OAuth scopes. Stripe's registry entry (`com.stripe/mcp`)
declares no header at all.

**Before** (npm `@stripe/mcp` README, latest 0.3.4):

- `npx -y @stripe/mcp --api-key=YOUR_STRIPE_SECRET_KEY`: "replace `YOUR_STRIPE_SECRET_KEY` with your actual
  Stripe secret key. Alternatively, you could set the STRIPE_SECRET_KEY in your environment variables."
- The Claude Desktop example puts the key in the `args` array of `claude_desktop_config.json`.
- The README did say "Tool permissions are controlled by your Restricted API Key (RAK)".
- The package is now marked "no longer maintained and will receive no further updates, including security fixes."
  It still had **21,835 npm downloads** in the week of 2026-12-19 to 2026-12-25.

So the "before" was the pattern the rest of this report finds everywhere: one long-lived secret, pasted into a config
file. The "after" is OAuth for people and a tagged, permission-limited, approval-gated key for unattended agents.

## 3. How servers ask: OAuth, static keys, tool arguments

The 1,001 sample servers, classified by the first matching rule (rules written before the first run):

| mechanism | servers | % |
|---|---|---|
| OAuth (MCP discovery: `resource_metadata`, protected-resource or auth-server metadata) | 294 | **29.4%** |
| Static secret declared in the registry (header, URL variable, env var, argument) | 157 | 15.7% |
| Credential passed as a **tool argument** (the model sees and sends it) | 44 | 4.4% |
| Auth required, nothing declared, no OAuth discovery | 8 | 0.8% |
| No credential needed to connect and list tools | 436 | 43.6% |
| Unclassifiable | 62 | 6.2% |

- **OAuth here is mostly the full MCP flow.** 276 of the 294 (93.9%) offer dynamic client registration, so a client
  can sign in without any manual setup.
- **Many OAuth servers keep a static key as a fallback.** 85 of 294 (28.9%) also declare a static API-key header in the registry. Stripe is
  removing exactly that fallback.
- **OAuth scopes are usually coarse.** 111 OAuth servers advertise a single non-OIDC scope (often `mcp`), 65 advertise
  none, 24 only OIDC scopes (`openid`, `profile`…). 94 (32.0%) advertise two or more.
- **Tool-argument credentials are the odd case.** The pre-written rule matched 77 servers, but many were ERC-20
  `token` addresses, pagination tokens or Wi-Fi passwords. A hand review of all 120 matching parameters left 44 that
  really take a credential as an argument. 23 of those 44 come from one publisher (`api.mcp.ai/*`, an
  `authenticate(token)` tool).

Across the whole registry, **24.0%** of entries (25,648 of 106,893) declare a credential input: 13,747 as a remote
header, 12,798 as a package env var, 198 as a URL variable, 41 as a CLI argument. 95 put a secret placeholder in the
URL itself. 778 of 32,141 credential-named inputs (2.4%) aren't flagged `isSecret`, so a client may show them in plain
text.

## 4. What kind of key: full, scoped, or "an API key"

For every declared secret, the classifier reads its name, description and placeholder plus the server description.
A server counts as "scoped" if its text says restricted, scoped, read-only, least-privilege, fine-grained, `rk_` or
agent key. It counts as "full-access" if the text names an account-level secret: `sk_live`/`sk_test`, "secret key",
service role, admin or master key, password, personal access token, private key, mnemonic. Anything else is
"scope not stated".

| | S (157) | P (500) | R (25,648) |
|---|---|---|---|
| scope not stated | 143 (91.1%) | 402 (80.4%) | 22,326 (87.0%) |
| full-access | 7 (4.5%) | 75 (15.0%) | 2,209 (8.6%) |
| scoped / restricted / agent key | 7 (4.5%) | 23 (4.6%) | 1,113 (4.3%) |

- **"Scope not stated" is the norm.** A typical entry says "Your X API key" or "Bearer followed by your API key".
  Some of these are harmless rate-limit keys. Others unlock a whole account. The registry entry doesn't tell you
  which.
- **Package servers ask for full-access secrets more often** (15.0% vs 4.5% for remote servers). They run on your
  machine and call the upstream API with your own credential: database passwords, GitHub PATs, service-role keys,
  wallet keys.
- **Hand spot check (15 random per class, registry-wide):** full-access 12/15 right. The 3 misses are vendors whose
  own keys copy Stripe's `sk_live_` prefix, which doesn't mean full access for their product. Scoped: 15/15.

## 5. Servers that can move money or change data

**What the sample servers' tools show.** 590 of the 1,001 servers list their tools without credentials. On those,
the money rule flagged 43 servers. I reviewed all 43 by hand:

| | servers | how you connect |
|---|---|---|
| **moves money directly** (pays, settles, transfers, changes payouts, enables off-session charges) | **10** | 5 no credential to connect · 2 tool-argument credential · 2 scoped key · 1 unscoped key |
| **prepares a payment** (checkout link, invoice, unsigned transaction a human pays or signs) | 11 | 9 no credential · 2 unscoped key |
| false positive (calculators, read-only checks, "trademark", "transfer a channel") | 22 | |

Across all write rules (money, messaging, database write, repo write, delete), **107** of the 590 servers (18.1%)
have at least one such tool. **69 of them need no credential to connect.**

"No credential to connect" doesn't mean an anonymous caller can spend money. In these servers the authority comes
at call time. It might be a signed wallet transaction, an x402 payment, a Stripe shared payment token in the
arguments, or a click on an approval link. The credential has moved from the config file into the conversation.

**What the whole registry says (description rule only).** 9,405 entries (8.8%) describe payments, billing, wallets
or crypto. 2,150 of them declare a secret, and **540 (25.1%) of those ask for a full-access one**, against 8.6% for
all entries. Scoped keys stay at 4.7%. Most of the gap is crypto: **599** entries ask for a wallet private key,
mnemonic or seed. In the 500-package sample, 19 of the 43 payment-related servers (44%) want a full-access secret,
mostly `*_PRIVATE_KEY`.

## 6. Where the docs tell you to put the secret

I fetched the GitHub README of every server that had one, then labelled where it tells you to put the key. A README
can get several labels.

| placement | S: 241 READMEs of credentialed servers | P: 434 READMEs |
|---|---|---|
| plain config JSON (`"env": {…}` or `"headers": {…}` holding the key) | 109 (45.2%) | **292 (67.3%)** |
| OAuth / browser sign-in | 107 (44.4%) | 101 (23.3%) |
| `.env` file or `export KEY=` | 29 (12.0%) | 97 (22.4%) |
| CLI flag (`--api-key`, `--header "Authorization: …"`) | 35 (14.5%) | 36 (8.3%) |
| config references an env var (`${VAR}`, `bearer_token_env_var`) | 15 (6.2%) | 22 (5.1%) |
| key in a URL query string | 7 (2.9%) | 7 (1.6%) |
| OS keychain, credential manager or secrets manager | **4 (1.7%)** | **24 (5.5%)** |
| no placement rule matched | 43 (17.8%) | 52 (12.0%) |

The default is to paste the literal key into a JSON file. That file usually sits in your home directory, often in a
dotfiles repo, and any local process can read it. Referencing an env var, as Stripe's new docs do, is still rare
(5–6%). Keychain storage is rarer still.

Coverage: only 241 of the 503 credentialed sample servers (47.9%) have a findable GitHub README. The rest list no
repository in the registry, or the repository has no README. For package servers the figure is 434 of 500 (86.8%).

## 7. Scoped keys and spending limits: who already does it

| | S (1,001) | P (500) |
|---|---|---|
| docs or registry mention scoped, restricted, read-only or agent keys | 26 (2.6%) | 32 (6.4%) |
| a real limit on what an agent, key or call can spend (hand-reviewed) | **11 (1.1%)** | **14 (2.8%)** |

The spend-limit rule matched 28 and 29 servers. Hand review removed rate limits, input-size caps, enterprise upsell
lines ("Need governance, budget limits…"), and one README that says the opposite: "There's no built-in spending
limit; the wallet's balance IS the limit." Of the 21 sample servers whose tools move or request money, **3** (Writ,
ohmyhost, TaScan) document a limit.

## 8. Nine named examples (public registry entries, tool descriptions and READMEs)

1. **Stripe (`com.stripe/mcp`).** Before: `--api-key=YOUR_STRIPE_SECRET_KEY` in the config's `args`. After: OAuth
   or an agent API key with only the permissions it needs, approvals for payouts and refunds, and from 11 January
   2027 a `401` for anything else. Today it advertises one OAuth scope, `mcp`.
2. **Writ (`app.usewrit/writ-cloud`).** `writ_payment` "Pays on a site with one of the user's cards; card numbers
   never reach this conversation." The request carries `max_amount`, and the user approves at an `open_url`. This is
   the closest thing in the sample to a per-call cap.
3. **Vermarco (`com.vermarco/marketplace`).** `bulk_purchase` "can charge a wallet or saved card for up to 100
   eligible standard listings ($500 maximum)." A seller can link an existing `vm_live_` key through a **tool
   argument**.
4. **MAPL Tours (`com.mapltoursdr/booking`).** `book_and_pay_transfer` pays "with a Stripe shared payment token
   (spt_...) the traveller approved". The description warns that it "CHARGES the traveller". The payment credential is a
   single-purpose token passed in the call. The server needs no key to connect.
5. **GreenlandAI (`ai.greenlandai/greenlandai`).** `wallet_transfer`, "(wallet:transfer scope). An agent wallet may
   send only to a registered destination; limits are live config". So it has scope, an allow-list and limits on the
   tool itself.
6. **MobileValidate (`com.mobilevalidate/mcp`).** Its README offers "an agent key (`mv_agent_…`, scoped, daily spend
   cap) or a test key (`mv_test_…`, free, never billed)". This is the same idea as Stripe's agent key, from a small
   vendor.
7. **codespar `mcp-stripe` (`io.github.codespar/mcp-stripe`).** `STRIPE_SECRET_KEY`: "Stripe secret key
   (sk_test_... for test mode, sk_live_... for live mode)". This is the full-access pattern Stripe is retiring, in a
   third-party wrapper.
8. **Alter (`io.github.AlterAIDev/stripe-mcp`)** takes "Alter agent API key (the only secret the server holds;
   never a Stripe key)". **`io.github.robinafaruqia/stripe-mcp`** "refuses to start with `sk_live_` / `rk_live_`".
   Two third-party Stripe servers already refuse live Stripe keys.
9. **Pipeworx SEO backlinks (`gateway.pipeworx.io/seo-backlinks`).** The tool parameter `_apiKey` takes "Your own
   DataForSEO key = base64("login:password")". The model handles your account login as a tool argument.

## 9. What this means for MCP authors and agent builders

- **Say what the key can do.** One line in the registry `description` ("read-only key is enough", "needs write
  access to invoices") would move a server out of the 87% that don't say. It costs nothing.
- **If your tools move money, copy the Stripe shape.** OAuth for people. For unattended agents, a separate key that
  shows up as an agent key, has only the permissions it needs, and goes through approvals. Add what Stripe doesn't
  have yet: a per-call or daily cap. Writ's `max_amount` and MobileValidate's daily cap show it can be done.
- **Don't take credentials as tool arguments unless you have to.** The model sees them, logs keep them, and prompt
  injection can redirect them. 44 sample servers do this today, 23 of them from one publisher.
- **Point docs at env vars or a keychain, not a literal string.** `"Authorization": "Bearer ${AGENT_API_KEY}"` is a
  one-line change from the pattern in 67% of package READMEs.
- **For agent builders:** if a payment server asks for a full-access key or a wallet private key, treat it as you
  would handing a stranger your card. A quarter of payment-related registry entries that ask for a secret want
  exactly that.

## 10. Honest limits

- **Regex classification, not reading.** The rules were written down before the first run, and four were too loose.
  Those are the tool-argument rule, the money-tool rule, the scoped-key/limit rules and "vault" in the keychain rule.
  I added stricter versions and hand-reviewed every hit of the noisy ones. Both counts are in `results.md`, and every
  hand label is in `manual-labels.json`. "Scope not stated" means the *text* doesn't say. Some of those keys are
  scoped in the vendor's dashboard.
- **Tools are only visible for servers that don't require auth.** OAuth and key-gated servers return 401 before
  `tools/list`, so section 5's tool-based numbers cover 590 servers and say nothing about them. The registry-wide
  numbers in section 5 come from descriptions and are broad. "Crypto" and "wallet" count as payment-related even for
  read-only analytics.
- **"No credential to connect" ≠ "anyone can act".** I never called a tool. Many of those servers ask for a payment
  signature, token or approval at call time.
- **README coverage is uneven.** Only 47.9% of credentialed remote servers have a findable GitHub README. Docs on
  vendor websites weren't read.
- **The registry is noisy.** 106,893 entries include many near-duplicate, generated listings. A few publishers
  account for a large share (for example, 23 of the 44 tool-argument servers are one publisher). R percentages
  describe the registry, not usage. Weighted by installs, the picture may differ.
- **Snapshot dates differ.** The sample is from 2026-12-19, the probe and the registry from 2026-12-26. 79 sample
  servers changed version in between, and 8 are no longer listed.
- **Leak scan is pattern-based.** It found 0 live-looking secrets in 860 READMEs and the registry metadata. It
  didn't scan source code, commit history or issues.

## 11. Method

- **Rules first.** `RULES.md` was written before the first classification run. Post-hoc changes are listed at its end.
- **Registry.** `GET /v0/servers?version=latest&limit=100`, 1,069 pages, latest non-deleted entry per name (106,893).
- **Auth probe.** For the 411 sample servers that weren't `ok` on 2026-12-19, one `initialize` POST (SSE GET for
  `sse`) **without credentials**. Then GETs of `/.well-known/oauth-protected-resource` (path-aware and root),
  `/.well-known/oauth-authorization-server` and `openid-configuration`. Never `tools/call`. 10 s timeout,
  concurrency 5, one request at a time per host, private hosts refused, User-Agent
  `frontierbuilder-mcp-audit/0.1 (+https://frontierbuilder.ai)`.
- **Tools.** Full tool lists from the 2026-12-26 drift re-scan (581 servers), tool names from 2026-12-19 for 9 more.
  Write/delete signals come from `audit/src/drift.ts` `writeSignal()`.
- **READMEs.** `raw.githubusercontent.com/{owner}/{repo}/HEAD/{subfolder}/README.md` for 1,499 targets (S, P and 6
  named Stripe examples). 860 were found. Raw text stays in the gitignored cache.
- **Package sample.** Fixed seed `20261226`, 500 of the 12,817 latest package entries that declare a secret input.
- **Stripe.** docs.stripe.com/mcp and /keys read on 2026-12-26. npm registry metadata for `@stripe/mcp`, npm
  downloads API for the weekly count.

## 12. Reproduce it

Rules, fetchers, classifier and data: [`frontierbuilder-mcp/field-tests/008-mcp-credentials/`](https://github.com/robortdog/frontierbuilder-mcp/tree/robortdog/field-test-008-mcp-credentials/field-tests/008-mcp-credentials) ([PR #6](https://github.com/robortdog/frontierbuilder-mcp/pull/6)).

```sh
node field-tests/008-mcp-credentials/fetch-registry.mjs     # resumable, ~10 min
node field-tests/008-mcp-credentials/auth-probe.mjs         # resumable, ~3 min
node field-tests/008-mcp-credentials/build-targets.mjs
node field-tests/008-mcp-credentials/fetch-readmes.mjs      # resumable, ~20 min
npx tsx field-tests/008-mcp-credentials/classify.mjs        # offline -> data/summary.json, results.md tables
node field-tests/008-mcp-credentials/extra-stats.mjs        # offline -> wallet keys, Stripe shapes
```

Every count above is in `data/summary.json` and `data/extra-stats.json`. Per-server rows are in
`data/classified-sample.csv` and `data/classified-packages.csv`. The probe results are in `data/auth-probe.jsonl`.
