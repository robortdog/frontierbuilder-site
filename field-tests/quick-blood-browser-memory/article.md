---
title: "Blood Browser: 34x Less Memory Than Chromium? 49x on Tiny Pages, About 3x on Real Websites"
slug: quick-blood-browser-memory
date: 2026-12-28
type: quick-test
time_spent: "1 session of runs: 939-page local crawl x3 per engine (+3 tuned), 50 live pages x2 per engine, 50 single-page Blood runs"
real_cost: "$0. No model calls; everything ran locally. One 39 MB download (official v0.1.12 Windows release)."
key_pitfall: "The 34x is real on the maker's own tiny-page crawl (49x here). On 50 real websites it shrinks to 2.9x less working set, and committed memory is about the same as Chromium's (~1.14 GB vs ~1.21 GB). With default CLI flags the crawl was also 3.8x slower; the maker's 3.8x faster comes from their demo crawl scripts, a different setup, and tuned waits made Blood 2x faster."
sample: "Blood Browser 0.1.12 Windows CLI vs Playwright's chrome-headless-shell 159.0.8154.6, one Windows 11 PC (i9-14900HX, 32 GB), Windows Job Object measurement."
harness: "scripts and per-run CSVs in data/ next to this page"
status: draft
---

# Blood Browser: 34x Less Memory Than Chromium? 49x on Tiny Pages, About 3x on Real Websites

