---
title: "A $7k/Month AI Tool Is Selling for $40k. I Rebuilt Its Core with Claude in 45 Minutes"
slug: blort-ai-teardown
date: 2026-12-20
type: teardown
series: "Revenue Teardowns #001"
time_spent: "~45 minutes of agent build time (Claude Code), plus an evening of research"
real_cost: "$0 (local CPU, no API keys, no cloud services)"
key_pitfall: "The AI wrote code for an old library API: the mcp Python SDK 2.x renamed FastMCP, and most tutorials and training data still use 1.x."
data_collected: "2026-12-20"
status: published
---

# A $7k/Month AI Tool Is Selling for $40k. I Rebuilt Its Core with Claude in 45 Minutes

> **TL;DR** — Blort AI turns short-form videos into something an LLM can read, then writes new scripts in your voice. On TrustMRR, where revenue is verified through Stripe, it shows **$309,972 in all-time revenue, $6,908 MRR and 175 active subscriptions**, and it is **for sale for $40,000 (0.5× revenue)**. My own math says revenue has likely passed its peak, and the **Meta Ad Library shows 0 ads** for it, so its users came from content and affiliates, not paid ads. Then I had Claude Code rebuild the core loop (transcript, keyframes, structure breakdown) as a local MCP server: **about 45 minutes, $0, ~450 lines of Python**. The AI layer took 45 minutes. The data and product layer, which is where Blort's value is, wasn't rebuilt at all.

![A $7k/month AI tool selling for $40k; I rebuilt its core with Claude in 45 minutes](images/cover.png)

