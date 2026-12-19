Outcome: a local repo project/. Running `make eval` tests the agent on 15 known-answer questions; when the score is below the baseline, `./ci.sh` exits non-zero (stands in for a GitHub Action; the local pilot does not push).
Checks:
1. `cd project && pytest -q` passes in full.
2. `make eval` prints a score; baseline score ≥ 13/15.
3. After `scripts/break_definition.sh` breaks one metric definition, `make eval` exits non-zero; after `scripts/restore_definition.sh` it is back to 0.
4. Every eval writes 15 traces: if LANGFUSE_PUBLIC_KEY/LANGFUSE_SECRET_KEY are set, send them to Langfuse and `scripts/check_langfuse.py` returns 15; otherwise write `runs/<run_id>/traces.jsonl` and `scripts/check_traces.py` returns 15 (marked as a local substitute).
5. `./ci.sh` exits 0 on the baseline and non-zero after break_definition (simulates a PR blocked for a score drop).
Final human acceptance: the user can follow the README and get it running from scratch within 5 minutes.
Out of scope: no real company data; use self-generated example data (clearly labelled as example data); do not publish.
Stop rules: at most 3 rounds; stop if the same check fails twice; stop and report when keys, payment or publishing are needed.
