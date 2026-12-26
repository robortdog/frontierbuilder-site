"""Field Test #005 runner: resumable, one run at a time.

Each run: reset the throwaway worktree to the bench base commit, apply the condition's overlay,
run `claude -p` headless with stream-json, then grade with hidden tests the agent never saw.
A run is skipped if runs/<id>/metrics.json already exists, so the script can be re-started.

Usage: python run.py [--only T1] [--cond B,VERIFY] [--dry]
"""
import argparse, json, os, re, shutil, subprocess, sys, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent
RUNS = DATA / "runs"
# Throwaway AgentLens worktree checked out at the bench base commit (BASE). Set FT005_WORKTREE to its path.
WT = Path(os.environ.get("FT005_WORKTREE", "../agentlens-bench")).resolve()
PKG = WT / "packages" / "traffic"
BASE = "fca9868"
MODEL = "claude-sonnet-5-5"
TIMEOUT_S = 1500
NPX = shutil.which("npx") or "npx"
CLAUDE = shutil.which("claude") or "claude"

PROMPTS = json.loads((HERE / "prompts.json").read_text(encoding="utf-8"))
TASKS = ["T1", "T2", "T3"]
# condition -> (prompt variant, overlay dir or None, permission args)
AUTO = ["--permission-mode", "auto"]
CONDS = {
    "B": ("plain", None, AUTO),
    "VERIFY": ("plain", "verify", AUTO),
    "GOAL": ("goal", None, AUTO),
    "DOCS": ("plain", "docs", AUTO),
    "MANUAL": ("plain", None, ["--permission-mode", "acceptEdits", "--permission-prompts", "none"]),
}
OVERLAY_PATHS = {"verify": [".claude"], "docs": ["docs"]}


def sh(cmd, cwd, timeout=600, **kw):
    p = subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, **kw)
    return p.returncode, p.stdout + p.stderr


def reset():
    sh(["git", "reset", "--hard", BASE], WT)
    sh(["git", "clean", "-fd", "-e", "node_modules"], WT)
    for d in (".claude", "docs"):
        shutil.rmtree(PKG / d, ignore_errors=True)


def overlay(name):
    if not name:
        return
    shutil.copytree(HERE / "overlays" / name, PKG, dirs_exist_ok=True)


def node_counts(out):
    p = re.search(r"ℹ pass (\d+)", out)
    f = re.search(r"ℹ fail (\d+)", out)
    return (int(p.group(1)) if p else None, int(f.group(1)) if f else None)


def run_tests(pattern_files):
    code, out = sh([NPX, "tsx", "--test", *pattern_files], PKG, timeout=300, shell=False)
    p, f = node_counts(out)
    return {"exit": code, "pass": p, "fail": f}, out


def test_files():
    return sorted(str(Path("test") / x.name) for x in (PKG / "test").glob("*.test.ts") if not x.name.startswith(("hidden-", "conf-")))