*Data collected 2026-12-20. Revenue figures are from [TrustMRR](https://trustmrr.com/startup/blort-ai) (verified through the Stripe API). Anything marked "my estimate" is my own arithmetic.*

---

## Contents

1. The product: what Blort AI is
2. The books: what the numbers say
3. The rebuild: Claude Code, 45 minutes
4. What this means if you build AI products
5. Try it yourself
6. How it makes money

---

## 1. The product: what Blort AI is

Anyone who makes short videos knows this routine: you see a video blow up, you pause it, scrub back, write down what it said in the first three seconds, and work out how to do your own version.

Someone turned that routine into a product, made $310k with it in under two years, and is now selling it for $40k.

### In one line

Blort's tagline is "Your content brain, trained on what works."

In plain terms: **drop in your videos and your competitors' videos, and AI works out why they took off, then writes new scripts that sound like you.**

### The problem it solves

LLMs are good at writing scripts, but they **can't watch a video**. Paste an Instagram Reel link into ChatGPT and it can't open it, let alone tell you what happens in the first three seconds.

So creators used to do it by hand: copy the video's words out line by line and paste them into the AI. Blort automates that step. **It downloads the video, transcribes it, analyses the visuals, and feeds all of it to the AI as context.**

### Features

From Blort's website ([getblort.com](https://getblort.com)) and its TrustMRR listing:

- **Infinite canvas**: pin videos like sticky notes, group them by hook type or video format, add notes next to them.
- **One-click outliers**: enter an account and it pulls that account's 10 highest-performing "outlier" videos onto the canvas.
- **Multiple models**: switch between Claude, GPT and Gemini on the same canvas without losing context.
- **Brand guidelines**: upload your tone and style docs so the scripts sound like you.
- **Chrome extension**: save a good video to your canvas in one click while scrolling Instagram.
- **MCP + API**: paste a Reels link inside Claude or ChatGPT and get the transcript, hook and stats.
- **Team collaboration**: several people editing one canvas in real time, in 6 languages.

A case study on the site says one creator **cut editing time per video from an hour to 5–15 minutes**.

### Pricing

| Plan | Price | Credits | Main difference |
|---|---|---|---|
| Creator | $299/year (about $25/month) | 8,000/month | Core features |
| Creator Pro (marked "most popular") | $399/year (about $33/month) | 16,000/month | Adds MCP and priority support |
| Business | $4,380/year (about $365/month) | 24,000/month | 5 team seats |

Every plan has a **7-day trial for $1**.

### Who uses it

The self-reported audience on TrustMRR: **content creators and personal brands with 3k to 500k followers**. B2C, about 10,000 users in total, and the average subscription pays about $40 a month.

The team is 2–5 people, **bootstrapped**, launched in January 2025. The stack is about as standard as it gets: Next.js + PostgreSQL + Redis, deployed on Vercel / AWS / Google Cloud, with models from OpenAI and Anthropic.

---

## 2. The books: what the numbers say

### The headline numbers

TrustMRR is a marketplace for buying and selling small internet businesses. What sets it apart: **revenue is pulled straight from the Stripe API**, not from screenshots.

Blort's page shows:

- All-time revenue: **$309,972**
- Current monthly recurring revenue (MRR): **$6,908**
- Active subscriptions: **175**
- Last 30 days: about $7,000 (the page shows $7,045 in its title and $6,868 elsewhere), **up 27%** on the previous 30 days

On those numbers alone, this is the classic indie-hacker success story: two people, no funding, $7k a month.

### Finding 1: it's a fire sale

The same page says **the business is for sale, asking $40,000, or 0.5× revenue**. 754 people have viewed the listing and 6 buyers are interested.

The founder's note, paraphrased:

> I'm selling because I'm burned out, not because the product isn't working. 151 paying subscribers, about 5 hours a week of maintenance, 10,000+ past signups you can win back, and prices have never been raised. Priced at 0.5× for a quick sale.

At the current MRR, annual revenue is about $83k. At a $40k asking price, **less than six months of revenue buys the whole company**. Small SaaS businesses usually trade at a few times annual profit, so this is clearly a discount sale.

### Finding 2: revenue has probably peaked (my estimate)

- January 2025 to now is about 23 months. $310k over that span → **about $13,500 a month on average**.
- Today's MRR is $6,900 → **roughly half that average**.

So it has had much better months than this one. The recent "+27%" looks more like a bounce off a low than steady growth.

(This is my estimate from two public numbers. The TrustMRR page doesn't show the full revenue history.)

### Finding 3: it isn't running Meta ads

When people see "thousands of dollars a month", the first question is usually: did they just buy the growth with ads?

I checked the **[Meta Ad Library](https://www.facebook.com/ads/library/)**, where every Facebook and Instagram ad is public (all regions, all ad types):

- Exact search for "getblort": **0 results**
- Exact search for "Blort AI": **0 results**

That matches the acquisition channels Blort reports: **organic Instagram, affiliates, influencers, content marketing and email**.

In other words, its users were **earned with content and revenue share, not bought**. (I haven't checked Google ads or website traffic sources; this only covers Meta.)

### One number that doesn't match

The page says 175 active subscriptions. The founder's note says 151 paying subscribers. That's a gap of 24. The most likely explanation is that those 24 are still in the $1 trial and haven't converted yet. (That's a guess.)

### Putting it together

Put those findings side by side and the story changes.

**This isn't a "passive $7k a month" story. It's a "building it worked, keeping it growing wore me out" story.** Two people took it to $310k on content and affiliates, then growth slowed, the founder burned out, and they're exiting at half a year's revenue.

---

## 3. The rebuild: Claude Code, 45 minutes

### What I rebuilt

Under all the features, Blort's core loop is four steps:

1. Get the video
2. Turn it into text, with timestamps
3. Look at the visuals (grab keyframes, read the text on screen)
4. Hand all of that to an AI to break down the structure and write a new script

### The three tools it built

It's a local MCP server with three tools:

- **`transcribe_video`**: a timestamped transcript, made locally with the open-source Whisper model.
- **`keyframes`**: screenshots taken with ffmpeg at fixed intervals and at every scene cut.
- **`teardown`**: a full breakdown report of the whole video in one call: hook, beats, on-screen text, call to action, pacing.

### The test: tearing down our own video

To stay clear of anyone else's copyright, I used our own video: the 84-second clip we made for [Field Test #003, the MCP audit](/field-tests/003-mcp-audit/). The narration is in Mandarin.

It correctly pulled out:

- **The hook**: 一个 MCP 还没干活，就先吃掉 244 万 token。("Before an MCP server does any work, it eats 2.44 million tokens.")
- 7 scene cuts, each landing exactly on a sentence boundary in the narration
- The big on-screen text and the subtitles

It also **caught a bug we had missed ourselves**. The last frame of the video says 我拿脚本帮你测 🔍 ("I'll test it for you with a script 🔍"), but the font had no glyph for the magnifying-glass emoji, so it rendered as an empty box. The OCR read it as 测口: the box came back as 口, a Chinese character that is literally a square.

### Time and cost

| Item | Number |
|---|---|
| Core build time | **about 45 minutes** |
| Cost | **$0** (no API key, no cloud services, everything on a local CPU) |
| Code | about 450 lines of Python |
| Tearing down the 84-second video | about 2.3 minutes (about 1 minute with on-screen text reading turned off) |
| Speech recognition error rate | about 4.9% with the small model, about 3.6% with the large one (character error rate; Whisper `small` vs `large-v3-turbo`) |

### Where it got stuck: traps the AI walked into

45 minutes sounds smooth, but it hit several traps along the way. If you build with AI coding agents, these are worth knowing:

1. **The AI remembers old versions of libraries.** The MCP Python SDK renamed things in 2.x, and nearly every tutorial, and most of the model's training data, still shows the old API. The first version the AI wrote crashed on import. It only got it right after **reading the source code of the installed package**.
2. **Dependencies fight each other.** An audio-decoding library that the speech-recognition library depends on had just shipped a new version that removed a parameter, so the first run crashed. The fix was to skip that library and decode the audio with ffmpeg directly.
3. **"Standard" settings may not fit your footage.** The scene-cut threshold everyone online uses is 0.3. Our video changes slides with soft transitions, so at 0.3 it found zero cuts. At 0.1 it found the right ones.

### What I didn't rebuild (this is the point)

| Blort feature | Rebuilt? |
|---|---|
| Video to text | ✅ |
| Visual analysis | ✅ (done differently: Claude looks at the frames) |
| Hook / structure / pacing breakdown | ✅ |
| AI writes new scripts | ✅ (Claude does this part) |
| Paste a TikTok / Reels / YouTube link to import it | ❌ deliberately not built (platform terms don't allow bulk scraping) |
| Library of viral videos | ❌ |
| Account tracking / social search / ads research | ❌ |
| Team collaboration, Chrome extension, hosted canvas | ❌ |

**What 45 minutes can rebuild is the AI layer. What it can't rebuild is the data and product layer**: how you legally and reliably get other people's videos, how you keep a library of viral videos fresh, and how you get 10,000 creators to pay $40 a month.

And that's exactly the part of Blort that is worth money, and the part that wears people out.

---

## 4. What this means if you build AI products

**1. An "AI feature" is no longer a moat.**
An AI agent rebuilt Blort's core capability in 45 minutes for $0. If your product is a thin wrapper around a model, someone can rebuild yours in 45 minutes too.

**2. The real moat is data, distribution and persistence.**
Blort got to $310k in under two years on content, affiliates and looking after 10,000 users, not on technology. It ran no Meta ads, which shows that route works. It also shows how draining it is: draining enough that the founder is selling at half a year's revenue.

**3. Building something similar? Work out where your data comes from first.**
For a video analysis tool, the hard part isn't the analysis. It's getting the videos legally. Before you build, ask: what is my data source, and could a platform shut it off tomorrow?

**4. For creators: you can have a "mini Blort" for free.**
If you only need to analyse your own videos or videos you're licensed to use, the open-source MCP server below is already enough.

---

## 5. Try it yourself

The code and the full replication log are in the [`teardown/` folder of github.com/robortdog/frontierbuilder-mcp (branch `teardown-mvp`)](https://github.com/robortdog/frontierbuilder-mcp/tree/teardown-mvp/teardown):

- [`README.md`](https://github.com/robortdog/frontierbuilder-mcp/blob/teardown-mvp/teardown/README.md): install, tools, and how to connect it to Claude Code
- [`REPLICATION_LOG.md`](https://github.com/robortdog/frontierbuilder-mcp/blob/teardown-mvp/teardown/REPLICATION_LOG.md): time per step, packages and versions, the ASR benchmark, and everything that broke
- [`examples/video-003/`](https://github.com/robortdog/frontierbuilder-mcp/tree/teardown-mvp/teardown/examples/video-003): the actual output for our 84-second video, plus the analysis Claude wrote from it

You need Python 3.10+ and ffmpeg on your PATH:

```bash
git clone -b teardown-mvp https://github.com/robortdog/frontierbuilder-mcp
cd frontierbuilder-mcp/teardown
python -m venv .venv
.venv/bin/pip install -e .     # Windows: .venv/Scripts/pip install -e .

# Connect it to Claude Code (use the absolute path to the venv's python)
claude mcp add teardown -- "$PWD/.venv/bin/python" -m teardown_mcp.server
```

Then ask Claude something like: *"Run teardown on ~/videos/my-reel.mp4. Explain why the hook works and write three new 60-second scripts with the same beat structure."*

**Use it only on videos you own or are licensed to use.** The server reads local files only and has no downloader for TikTok, Instagram, YouTube or any other platform.

---

## 6. How it makes money

*Every Revenue Teardown ends with the same four parts: pricing, funnel, traffic source, and what you could copy.*

### Pricing

| Plan | Annual price | Per month | Credits | What the upgrade buys |
|---|---|---|---|---|
| Creator | $299 | about $25 | 8,000/month | Core features |
| Creator Pro ("most popular") | $399 | about $33 | 16,000/month | MCP and priority support |
| Business | $4,380 | about $365 | 24,000/month | 5 team seats |

Prices are the annual plans shown on getblort.com. Usage is metered in credits, so the heaviest users can't run up unlimited AI costs on a flat fee. The average subscription pays **about $40 a month** (TrustMRR), and the founder says prices **have never been raised**.

### Funnel

Every plan starts with **a 7-day trial for $1**, so a card is on file from day one.

| Stage | Number | Source |
|---|---|---|
| Users / past signups | about 10,000 ("10,000+ past signups") | TrustMRR listing, founder's note |
| Active subscriptions | 175 | TrustMRR (Stripe) |
| Paying subscribers | 151 | founder's note |
| MRR | $6,908 | TrustMRR (Stripe) |

From roughly 10,000 signups to 151 paying subscribers is **about 1.5%** (my estimate; the 10,000 is a round number). The gap between 175 active and 151 paying is most likely people still in the $1 trial (also a guess). The founder is pitching the 10,000+ past signups as a win-back list for the next owner.

### Traffic source

- **Self-reported channels:** organic Instagram, affiliates, influencers, content marketing, email.
- **Paid social:** 0 ads in the Meta Ad Library for "getblort" or "Blort AI".
- **Search:** Ahrefs domain rating 27/100 (TrustMRR listing), so SEO is modest.
- **Not checked:** Google ads, website traffic sources.

The customers are creators, and creators are also the channel: affiliates and influencers come from the same audience the product sells to.

### What you could copy

- **A $1 trial instead of a free plan.** It costs the user almost nothing but filters out people who would never pay, and the card is already on file.
- **Annual plans metered in credits.** Cash up front, and a ceiling on model costs per user.
- **Make MCP the upgrade.** The tier marked "most popular" is the one that adds MCP, sold to people who already work inside Claude or ChatGPT.
- **Distribution through your own customers.** Affiliates and influencers drawn from the audience you sell to, instead of paid ads.
- **What not to copy:** growth that depends on the founder's own energy. Content, affiliates and influencers all need constant work; they got Blort to $309,972, and the founder says burnout is why it is for sale.

---

## The bottom line

A product making $7k a month. Its core rebuilt in 45 minutes. The whole company on sale for $40k.

Put those three numbers together and you get a fair picture of small AI products in 2026: **building them keeps getting easier, keeping them alive keeps getting harder.**

Would you pay $40k for Blort? And if you owned it, how would you get it growing again? Tell me on [X @fbuilder_ai](https://x.com/fbuilder_ai) or at hi@frontierbuilder.ai.

---

*Data collected 2026-12-20. Revenue, subscriptions, listing price and the founder's note are from Blort AI's [TrustMRR listing](https://trustmrr.com/startup/blort-ai) (Stripe-verified); features and pricing are from [getblort.com](https://getblort.com); the ad check used the [Meta Ad Library](https://www.facebook.com/ads/library/) (all regions, all ads). The peak-revenue estimate and the trial explanation for the 175 vs 151 gap are my own inferences. Conversion rates are my own arithmetic. Rebuild timings and error rates are from the [replication log](https://github.com/robortdog/frontierbuilder-mcp/blob/teardown-mvp/teardown/REPLICATION_LOG.md).*