**Correction (2026-12-28):** after a [reply from the maintainer in issue 618](https://github.com/context-dot-dev/blood-browser/issues/618), two points changed. (1) The maker's published 3.8x faster comes from the upstream demo crawl scripts, not from default CLI invocations; our default-flags timing measures default CLI behaviour, a different question, and our tuned number is unchanged. (2) Our note that `localhost` cost Blood about 1 s per page "from a DNS lookup" was wrong about the cause; a rerun shows the delay only when the local server listens on IPv4 only (see Limits).

## The claim
Blood Browser (Context.dev, MIT) launched on Product Hunt on 2026-12-27 and finished #3 of the day. It is a headless browser written from scratch and shipped as one file. The README's first benchmark row says: **"Memory to crawl 933 pages: 29 MB vs 1,011 MB, 34x less"**. The other rows: **3.8x faster** (3.8 s vs 14.5 s), **16x less CPU**, and **10x smaller on disk** (26 MB vs 273 MB). The comparison is `chrome-headless-shell` 151 on Linux.

The maker's own fine print is honest. These are runs of v0.1.1 on Linux. The 933-page crawl is the public [Lightpanda demo](https://github.com/lightpanda-io/demo) site, a set of tiny pages served locally with no network. Their docs add: "The gap is biggest on light pages. On heavy sites it shrinks, and Chrome wins some." The product is labelled pre-alpha. So the question is how much of the 34x survives on a normal Windows PC, and on pages an agent actually visits.

## Method
- **Engines:**
  - Blood Browser **0.1.12** Windows CLI, `blood-browser-windows-x64.exe` (39.07 MB) from the [official GitHub release](https://github.com/context-dot-dev/blood-browser/releases/tag/v0.1.12), SHA-256 checked against the release `SHA256SUMS`. v0.1.1, the version in the claim, has no Windows build.
  - The comparison is Playwright's `chrome-headless-shell` **159.0.8154.6**, which was already on the PC. It gets a fresh temporary profile each run.
- **Crawl test (the claim's own workload):**
  - Pages: the same Lightpanda demo `amiibo` site (commit `df1e33b`), served by `python -m http.server` on 127.0.0.1. A BFS from the index reaches 939 pages, close to the maker's 933.
  - Each page builds its links with JavaScript after a `fetch()`. Each engine loads all 939 pages one at a time in one browser process and returns every link.
  - Blood ran `blood-browser links -j 1 <939 URLs>`. Its Windows build has no CDP server, so the CLI is the crawler.
  - Chromium was driven from Node through Playwright `connectOverCDP`. One reused page did `goto` (load), waited until the links existed, and then read every `a[href]`.
  - External requests were blocked on both sides (the pages point at images on GitHub), to match the maker's offline runs.
  - 3 interleaved rounds per engine. Both engines returned **identical link sets on 939 of 939 pages** (11,198 links) in every round.
- **Real-web test:**
  - 50 public pages: AI tool homepages and docs, Hacker News, Wikipedia and MDN. No logins.
  - Blood ran `text -j 1 --json`. Chromium did `goto` (load), waited 1 s, then read `innerText`.
  - 2 rounds in alternating order. We also ran Blood once per URL to see the memory each page needs on its own.
- **Measurement:**
  - Each browser's whole process tree ran inside a Windows Job Object. The Node driver for Chromium ran outside it and is not counted. Blood's single process includes its own crawler, so this slightly favours Chromium.
  - Recorded: peak committed memory (OS counter), peak working set and peak private working set (summed over the tree, sampled every 20 ms), CPU time and wall time.
  - The maker measured PSS on Linux. Private working set is the closest Windows equivalent. Plain working set double-counts memory shared between Chromium's processes.
- **Binary kept:** the tested `blood-browser-windows-x64.exe` 0.1.12 is kept on the test PC for later re-tests (owner's decision).

## Claim vs measured (939-page crawl, median of 3)
| | Maker (Linux, v0.1.1) | Blood 0.1.12 (Windows) | Headless Chromium 159 | Measured factor |
|---|---|---|---|---|
| Peak memory, working set | 29 vs 1,011 MB (PSS), 34x | **19.8 MB** (19.4–30.4) | **976 MB** (918–1,011) | **49x less** |
| Peak private working set | | 6.6 MB | 758 MB | 115x less |
| Peak committed memory | | 10.5 MB | 976 MB | 93x less |
| CPU time | 1.3 vs 21.2 s, 16x | 11.0 s | 78.0 s (47–78) | 7x less |
| Time, Blood default flags | 3.8 vs 14.5 s, 3.8x faster | **220 s** (209–232) | **58 s** (34–61) | **3.8x slower** |
| Time, Blood with `--wait-until load --wait-for "#nav a"` | | **29 s** (29–34) | 58 s | 2.0x faster |
| Size on disk | 26 vs 273 MB, 10x | 39.1 MB (one .exe) | 300.7 MB (folder) | 7.7x smaller |

**Memory:** the claim holds, and comes out larger on Windows. Crawling 939 pages, Blood never went above 31 MB of working set. Headless Chromium reached about 1 GB, almost exactly the maker's 1,011 MB.

**Speed:** with default flags it reverses. Blood's CLI waits for pages to "settle". Its own `--timings` output shows about **200 ms of "settle DOM tail" per page** after the content is already there, so 939 pages took 3.7 minutes. Blood used 7x less CPU but sat idle most of that time. With `--wait-until load --wait-for "#nav a"` (the same stop rule our Chromium driver used), the crawl took 29 s, 2x faster than Chromium. The maker's published 3.8x comes from the upstream demo crawl scripts ([BENCHMARKS.md](https://github.com/context-dot-dev/blood-browser/blob/a6a295633160fbe0a0c5866aac86b1dde4416829/docs/BENCHMARKS.md#L16-L31)), not from a series of default CLI invocations. Our default-flags number measures default CLI behaviour, which is a different question; the tuned 29 s is the closer comparison. The demo scripts drive Blood over CDP, which the Windows build does not offer. The `--wait-until load` flag alone returned 0 links, because the page fills its links after the load event. The maker has since added a README note on waiting for a selector ([PR 622](https://github.com/context-dot-dev/blood-browser/pull/622)).

## Real web: 50 live pages
| | Blood 0.1.12 | Headless Chromium 159 | Factor |
|---|---|---|---|
| Peak working set, 50 pages in one process | 756–770 MB | 2,152–2,265 MB | 2.9x less |
| Peak private working set | 732–747 MB | 1,044–1,051 MB | 1.4x less |
| Peak committed memory | 1,129–1,152 MB | 1,209–1,219 MB | **1.06x** (about the same) |
| CPU time | 102–115 s | 138–151 s | 1.3x less |
| Wall time | 164–171 s | 110–113 s | Blood 1.5x slower (default settle vs a fixed 1 s wait) |

Run alone, one page at a time, Blood needed a **median of 179 MB** of working set per page. The maximum was **674 MB** (perplexity.ai), and replit.com, lovable.dev and langchain.com each needed 400–660 MB. 29 MB is what Blood needs for a tiny static page. A modern JavaScript-heavy homepage costs it hundreds of MB, the same order as Chromium.

**Text came out close to Chromium's:**
- **Blood got the real page on 49 of 50 URLs.** Product Hunt returned 403 to both engines.
- Headless Chromium got a bot-check page ("Just a moment…" / "Attention Required") on 6: openai.com, platform.openai.com, midjourney.com, lovable.dev, replit.com and producthunt.com. That is the `chrome-headless-shell` default, and we did not tune either engine's user agent.
- On the 44 pages where both engines got the real page, the median word-set Dice similarity was **0.96**, and 36 of the 44 scored 0.9 or higher.
- Blood returned clearly more text on 3 (vercel.com, together.ai, langchain.com). This is likely hidden or collapsed content that `innerText` leaves out. We did not check it.

## Verdict
On the maker's own workload the "34x less memory" holds, and is 49x on this Windows PC. On real websites it shrinks to about 3x. On 50 live pages Blood used **2.9x less working set** (770 vs 2,265 MB peak). Committed memory was about the same: **~1.14 GB vs ~1.21 GB**. One JavaScript-heavy page alone cost Blood 674 MB. The "3.8x faster" only appears once you change the wait flags. Out of the box, the Windows CLI was 3.8x slower on the same crawl.

## Limits
- Windows only, Blood **0.1.12** (not the claim's 0.1.1). One PC, 3 rounds for the crawl and 2 for the real web. Live pages change between runs, and the network adds noise to all real-web timing.
- **The Windows build is CLI-only.** Its docs say CDP, WebDriver, the HTTP server, MCP and agents need Unix (WSL or Docker). We did not test the MCP mode, CDP with Playwright or Puppeteer, or the Linux binary. Concurrency (`-j`) was 1 throughout.
- Our harness is not the maker's: their Go CDP crawler, Linux cgroups and PSS against our Job Object and working-set sampling. Peaks come from 20 ms samples and can miss short spikes. The committed-memory peak is an exact OS counter.
- The Chromium driver waits differently from Blood's defaults, which is why we report both Blood settings. In the real-web test Chromium used a fixed 1 s wait after load, so its text may miss late content.
- Text similarity is a word-set comparison, not a check of rendering or layout quality.
- **`localhost` on Windows (rerun, corrected):** on this PC `localhost` resolves to `::1` first. With the local server listening on IPv4 only, a Blood fetch of `localhost` took a median 829 ms against 40 ms for `127.0.0.1` (10 fetches each, identical flags). With the server listening on both IPv4 and IPv6 there was no gap (39 vs 40 ms). chrome-headless-shell showed no gap either way. So it is not a DNS-lookup cost, as we first wrote; it appears when nothing listens on `::1`. We used `127.0.0.1` for the crawl. Data: [`localhost-rerun.md`](https://github.com/robortdog/frontierbuilder-site/tree/main/field-tests/quick-blood-browser-memory/data/localhost-rerun.md).
- Security: the maker documents Blood as pre-alpha, with TLS not security-audited. We only opened public pages and passed no secrets.

Scripts and per-run data: [`field-tests/quick-blood-browser-memory/data/`](https://github.com/robortdog/frontierbuilder-site/tree/main/field-tests/quick-blood-browser-memory/data) (`bench.py`, `chrome-crawl.cjs`, `chrome-text.cjs`, `check-links.py`, `real-compare.py`, `crawl.csv`, `real.csv`, `blood-real-perpage.jsonl`, `localhost-rerun.py`, `localhost-rerun.jsonl`, `localhost-rerun.md`).
