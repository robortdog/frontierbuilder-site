结果：本地仓库 project/，运行 `make eval` 会用 15 道已知答案的题考 agent；分数低于基线时，`./ci.sh` 以非 0 退出（替代 GitHub Action，本地试点不推送）。
检查：
1. `cd project && pytest -q` 全部通过。
2. `make eval` 输出分数，基线分数 ≥ 13/15。
3. 运行 `scripts/break_definition.sh` 改坏一个指标定义后，`make eval` 退出码非 0；`scripts/restore_definition.sh` 后恢复为 0。
4. 每次 eval 写出 15 条 trace：若环境有 LANGFUSE_PUBLIC_KEY/LANGFUSE_SECRET_KEY 则发到 Langfuse 并由 `scripts/check_langfuse.py` 返回 15；否则写 `runs/<run_id>/traces.jsonl`，`scripts/check_traces.py` 返回 15（注明是本地替代）。
5. `./ci.sh` 在基线下退出 0，在 break_definition 后退出非 0（模拟 PR 分数下降被拦）。
最后人工验收：用户照着 README 5 分钟内能从零跑通。
范围之外：不接真实公司数据；用自己生成的示例数据（明确标注为 example data），不发布。
停止规则：最多 3 轮；同一检查失败两次就停；需要密钥、付费或发布时停下报告。
