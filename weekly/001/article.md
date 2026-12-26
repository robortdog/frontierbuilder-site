---
title: "AI Product Weekly #001: What You Can Actually Use From Dec 20 to 26, 2026"
slug: weekly-001
date: 2026-12-27
type: weekly
period: 2026-12-20..2026-12-26
status: draft
---

# AI Product Weekly #001: What You Can Actually Use From Dec 20 to 26, 2026

*Period: 2026-12-20 to 2026-12-26 · Published 2026-12-27 · Availability checked on official pages on 2026-12-26.*

Every week a pile of AI launches gets announced, and a lot of them aren't things you can use. Some are approved-customers-only, some are "coming soon", some only work in one cloud region. This column sorts the week by one question: **can a builder use it today, and what will trip them up?**

Each item has a one-line description with the official link, an **availability badge** checked on the official page (not on press coverage), where it works, and **one pitfall**: a price trap, region lock, quota or license catch. Where our [Pain-Point Radar](https://frontierbuilder.ai/#radar) already tracks a related problem, the item links it.

This week: 18 items. Anthropic shipped new flagship models, three open-weight models landed, and four of the strongest new models are approved-customers-only. Agents keep moving into everyday tools: to-do lists, calendars and meeting notes.

**Badge key:** `GA` = generally available: anyone eligible can sign up and use it (open weights count here) · `Public beta` = usable today without approval, but labelled beta, preview or alpha · `Approved only` = waitlist, invite, application or enterprise sales · `Announced` = not usable yet.

---

## Contents {#contents}

1. [Models](#models)
2. [Agent and dev tools](#agent-dev-tools)
3. [Products](#products)
4. [Video and media](#video-media)
5. [Worth trying this week](#worth-trying)
6. [Dropped or cut](#dropped)
7. [Sources](#sources)

---

## Models {#models}

### 1. [Claude Opus 5.6 and Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)

Anthropic's new flagship pair. Opus 5.6 is the stronger model; Sonnet 5.6 is the cheaper workhorse and is now the default model on the Free plan.

- **Availability:** `GA` All paid Claude plans, the API, Amazon Bedrock, Google Cloud and Microsoft Foundry. Free plan gets Sonnet 5.6.
- **Pitfall:** Thinking is always on (adaptive), so every call pays for thinking tokens; budget for it. Cryptography, number-theory and quantum-algorithm queries can be redirected to Opus 5.5 / Sonnet 5.5, and blocked biology requests to Opus 5, so test those topics before assuming 5.6 is the model answering them. The up-to-2x usage boost on paid plans ends January 3. API list price: Opus $4 / $20 and Sonnet $2 / $10 per million input / output tokens; Opus fast mode ($8 / $40) is on Google Cloud only for now.
- **Maker / date:** Anthropic · 2026-12-21

### 2. [Voxtral 3.1 audio family](https://docs.mistral.ai/resources/release-notes/2026-12-21-voxtral-3-1-audio-family)

Four audio models: three speech-to-text (batch and sub-500 ms realtime streaming, up to 54 languages) and one text-to-speech model with 43 preset voices and voice cloning.

- **Availability:** `Public beta` Labelled "Public Preview" on the Mistral API and AI Studio. No region limits stated.
- **Pitfall:** Realtime transcription costs more than twice batch ($0.008/min vs $0.0035/min for Mini), so don't stream audio you could upload afterwards. Preview models can change before GA; pin the model ID.
- **Maker / date:** Mistral · 2026-12-21

### 3. [Kimi K3.2 Flash](https://www.kimi.ai/blog/kimi-k3-2-flash)

Moonshot's first "Flash" model: smaller, faster and cheaper than K3.1 Pro, with a 1M-token context window and image and video input.

- **Availability:** `GA in Kimi apps` `Announced: API and weights` Rolling out in Kimi.ai, the Kimi app, Kimi Work and Kimi Code. The API is "available soon"; open weights "shortly".
- **Pitfall:** You can't build on it yet: no API and no weights at launch. The announced API price is $0.30 in / $1.20 out per million tokens. Moonshot's own notes say it can wander into files outside the task scope, so sandbox it in coding agents.
- **Maker / date:** Moonshot AI · 2026-12-22

### 4. [GLM-5.4](https://huggingface.co/zai-org/GLM-5.4)

Z.ai's first flagship on its Loop Transformer architecture, a 754B-parameter model with multimodal input. Weights are on Hugging Face.

- **Availability:** `Open weights` Weights on Hugging Face; hosted access through the Z.ai API Platform.
- **Pitfall:** The model card lists the license only as "other"; read the license file before shipping it commercially. At 754B parameters, self-hosting is a multi-GPU-node job, so most builders will end up on the hosted API.
- **Maker / date:** Z.ai · 2026-12-23

### 5. [Ling-3.3-flash](https://huggingface.co/inclusionAI/Ling-3.3-flash)

A natively multimodal mixture-of-experts model (560B total, 25B active per token) with text, image and video input and a 1M-token context.

- **Availability:** `Open weights (MIT)` Weights on Hugging Face under MIT. No hosted inference provider on the model page.
- **Pitfall:** "Flash" does not mean small: the reference setup is 8x 141GB-class GPUs (H200/B200), and there is no hosted API to try it on first.
- **Maker / date:** inclusionAI (Ant Group) · 2026-12-25

### 6. [Hy4.1 flash](https://github.com/Tencent-Hunyuan/Hy4.1-flash)

Tencent's most cost-focused Hy model: 220B total / 12B active parameters, text and image input, 1M-token context, tuned for office work, front-end code and computer use (vendor-reported 74.9% on OSWorld 2.1).

- **Availability:** `Open weights` Weights on Hugging Face, ModelScope and AtomGit, plus an INT4 variant. Computer use ships in Tencent's WorkBuddy.
- **Pitfall:** Custom Tencent Hy License, not Apache/MIT. Hugging Face Transformers support isn't merged yet; the README has you install from a pull request.
- **Maker / date:** Tencent Hunyuan · 2026-12-24

### 7. [Gated this week: four models you can't just sign up for](https://openai.com/index/voyager/)

[GPT-Ada via OpenAI Voyager](https://openai.com/index/voyager/) (experimental model for software, 3D worlds and games), [GPT-6.2 Cyber](https://openai.com/index/introducing-gpt-6-2-cyber/) (find, patch and re-test vulnerabilities), [Gemini Helium for cyber](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/) (high-volume defensive security) and [Reflection Beam 2.0 Base](https://reflection.ai/blog/beam2-base-access) (839B base weights for in-house post-training).

- **Availability:** `Approved only` `Beam 2.0: Announced` GPT-Ada: small partner group, "register your interest". GPT-6.2 Cyber: select Daybreak customers, including via Bedrock. Gemini Helium for cyber: approved Fairwind accounts, Gemini platform API only, locations global and us. Beam 2.0 Base: weights for approved partners after Beam 2.0 launches early 2027.
- **Pitfall:** Don't put any of these on a roadmap. Helium for cyber also forces 30-day abuse-monitoring logs that customer-managed keys don't cover, and Beam 2.0 Base is under a proprietary license despite the "open-weight" wording.
- **Maker / date:** OpenAI, Google, Reflection · 2026-12-21 to 2026-12-24

## Agent and dev tools {#agent-dev-tools}

### 8. [Things MCP (Things 3.26)](https://culturedcode.com/things/blog/2026/12/hi-there-mcp/)

The Things to-do app now ships two MCP servers: a local one on the Mac and a cloud one that ChatGPT, Claude and Grok can use from iPhone, iPad and the web.

- **Availability:** `Public beta` All Things users. Local server needs Things for Mac 3.26; cloud server supports only ChatGPT, Claude and Grok. Setup guide: [culturedcode.com/things/help/mcp](https://culturedcode.com/things/help/mcp/).
- **Pitfall:** The two servers have opposite powers: the local one can read all your Things data, the cloud one can only add and edit, never read. Turning on the cloud server means every device must run 3.26, because older versions stop syncing.
- **Radar:** [Plumbline Security (491-MCP audit)](https://frontierbuilder.ai/#radar): 17 of 491 MCP servers contradicted their own safety annotations at runtime, so check what a server actually does, not what it claims.
- **Maker / date:** Cultured Code · 2026-12-22

### 9. [Claude Projects can message each other](https://claude.com/changelog/projects-can-message-each-other)

One Claude Project can now send messages to your other Projects, so a research project can hand results to a writing project without you copy-pasting.

- **Availability:** `Public beta` Pro, Max and Ultra plans in the Claude apps.
- **Pitfall:** The first contact asks "Allow once" or "Always allow". "Always" turns any untrusted text one project reads into input for another, so prefer "once" and switch it off in project settings where you don't need it. Anthropic says the feature may change during the beta.
- **Radar:** [Orca (stablyai/orca)](https://frontierbuilder.ai/#radar): agent bots that read untrusted text with full permissions by default are a prompt-injection path; same lesson here.
- **Maker / date:** Anthropic · 2026-12-22

### 10. [Raycast Agents](https://www.raycast.com/blog/introducing-raycast-agents)

A separate Mac app for coding and longer AI tasks: point it at a repo, it works in its own git worktree and shows you the diff to review. It uses your own Claude or ChatGPT subscription or API key.

- **Availability:** `GA (Mac, individuals)` `Teams: early access` macOS only; free for individual use. iOS is a TestFlight beta, Windows and cloud agents are "coming soon".
- **Pitfall:** The launch line says "Claude Code and Codex in one app", but the FAQ says it runs Claude and ChatGPT models and imports Claude Code and Codex projects and threads; it doesn't run those CLIs. Your plan's usage limits still apply, and team features will be paid later.
- **Maker / date:** Raycast · 2026-12-17 (top 10 on Product Hunt this week)

### 11. [Morgen MCP](https://www.morgen.so/mcp)

A remote MCP server (mcp.morgen.so) that lets Claude, ChatGPT, Cursor or Claude Code plan your day, move calendar events and manage tasks in Morgen.

- **Availability:** `Live (no status label)` Any Morgen account; listed in Claude's connector directory and ChatGPT's app directory. No region limits stated.
- **Pitfall:** "Free" is a 14-day trial. After it ends, the AI app can still connect but can't read or change anything until you pay. Tasks synced from Todoist, Notion, ClickUp or Linear are read-only.
- **Radar:** [Plumbline Security (491-MCP audit)](https://frontierbuilder.ai/#radar): review what a calendar server can write before you let an agent move meetings.
- **Maker / date:** Morgen · Product Hunt top 10, week of 2026-12-20

### 12. [Pi Roam](https://pi.dev/roam)

An open-source, multi-user space for building and running agents with the Pi harness. Run it as a desktop app, or self-host the server and reach it from any browser.

- **Availability:** `Open alpha` Open source; macOS desktop download on the page. Self-hosted server works from laptop, phone or any browser.
- **Pitfall:** Earendil calls it an alpha and says to expect changes. Remote access needs your own tunnel or Earendil's optional paid Radius service; the open-source part is free, the convenience isn't.
- **Maker / date:** Earendil · 2026-12-21

## Products {#products}

### 13. [Claude 3D Builds](https://claude.com/changelog/design-3d-parts-in-claude)

Describe an object (or start from a photo, sketch or CAD file) and Claude designs a 3D model you can refine, stress-test and export as STL, 3MF or STEP.

- **Availability:** `Public beta` Pro, Max and Ultra plans, on web, desktop, iOS and Android.
- **Pitfall:** Anthropic calls the stress-test result "an early estimate". Anything that holds weight or affects safety still needs a real-world test before you print and use it.
- **Maker / date:** Anthropic · 2026-12-21

### 14. [Proton Translate](https://proton.me/blog/proton-translate)

A privacy-focused AI translator for text, images and documents in 75 languages, with layout-preserving document translation, a slower "careful" mode and a developer API.

- **Availability:** `GA (web)` Web only for now, free without an account. Processing runs on Proton's Lumo infrastructure in Switzerland and Europe.
- **Pitfall:** Per-request caps: 2,000 characters without an account, 5,000 on a free account, 10,000 on paid. The API is not free: 1 million characters costs $5 in Lumo API credits. The "preferred over Google Translate" claim is Proton's own blind test.
- **Maker / date:** Proton · 2026-12-21

### 15. [ChatGPT dot follows your meetings](https://help.openai.com/en/articles/6825453)

ChatGPT's desktop "dot" can transcribe a meeting from your computer's audio (it doesn't join as a participant), then hand you notes and action items saved in ChatGPT Space.

- **Availability:** `GA, staged rollout` Eligible ChatGPT Business and Enterprise users, macOS desktop app only.
- **Pitfall:** Not on Plus or Pro and not on Windows. On Enterprise it stays off until a workspace admin enables it, so check before you promise it to a team.
- **Maker / date:** OpenAI · 2026-12-22

## Video and media {#video-media}

### 16. [Sound generation in ChatGPT and Codex](https://help.openai.com/en/articles/6825453)

Text prompts now generate and layer sound effects, ambience, instrumental music and speech in Codex and in ChatGPT's Work mode, with follow-up prompts to adjust timing and volume.

- **Availability:** `GA, staged rollout` All paid ChatGPT plans, web and desktop, rolling out globally.
- **Pitfall:** No API, so you can't put it in your own product. In ChatGPT it requires higher reasoning, which eats into your plan's usage limits faster.
- **Maker / date:** OpenAI · 2026-12-23

### 17. [HappyOyster 1.5 Adventure](https://help.aliyun.com/en/model-studio/happyoyster-1-5-adventure)

An interactive video world model: it generates long-running video and takes natural-language commands mid-session to steer characters and scenes. 1.5 adds 480p/720p and sessions up to 10 minutes (was 2).

- **Availability:** `Live API (no status label)` Model Studio in China (Beijing), Singapore and US (Virginia).
- **Pitfall:** Billed per second of video: 0.3 CNY/s at 720p in Beijing and Virginia, so one full 10-minute session is about 180 CNY (roughly US$25). Failed requests are free; long idle sessions are not.
- **Maker / date:** Alibaba Cloud Model Studio · 2026-12-22

### 18. [Kling V4.5 Preview and V4 Flash on Model Studio](https://help.aliyun.com/en/model-studio/newly-released-models)

Kling video models with audio now on Alibaba Cloud Model Studio: V4.5 Preview does 3 to 45 s clips up to 1080p (or a 480p draft first); V4 Flash does faster 720p clips of 3 to 20 s.

- **Availability:** `Preview` Listed under China (Beijing) only on the release-notes page.
- **Pitfall:** If you're outside mainland China, the Beijing-only listing may block you. The release notes give no price; check the model's pricing page before you batch-generate. "Preview" models can change or disappear.
- **Maker / date:** Kuaishou, via Alibaba Cloud · 2026-12-25

## Worth trying this week {#worth-trying}

Three things that are GA or open beta, free or nearly free, and worth an hour today.

1. **[Transcribe a meeting recording with Voxtral Mini Transcribe 3.1](https://docs.mistral.ai/resources/release-notes/2026-12-21-voxtral-3-1-audio-family)**  
   *Why:* Public preview, works today, and at $0.0035 per minute an hour of audio costs about $0.21. Files up to 2 GB on the API.  
   *First step:* Create a Mistral API key, then send one recorded call to `voxtral-mini-transcribe-3-1` and compare the transcript with what you use now. Use batch, not realtime, unless you need live captions.
2. **[Translate one real document with Proton Translate](https://proton.me/blog/proton-translate)**  
   *Why:* GA on the web, free, no account. Layout-preserving document translation is the part worth testing.  
   *First step:* Upload a short PDF or DOCX with tables and check whether the layout survives. Keep inputs under 2,000 characters per request, or sign in for 5,000.
3. **[Re-run your hardest prompt on Sonnet 5.6](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)**  
   *Why:* GA and the default on Claude's Free plan, so the comparison costs nothing.  
   *First step:* Take one prompt where Sonnet 5.5 let you down and run it again in claude.ai. On the API, switch the model to `claude-sonnet-5-6` in a branch and diff the outputs before changing production.

## Dropped or cut {#dropped}

**Dropped as unverified** (we couldn't confirm availability on an official page):

- Devin for iPhone and iPad (Cognition): reported by TechCrunch, but Cognition's pricing page, release notes and blog don't mention a mobile app as of 2026-12-26.
- OpenTV open-source short-drama studio: only a YouTube video; no official page checked.
- Rabbit R1 OS3 update: only press coverage; official page not checked.
- Indie launches seen on X (about 20): not checked against official pages this week.

**Cut for space** (verified, but less useful to builders this week):

- Muse Network and shared spaces (Meta): verified, but regions aren't stated anywhere official.
- HappyShrimp 2.0 music model (Alibaba): verified; China (Beijing) region only, 0.2 to 0.4 CNY per track.
- ChatGPT for Financial Services update (OpenAI): verified; enterprise sales only.
- Mistral 5 Nano and Flash: verified preview, but released 2026-12-17, before this week's window.

## Sources {#sources}

Availability, regions and prices come from these official pages, read on 2026-12-26. Leads came from Product Hunt's weekly list, X, tech press and official blogs.

- <https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6>
- <https://docs.mistral.ai/resources/release-notes/2026-12-21-voxtral-3-1-audio-family>
- <https://www.kimi.ai/blog/kimi-k3-2-flash>
- <https://huggingface.co/zai-org/GLM-5.4>
- <https://huggingface.co/inclusionAI/Ling-3.3-flash>
- <https://github.com/Tencent-Hunyuan/Hy4.1-flash>
- <https://openai.com/index/voyager/>
- <https://openai.com/index/introducing-gpt-6-2-cyber/>
- <https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/>
- <https://reflection.ai/blog/beam2-base-access>
- <https://culturedcode.com/things/blog/2026/12/hi-there-mcp/>
- <https://culturedcode.com/things/help/mcp/>
- <https://claude.com/changelog/projects-can-message-each-other>
- <https://www.raycast.com/blog/introducing-raycast-agents>
- <https://www.morgen.so/mcp>
- <https://pi.dev/roam>
- <https://claude.com/changelog/design-3d-parts-in-claude>
- <https://proton.me/blog/proton-translate>
- <https://help.openai.com/en/articles/6825453>
- <https://help.aliyun.com/en/model-studio/happyoyster-1-5-adventure>
- <https://help.aliyun.com/en/model-studio/newly-released-models>
- <https://platform.claude.com/docs/en/about-claude/pricing>
- <https://platform.claude.com/docs/en/about-claude/models/overview>
- <https://docs.cloud.google.com/gemini/platform/models/gemini/helium?hl=en>
- <https://www.raycast.com/agents>

---

*Badges reflect what each official page said on 2026-12-26. Rollouts move fast; if a badge is out of date, tell us on X at [@fbuilder_ai](https://x.com/fbuilder_ai). No sponsored placements. Vendor benchmark numbers are the vendor's own and were not re-tested.*
