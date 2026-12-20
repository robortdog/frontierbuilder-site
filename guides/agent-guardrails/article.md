---
title: "Stop Guarding Agents with Prompts: Four Safety Valves for Agents That Act"
slug: agent-guardrails
date: 2026-12-20
type: guide
status: published
---

# Stop Guarding Agents with Prompts: Four Safety Valves for Agents That Act

> **TL;DR** — A prompt is for working with an agent, not for fencing it in. If your agent can post, send email, edit code, write to a database or spend money, put its red lines somewhere the model can't talk its way around: **(1)** tools that answer in JSON with exit codes that say "refused" and "needs a human", **(2)** limits enforced by permissions, database constraints and plain functions, **(3)** checks that fail closed when data is missing (`BLIND`), and **(4)** three separate gates (ticket, independent risk check, human) before anything dangerous runs. A six-question checklist is at the end.

![Stop guarding agents with prompts: four safety valves for agents that act](images/cover.png)

---

## Contents {#contents}

1. [Why I'm writing this](#why)
2. [Prompts are for collaboration, not for defense](#prompts)
3. [Valve 1: tools that answer in plain terms](#valve-1)
4. [Valve 2: put red lines in code and in the database](#valve-2)
5. [Valve 3: no data means no (fail closed)](#valve-3)
6. [Valve 4: three gates for dangerous actions](#valve-4)
7. [All four together: an agent that posts for you](#together)
8. [The checklist](#checklist)

---

## Why I'm writing this {#why}

A post went around X recently: someone wired 10 Grok agents into a "trading desk" and showed $30 turning into $2,792 overnight. A lot of people watched.

Don't take the number seriously. The project's own README is upfront about it: the desk is **paper-only**, every fill is simulated, and paper results ignore competition, latency and MEV, "so real results would be worse."

What caught my eye was in the repo, [Corki0x/grok-trading-desk](https://github.com/Corki0x/grok-trading-desk), not the headline. Its README describes how it keeps ten agents that *do things* on a short leash: it never holds a key and has no signer, the RPC client refuses any method outside a read-only allowlist, every CLI command prints JSON with fixed exit codes, missing audit data counts as a kill, and approval needs a human at an interactive terminal.

None of that is about trading. It applies to anyone building an agent that acts. Sooner or later the agent will make a mistake, and if your only defense is one line in the prompt that says "please be careful," that mistake goes through.

Below I break the idea into four parts: why each one matters, how to do it, and what the smallest version looks like in code.

> **About the code.** Every code sample in this post is my own generic example, written for this article. None of it is copied from the trading-desk repo, and none of it is production-ready as is. The only things I say about that repo are things its README says.

---

## Prompts are for collaboration, not for defense {#prompts}

A prompt tells an agent who it is and what to do. It can't hold the line in three common situations:

1. **Long contexts dilute rules.** By turn 50, the "never delete anything" from the top of the conversation is no longer where the model is looking.
2. **Models rationalize.** "The user clearly wants the end result. Deleting the old files is cleaner."
3. **Retries and concurrency.** The network blips, the agent retries three times, and all three go through. The prompt has no idea that happened.

So flip it around:

> **Any red line you can enforce with code, a database or permissions doesn't belong only in the prompt. The prompt does the thinking; the code does the stopping.**

The four valves below are four ways to do exactly that.

---

## Valve 1: tools that answer in plain terms {#valve-1}

### The problem

Most agents call a tool and get back a wall of logs or an error string. The model has to guess: did that work? Should I retry, or stop and ask?

One wrong guess can be enough. Read "rejected by a risk rule" as "network error" and the agent will happily retry it over and over.

### What to do

Wrap every action the agent can take in a **command-line tool**, and make it follow two rules:

1. **Output is always structured JSON**, never free text.
2. **The exit code tells the agent which kind of result it got**, and each kind has a clear next step.

A convention that's enough for most agents (the trading-desk README uses the same four codes):

| Exit code | Meaning | What the agent should do |
|---|---|---|
| 0 | Success | Continue |
| 1 | Error (network, bad arguments, ...) | Fix and retry |
| 2 | **Refused by a rule** | **Don't retry.** Report why. |
| 3 | Needs a human | Stop and ask a person |

Codes **2 and 3** are the point. They pull "not allowed" and "can't do this myself" out of the pile of ordinary errors. When the agent sees a 2, it knows this wasn't bad luck. A rule said no, and a hundred retries won't change that.

### Minimal example

```python
import json, sys

def out(data, code=0):
    print(json.dumps(data))
    sys.exit(code)

def publish_post(text):
    if len(text) > 280:
        out({"ok": False, "reason": "too_long", "limit": 280}, code=2)
    if contains_secret(text):
        out({"ok": False, "reason": "secret_detected"}, code=2)
    if not sys.stdin.isatty():
        out({"ok": False, "reason": "needs_human_approval"}, code=3)
    ...
    out({"ok": True, "post_id": pid})
```

Then the agent's instructions need one line: **"Exit codes 2 and 3: never retry, report back."** That does more than ten paragraphs of "please act responsibly."

---

## Valve 2: put red lines in code and in the database {#valve-2}

### The problem

"Charge each order only once." "The audit log can't be edited." "This account is read-only." If rules like these live only in the prompt, they're suggestions.

### What to do: three kinds of hard limits

**① Allowlists: don't give it the dangerous ability at all**

The strongest protection isn't telling the agent not to use something. It's the agent not having it.

The trading-desk README describes this well: there's no signer module and no transaction builder, it never holds a key, and the RPC client refuses any method outside a read-only allowlist before the request leaves the process.

In your own setup:

- The agent needs the database? Give it a **read-only account**, instead of a prompt that says "SELECT only."
- The agent reads files? Lock its working directory, instead of saying "don't touch other folders."
- The agent calls an API? Give it a **least-privilege token**.

```python
ALLOWED = {"get_user", "list_orders", "get_order"}

def call(method, **kw):
    if method not in ALLOWED:
        raise PermissionError(f"{method} is not on the allowlist")
    return client.request(method, **kw)
```

**② Database constraints: make the mistake impossible to write**

A database is the most reliable gatekeeper you have, because it doesn't listen to anyone's reasoning.

```sql
-- One action per ticket, no matter how many times the agent retries
CREATE UNIQUE INDEX one_action_per_ticket ON actions(ticket_id);

-- Only simulated data may be written here
CREATE TABLE fills (
  ...,
  source TEXT NOT NULL CHECK (source = 'paper')
);

-- The audit journal is append-only: no edits, no deletes
CREATE TRIGGER no_edit BEFORE UPDATE ON journal
BEGIN SELECT RAISE(ABORT, 'journal is append-only'); END;
CREATE TRIGGER no_delete BEFORE DELETE ON journal
BEGIN SELECT RAISE(ABORT, 'journal is append-only'); END;
```

Together these cover the three most common agent accidents: **doing it twice, writing where it shouldn't, and rewriting history afterwards.** (The trading-desk README lists the same three ideas: one BUY per ticket via a unique index, an append-only journal enforced by triggers, and `source` can only be `paper`.)

**③ Pure functions for decisions that must not be a judgment call**

Some decisions should be fixed in advance. Take exit rules for a position: stop loss, take profit, trailing stop, maximum holding time. Write them as one function with no outside dependencies, checked in a fixed order, so the LLM never gets to "hold on a bit longer and see." (The thresholds below are made-up example values.)

```python
def should_exit(entry, now_price, peak, held_minutes):
    pnl = now_price / entry - 1
    if pnl <= -0.30:              return "stop_loss"
    if pnl >= 1.20:               return "take_profit"
    if now_price <= peak * 0.65:  return "trailing_stop"
    if held_minutes >= 60:        return "timeout"
    return None
```

The real win with pure functions is that **you can unit-test them**. You can run a hundred cases before launch. You can never finish testing a prompt.

> Rule of thumb: **if a decision can be written as if/else, don't hand it to the model.** The model is for the parts that can't be written as rules: understanding, summarizing, finding leads.

---

## Valve 3: no data means no (fail closed) {#valve-3}

### The problem

Before an agent decides anything, it looks things up. When one lookup times out, returns data that's ten minutes old, or comes back empty, most systems do the same thing: **skip it and carry on.**

That's where accidents come from. "Found no problems" quietly becomes "there are no problems."

### What to do: four results per check, not two

| Result | Meaning |
|---|---|
| PASS | Checked, fine |
| WARN | Checked, minor issue, acceptable |
| FAIL | Checked, fatal issue |
| **BLIND** | **Couldn't check** (timeout, stale data, unavailable) |

There's one rule: **any FAIL or any BLIND vetoes the whole thing.** (The trading-desk README puts it in five words: "Missing data is `BLIND`, and `BLIND` is `KILL`.")

```python
def audit(checks):
    results = {}
    for name, fn in checks.items():
        try:
            data, age_seconds = fn()
            if age_seconds > 10:
                results[name] = "BLIND"      # too stale: treat as not checked
            else:
                results[name] = judge(name, data)
        except Exception:
            results[name] = "BLIND"          # lookup failed: treat as not checked
    if any(v in ("FAIL", "BLIND") for v in results.values()):
        return "KILL", results
    if any(v == "WARN" for v in results.values()):
        return "CONDITIONAL", results
    return "CLEAR", results
```

Two more rules make this hold up:

- **A killed task can't be re-audited until it passes.** Otherwise the agent learns that "try a few more times" works.
- **Verdicts expire.** The world keeps moving, and "safe" ten minutes ago may not be safe now. Check the verdict's age right before acting, and re-audit if it's too old. (The trading desk refuses a buy if the risk verdict is older than 15 minutes.)

### Why hard gates beat a risk score

It's tempting to score risk: popularity +30, security −20, execute if the total is over 60.

The problem is that **a high score in one place hides a fatal flaw in another.** Something that is obviously a scam but very popular can still score high.

Gates work differently. Each one is a veto, and points elsewhere can't buy it back. That's what safety should look like.

---

## Valve 4: three gates for dangerous actions {#valve-4}

### The problem

An agent that proposes, checks and executes its own plan is playing and refereeing the same game.

### What to do: split one dangerous action across three independent roles

```text
① Proposer (agent)  ->  ② Risk check (independent)  ->  ③ Human (confirms)  ->  execute
   opens a ticket          CLEAR / KILL                    reviews and signs off
```

**① The ticket**

Every action starts as a numbered ticket: what will be done, to what, how big, and on what evidence. Everything after that refers to the ticket number. **Execution only accepts a ticket ID, never a verbal instruction.**

That makes it traceable. When something goes wrong, you know exactly which ticket it was, who opened it, who approved it, and why.

**② An independent risk check**

Ideally a separate agent, or just the plain-code checks from Valve 3. What matters is independence: it doesn't help write the plan, it only looks for problems, and nobody can overrule its veto.

**③ Human confirmation that an agent can't fake**

This is the step that most easily becomes theater. If "approval" is a function the agent can call, `approve()`, then the agent can approve itself.

Real human approval needs three things:

1. **It only runs in a real terminal.** If stdin isn't interactive (say, the agent is calling it), return exit code 3.
2. **It shows the exact details**: the precise target, amount and scope.
3. **It needs a typed phrase**, not just Enter. Something like `approve #42`.

The trading-desk README describes the same idea: `ticket approve` needs an interactive terminal, the exact mint and size, and the typed phrase `approve <id>`. Here's a generic version:

```python
def approve(ticket_id):
    if not sys.stdin.isatty():
        out({"ok": False, "reason": "human_only"}, code=3)
    t = load_ticket(ticket_id)
    print(f"Target: {t.target}\nWhat: {t.summary}\nScope: {t.scope}")
    phrase = f"approve {ticket_id}"
    if input(f'Type "{phrase}" to confirm: ').strip() != phrase:
        out({"ok": False, "reason": "phrase_mismatch"}, code=2)
    mark_approved(ticket_id)
```

---

## All four together: an agent that posts for you {#together}

Say you want an agent that drafts and publishes social posts or newsletter issues:

1. **Tool exit codes:** `post publish` returns JSON. Too long or contains a secret → 2. Needs a human → 3.
2. **Red lines in code:** the token it posts with can post but can't delete. The database lets each ticket publish once.
3. **Fail closed:** the link preview didn't load, the sensitive-content check timed out → `BLIND`, don't post.
4. **Three gates:** the writing agent opens a ticket → a checking agent verifies facts and looks for leaked secrets → you glance at it in your terminal and type `approve #17` → only then does it go out.

The agent still does 90% of the work: writing, finding images, pulling numbers. What it **can't** do is publish a post with a mistake in it without you knowing.

---

## The checklist {#checklist}

Before you ship any agent that acts, answer these six questions:

- [ ] Does every tool return structured output and a clear exit code?
- [ ] Can the agent tell "refused" from "failed"? Or will it retry a refusal forever?
- [ ] Are dangerous abilities "please don't use this," or simply absent?
- [ ] Can the database stop double execution, out-of-bounds writes and edited records?
- [ ] When data is missing, does the system default to allow or to deny?
- [ ] Is there any way for the agent to approve its own final confirmation?

If you can't answer three of these, your agent is running without a net.

---

## Closing {#closing}

Most people looked at "$30 to $2,792" and saw a number.

If you build agents, the more useful lesson is this: **the more capable an agent gets, the more it needs a cage, and that cage has to be built in code. You can't draw it in a prompt.**

I'm working these ideas into [agent-harness-starter](https://frontierbuilder.ai/tools/agent-harness-starter/), the open starter kit from [Field Test #002](https://frontierbuilder.ai/field-tests/002-agent-harness-verifier/), and I'll write up a hands-on test once it's done.

What can your agent actually *do* today, and what are you most worried it will get wrong? Tell me on X at [@fbuilder_ai](https://x.com/fbuilder_ai).

---

*All code in this guide is a generic example written by Frontier Builder for this article. Statements about [Corki0x/grok-trading-desk](https://github.com/Corki0x/grok-trading-desk) are limited to what its README says as of 2026-12-20; I haven't audited its code. Nothing here is financial advice.*
