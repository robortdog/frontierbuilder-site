# check-5 PASS（verifier, round 1）
- 检查：`./ci.sh` 在基线下退出 0，break_definition 后退出非 0
- 命令与输出：
```
$ ./ci.sh   # 基线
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
- 说明：改坏后 pytest 仍然通过（14 passed, 2 skipped），拦截是 eval 分数下降造成的，不是测试失败造成的。
- 收尾：definitions.yaml 与基线一致；git status 干净。
- commit：549ff016c310857856127bbaceb829cebdc6762d
- 时间：2026-12-16 10:17:57 +08
