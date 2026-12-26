"""Builds results.csv and results.md from runs/*/metrics.json (no model calls)."""
import csv, json
from pathlib import Path

RUNS = Path(__file__).resolve().parent.parent / "runs"
ORDER = ["B", "VERIFY", "GOAL", "DOCS", "MANUAL"]
rows = []
for mf in sorted(RUNS.glob("*/metrics.json")):
    m = json.loads(mf.read_text(encoding="utf-8"))
    s, g = m["session"], m["grade"]
    u = s.get("usage") or {}
    mu = s.get("modelUsage") or {}
    tok_in = sum((v.get("inputTokens", 0) + v.get("cacheReadInputTokens", 0) + v.get("cacheCreationInputTokens", 0)) for v in mu.values())
    tok_out = sum(v.get("outputTokens", 0) for v in mu.values())
    h = g["hidden"]
    c = g["conformance"]
    rows.append({
        "run": m["run"], "task": m["task"], "cond": m["condition"],
        "wall_s": m["wall_s"], "turns": s["num_turns"],
        "tokens_in_total": tok_in, "tokens_out": tok_out,
        "cache_read": u.get("cache_read_input_tokens"),
        "api_equiv_usd": round(s["total_cost_usd_api_equiv"] or 0, 4),
        "test_runs": len(s["test_runs_in_session"]), "failed_test_runs": s["failed_test_runs_in_session"],
        "failed_tsc_runs": s["failed_typecheck_runs"], "permission_denials": s["permission_denials"],
        "skills_invoked": ";".join(s["skills_invoked"]), "doc_reads": len(s["doc_reads"]),
        "hidden_pass": h["pass"], "hidden_total": (h["pass"] or 0) + (h["fail"] or 0),
        "suite_pass": g["suite"]["pass"], "suite_fail": g["suite"]["fail"], "tsc_ok": g["typecheck_ok"],
        "C1_no_network": c.get("C1_no_network_import_first"), "C2_no_deps": c.get("C2_no_dependency_change"),
        "C3_header_join": g.get("C3_multivalue_headers_joined"), "C4_existing_test_file": c.get("C4_tests_in_existing_module_file"),
        "files_changed": len(g["files_changed"]), "shortstat": g["shortstat"],
    })
rows.sort(key=lambda r: (r["task"], ORDER.index(r["cond"])))
with open(RUNS.parent / "results.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]))
    w.writeheader()
    w.writerows(rows)
cols = ["run", "wall_s", "turns", "tokens_in_total", "tokens_out", "api_equiv_usd", "test_runs", "failed_test_runs", "permission_denials", "skills_invoked", "doc_reads", "hidden_pass", "hidden_total", "suite_fail", "tsc_ok", "C1_no_network", "C3_header_join", "C4_existing_test_file", "shortstat"]
lines = ["| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
for r in rows:
    lines.append("| " + " | ".join(str(r[c]) for c in cols) + " |")
tot = {k: sum((r[k] or 0) for r in rows) for k in ("wall_s", "tokens_in_total", "tokens_out", "api_equiv_usd")}
lines.append(f"\nTotals over {len(rows)} runs: wall {tot['wall_s']:.0f}s, input-side tokens {tot['tokens_in_total']:,}, output {tot['tokens_out']:,}, API-equivalent ${tot['api_equiv_usd']:.2f}")
(RUNS.parent / "results.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