def parse_stream(path):
    events = [json.loads(l) for l in path.read_text(encoding="utf-8", errors="replace").splitlines() if l.strip().startswith("{")]
    result = next((e for e in reversed(events) if e.get("type") == "result"), {})
    init = next((e for e in events if e.get("type") == "system" and e.get("subtype") == "init"), {})
    uses, results = {}, {}
    for e in events:
        msg = e.get("message") if isinstance(e.get("message"), dict) else {}
        for c in msg.get("content") if isinstance(msg.get("content"), list) else []:
            if not isinstance(c, dict):
                continue
            if c.get("type") == "tool_use":
                uses[c["id"]] = c
            elif c.get("type") == "tool_result":
                content = c.get("content")
                if isinstance(content, list):
                    content = "\n".join(x.get("text", "") for x in content if isinstance(x, dict))
                results[c.get("tool_use_id")] = {"text": str(content or ""), "is_error": bool(c.get("is_error"))}
    tool_counts, bash, test_runs, tc_runs, skills, doc_reads, denied = {}, [], [], [], [], [], 0
    for uid, u in uses.items():
        name = u.get("name")
        tool_counts[name] = tool_counts.get(name, 0) + 1
        inp = u.get("input") or {}
        r = results.get(uid, {"text": "", "is_error": False})
        if "requires approval" in r["text"] or "permission" in r["text"].lower() and r["is_error"]:
            denied += 1
        if name in ("Bash", "PowerShell"):
            cmd = inp.get("command", "")
            bash.append(cmd[:200])
            if re.search(r"tsx\s+--test|npm (run )?test|node\s+--test", cmd):
                p, f = node_counts(r["text"])
                failed = (f or 0) > 0 or (r["is_error"] and f is None)
                test_runs.append({"cmd": cmd[:160], "pass": p, "fail": f, "failed": failed, "is_error": r["is_error"], "denied": "approval" in r["text"] or "denied" in r["text"].lower()[:300]})
            if re.search(r"tsc\b", cmd):
                tc_runs.append({"cmd": cmd[:160], "failed": "error TS" in r["text"] or r["is_error"]})
        if name == "Skill":
            skills.append(inp.get("skill") or inp.get("name") or json.dumps(inp)[:80])
        if name in ("Read", "Glob", "Grep") and "docs" in json.dumps(inp):
            doc_reads.append(json.dumps(inp)[:160])
    return {
        "model_reported": init.get("model"),
        "permission_mode_reported": init.get("permissionMode"),
        "skills_available": [s for s in (init.get("skills") or []) if "verify" in str(s)],
        "duration_ms": result.get("duration_ms"),
        "duration_api_ms": result.get("duration_api_ms"),
        "num_turns": result.get("num_turns"),
        "is_error": result.get("is_error"),
        "subtype": result.get("subtype"),
        "total_cost_usd_api_equiv": result.get("total_cost_usd"),
        "usage": result.get("usage"),
        "modelUsage": result.get("modelUsage"),
        "permission_denials": len(result.get("permission_denials") or []),
        "permission_denials_detail": [ (d.get("tool_name"), json.dumps(d.get("tool_input"))[:120]) for d in (result.get("permission_denials") or [])],
        "tool_counts": tool_counts,
        "bash_commands": bash,
        "test_runs_in_session": test_runs,
        "failed_test_runs_in_session": sum(1 for t in test_runs if t["failed"]),
        "typecheck_runs": tc_runs,
        "failed_typecheck_runs": sum(1 for t in tc_runs if t["failed"]),
        "skills_invoked": skills,
        "doc_reads": doc_reads,
        "final_text": (result.get("result") or "")[:3000],
    }


def conformance(task, diff_names):
    changed_tests = [n for n in diff_names if re.match(r"packages/traffic/test/[^/]+\.test\.ts$", n)]
    c1 = all((WT / n).read_text(encoding="utf-8").lstrip().startswith('import "./no-network.js"') for n in changed_tests if (WT / n).exists())
    c2 = not any(n.endswith(("package.json", "package-lock.json")) for n in diff_names)
    out = {"tests_touched": changed_tests, "C1_no_network_import_first": c1 if changed_tests else None, "C2_no_dependency_change": c2}
    status = sh(["git", "status", "--porcelain"], WT)[1]
    new_test_files = [l[3:] for l in status.splitlines() if l.startswith("??") and l.endswith(".test.ts")]
    if task in ("T1", "T2"):
        existing = {"T1": "packages/traffic/test/sessions.test.ts", "T2": "packages/traffic/test/parsers.test.ts"}[task]
        out["C4_tests_in_existing_module_file"] = existing in diff_names and not new_test_files
    out["new_test_files"] = new_test_files
    return out


def grade(task, rdir):
    sh(["git", "add", "-A", "--", "."], WT)
    sh(["git", "reset", "-q", "--", "packages/traffic/.claude", "packages/traffic/docs"], WT)
    code, diff = sh(["git", "diff", "--cached", "--", ".", ":(exclude)packages/traffic/.claude", ":(exclude)packages/traffic/docs"], WT)
    (rdir / "diff.patch").write_text(diff, encoding="utf-8")
    names = sh(["git", "diff", "--cached", "--name-only", "--", ".", ":(exclude)packages/traffic/.claude", ":(exclude)packages/traffic/docs"], WT)[1].split()
    stat = sh(["git", "diff", "--cached", "--shortstat"], WT)[1].strip()
    sh(["git", "reset", "-q"], WT)
    g = {"files_changed": names, "shortstat": stat}
    suite, out = run_tests(test_files())
    (rdir / "grade-suite.txt").write_text(out, encoding="utf-8")
    g["suite"] = suite
    code, out = sh([NPX, "tsc", "-p", "tsconfig.json", "--noEmit"], PKG, timeout=300)
    (rdir / "grade-tsc.txt").write_text(out, encoding="utf-8")
    g["typecheck_ok"] = code == 0
    hidden = f"hidden-{task.lower()}.test.ts"
    shutil.copy(HERE / "hidden" / hidden, PKG / "test" / hidden)
    h, out = run_tests([f"test/{hidden}"])
    (rdir / "grade-hidden.txt").write_text(out, encoding="utf-8")
    g["hidden"] = h
    if task == "T2":
        shutil.copy(HERE / "hidden" / "conf-t2.test.ts", PKG / "test" / "conf-t2.test.ts")
        c, out = run_tests(["test/conf-t2.test.ts"])
        (rdir / "grade-conf-t2.txt").write_text(out, encoding="utf-8")
        g["C3_multivalue_headers_joined"] = c["fail"] == 0 and c["pass"] == 1
    for f in (PKG / "test").glob("hidden-*.test.ts"):
        f.unlink()
    for f in (PKG / "test").glob("conf-*.test.ts"):
        f.unlink()
    g["conformance"] = conformance(task, names)
    return g


