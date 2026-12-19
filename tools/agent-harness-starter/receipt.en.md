# check-5 PASS (verifier, round 1)
- Check: `./ci.sh` exits 0 on the baseline and non-zero after break_definition
- Commands and output:
```
$ ./ci.sh   # baseline
score: 15/15  baseline: 15/15  PASS
ci: OK
baseline_ci_exit=0
$ scripts/break_definition.sh
broke definitions.yaml: b2b.rule -> all
$ ./ci.sh
........ss......                                                         [100%]
14 passed, 2 skipped in 5.81s
score: 9/15  baseline: 15/15  FAIL (below baseline)
make: *** [Makefile:14: eval] Error 1
ci: BLOCKED (eval below baseline or errored, exit 2)
broken_ci_exit=1
$ scripts/restore_definition.sh && ./ci.sh
ci: OK
after_restore_ci_exit=0
```
- Note: after the break, pytest still passes (14 passed, 2 skipped); the block comes from the eval score drop, not from a test failure.
- Cleanup: definitions.yaml matches the baseline; git status is clean.
- commit: 549ff016c310857856127bbaceb829cebdc6762d
- Time: 2026-12-16 10:17:57 +08