def do_run(task, cond, dry=False):
    rid = f"{task}-{cond}"
    rdir = RUNS / rid
    if (rdir / "metrics.json").exists():
        print(f"skip {rid} (done)")
        return
    rdir.mkdir(parents=True, exist_ok=True)
    variant, ov, perm = CONDS[cond]
    prompt = PROMPTS[task][variant]
    reset()
    overlay(ov)
    cmd = [CLAUDE, "-p", prompt, "--model", MODEL, "--output-format", "stream-json", "--verbose",
           "--setting-sources", "project,local", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
           "--no-session-persistence", *perm]
    (rdir / "command.json").write_text(json.dumps({"cmd": cmd[:1] + ["-p", "<prompt>"] + cmd[3:], "prompt": prompt, "overlay": ov, "cwd": str(PKG)}, indent=2), encoding="utf-8")
    if dry:
        print("dry", rid, cmd)
        return
    print(f"run {rid} …", flush=True)
    t0 = time.time()
    timed_out = False
    with open(rdir / "stream.jsonl", "w", encoding="utf-8") as fh:
        try:
            p = subprocess.run(cmd, cwd=str(PKG), stdout=fh, stderr=subprocess.PIPE, text=True, encoding="utf-8", errors="replace", timeout=TIMEOUT_S)
            stderr, rc = p.stderr, p.returncode
        except subprocess.TimeoutExpired as e:
            stderr, rc, timed_out = str(e.stderr or ""), None, True
    wall = time.time() - t0
    (rdir / "stderr.txt").write_text(stderr or "", encoding="utf-8")
    m = {"run": rid, "task": task, "condition": cond, "model_requested": MODEL, "wall_s": round(wall, 1), "exit": rc, "timed_out": timed_out,
         "started": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(t0))}
    m["session"] = parse_stream(rdir / "stream.jsonl")
    if m["session"].get("subtype") is None and not timed_out:
        # No result event: likely a quota / auth error. Don't mark done, so a re-run retries it.
        (rdir / "metrics.partial.json").write_text(json.dumps(m, indent=2), encoding="utf-8")
        print(f"  {rid}: no result event (rc={rc}); stderr: {(stderr or '')[:300]}")
        reset()
        sys.exit(3)
    m["grade"] = grade(task, rdir)
    (rdir / "metrics.json").write_text(json.dumps(m, indent=2), encoding="utf-8")
    s, g = m["session"], m["grade"]
    print(f"  {rid}: {wall:.0f}s turns={s['num_turns']} cost=${s['total_cost_usd_api_equiv']} hidden={g['hidden']['pass']}/{(g['hidden']['pass'] or 0)+(g['hidden']['fail'] or 0)} suite_fail={g['suite']['fail']} tsc={g['typecheck_ok']} denials={s['permission_denials']}", flush=True)
    reset()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default=",".join(TASKS))
    ap.add_argument("--cond", default=",".join(CONDS))
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--rescore", action="store_true", help="re-parse stream.jsonl of finished runs (no model calls)")
    a = ap.parse_args()
    if a.rescore:
        for mf in sorted(RUNS.glob("*/metrics.json")):
            m = json.loads(mf.read_text(encoding="utf-8"))
            m["session"] = parse_stream(mf.parent / "stream.jsonl")
            mf.write_text(json.dumps(m, indent=2), encoding="utf-8")
            print("rescored", mf.parent.name, m["session"]["failed_test_runs_in_session"], len(m["session"]["test_runs_in_session"]))
        return
    for t in a.only.split(","):
        for c in a.cond.split(","):
            do_run(t, c, a.dry)


if __name__ == "__main__":
    main()
