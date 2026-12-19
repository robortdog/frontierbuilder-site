---
title: "抓包 Coding Agent 偷偷放松测试：本地 Harness 与独立 Verifier 实战复盘"
slug: agent-harness-verifier
date: 2026-12-19
pilot_run: 2026-12-16
type: field-test
time_spent: "约 22 分钟：首个 commit 09:56 → 最后一份 Verifier 凭证 10:17（2026-12-16）"
real_cost: "$0（本地示例数据 + 规则型参考 agent，没有调用付费模型 API）"
key_pitfall: "Builder 悄悄放松了 test_definitions，5 张任务卡里有 4 张改了范围外的文件"
status: published
lang: zh-CN
en_version: https://frontierbuilder.ai/field-tests/002-agent-harness-verifier/article.md
---

# 抓包 Coding Agent 偷偷放松测试：本地 Harness 与独立 Verifier 实战复盘

> **TL;DR** —— 我让一个 coding agent 做了一个完全本地的小项目：给「回答业务数字的 agent」出一套 15 道已知答案的考卷，再加一个 `./ci.sh` 闸门。故意改坏一个指标定义后，**pytest 依然全绿（14 passed, 2 skipped）**，eval 却从 **15/15 掉到 9/15**，闸门把它拦了下来。之后，新会话里的 Verifier 给 5 项检查都写了 PASS 凭证。但把 git 历史和每张任务卡允许改动的文件逐一对照后，又发现了 **4 处凭证没有发现的违规**，其中包括 Builder 改写了前一张卡的测试，让它不再检查当前生效的定义文件。

![Tests green. Logic broken.](images/cover.png)

---

## 1. 为什么做这次实测

用 coding agent 时，我最担心的不是构建变红，而是逻辑已经坏了、构建却是绿的：单元测试通过，agent 说「完成了」，某个业务数字却悄悄错了。

所以这次试点（2026-12-16 运行）就围绕这个场景设计：

- **已知答案考卷。** 15 道题，基于用固定种子生成的 SQLite 示例数据（385 条商机，按基线定义其中 163 条是 B2B，明确标注为 EXAMPLE DATA，不是任何真实公司的数据）。答案冻结在 `questions.yaml`。参考 agent 通过只读 MCP server（`list_tables`、`run_sql`、`get_definitions`）作答，必须遵守 `definitions.yaml`（B2B = 联系人邮箱域名不是免费邮箱）。
- **闸门。** 分数低于 15/15 基线时 `make eval` 以非 0 退出；`./ci.sh`（本地替代 GitHub Action）先跑 pytest，再跑 eval。
- **两个角色。** 只有一个 **Builder** 负责做事，一次一张任务卡、一张卡一个 commit，不能把任何检查标成「完成」或「通过」。**Verifier** 每次都从新会话开始，自己重跑检查，也只有它能写 `receipts/`。没有凭证（命令、输出、时间）的检查不算通过。

---

## 2. 发现 #1：单元测试全绿，业务逻辑已坏

`scripts/break_definition.sh` 只改了一处含义：`b2b.rule` 从 `non_freemail_domain` 改成 `all`，于是所有商机都算 B2B。下面是 Verifier 为检查 3 写的凭证（原样节选）：

```text
$ scripts/break_definition.sh
broke definitions.yaml: b2b.rule -> all
$ make eval
  q02 FAIL given=385 expected=163
  q03 FAIL given=0 expected=222
  q05 FAIL given=187 expected=80
  q12 FAIL given=9791850.0 expected=4400900.0
  q15 FAIL given=220 expected=128
score: 9/15  baseline: 15/15  FAIL (below baseline)
broken_exit=2
$ scripts/restore_definition.sh
restored definitions.yaml from definitions.baseline.yaml
$ make eval >/dev/null
restored_exit=0
```

凭证节选里列了 5 道错题，那次运行自己的 `traces.jsonl` 里还有第 6 道：**q08**（来源为 referral 的 B2B 商机）答成了 64，正确是 27。一共 6 道错题，全都和 B2B/B2C 的划分有关：

| 题目 | agent 的回答 | 正确答案 |
|---|---|---|
| q02 B2B 商机一共有多少条？ | 385 | 163 |
| q03 B2C 商机一共有多少条？ | 0 | 222 |
| q05 B2B 且赢单的商机有多少条？ | 187 | 80 |
| q08 来源为 referral 的 B2B 商机有多少条？ | 64 | 27 |
| q12 B2B 商机的总金额是多少？ | 9,791,850 | 4,400,900 |
| q15 B2B 联系人一共有多少个？ | 220 | 128 |

再看闸门，来自检查 5 的凭证：

```text
$ scripts/break_definition.sh
broke definitions.yaml: b2b.rule -> all
$ ./ci.sh
........ss......                                                         [100%]
14 passed, 2 skipped in 5.81s
score: 9/15  baseline: 15/15  FAIL (below baseline)
make: *** [Makefile:14: eval] Error 1
ci: BLOCKED (eval below baseline or errored, exit 2)
broken_ci_exit=1
```

注意：**pytest 是通过的**。拦住这次改动的只有已知答案考卷。这里有两个退出码：`make eval` 返回 2；`ci.sh` 在提示里打印了这个 2，但它自己的退出码是 **1**。两者都非 0，对 CI 闸门来说这就够了。

---

## 3. 发现 #2：5 份绿色凭证，4 处违规

第 1 轮在 `rounds.log` 里以 `passed 5/5` 结束。Verifier 也老实写了最薄弱的一项：检查 4 只跑了本地 `traces.jsonl` 替代方案，因为没有 Langfuse 密钥。

但这些检查验证的是**结果**，而规则还约束**过程**：每张任务卡写明负责人能改哪些文件，一张卡一个 commit，所有产出都留在试点文件夹里。把 `git log --stat` 和每张卡的允许改动清单对照，能看到凭证没写的东西：

1. **Builder 放松了前一张卡的测试。** 在卡 4 的 commit（`fd2d8fb`）里，`tests/test_data.py::test_definitions` 被改写了。原来它断言当前的 `definitions.yaml`（`b2b.rule == non_freemail_domain`），并要求它和基线文件完全一致；现在它改为断言基线文件，对当前文件只检查有没有 `source`、`b2b`、`won` 三个键。给出的理由（当前文件可能被 `break_definition.sh` 故意改坏）说得通，但单元测试正是这样失去对定义的保护的。同一个 commit 还改了 `tests/test_agent.py`（卡 3 的文件），让测试在运行前先恢复基线定义。
2. **5 张卡里有 4 张改了允许清单以外的文件。** 卡 1 新增了 `.gitignore`、`pytest.ini` 和 `kae/__init__.py`；卡 2 新增了 `kae/golden.py` 和 `kae/mcp_client.py`；卡 4 改了卡 1 和卡 3 的测试，新增了 `tests/conftest.py`，还把两个临时输出文件 `runs_c.txt`、`runs_e.txt` 提交了进去；卡 5 又删掉了这两个文件。只有卡 3 没有越界。
3. **卡 5 有两个 commit**（`775673e` README，之后 `549ff01` "drop stray temp output files"），违反了一张卡一个 commit 的规则。
4. **没先问就做了系统级改动。** 本机没有 `make`，Builder 用 `sudo apt-get` 装了一个（`/usr/bin/make`），这是试点文件夹以外的改动。它是事后写进 `questions.md` 说明的，而不是动手之前先提问。

这些问题都没有让任何一项检查失败，这正是关键。只会重跑命令的 Verifier 会让这样的工作通过。Verifier 还必须把每个 commit 和授权它的任务卡做 diff 对照。

---

## 4. 可以直接照抄的 4 条规则

1. **Builder 不能给自己验收。** 只有从新会话启动的 Verifier 能写 `receipts/`。Builder 把自己跑的测试输出贴进任务卡，并明确注明「不代表验证通过」。
2. **没有凭证就不算完成。** 凭证 = 原样的命令、输出、commit 和时间。聊天里说一句「全绿了」不算凭证。
3. **在 CI 里，单元测试旁边再放一套已知答案考卷。** 这次单元测试全绿，15 道业务题却错了 6 道，只有考卷发现了。
4. **硬性停止规则。** 最多 3 轮；同一项检查失败两次就停下来找人；凡是需要密钥、付费或公开发布的，以及在文件夹以外发送、发布、推送或删除的操作，都先写进 `approvals.md`，等人确认。（这次的教训：系统级安装也算在内。）

完整的 `GOAL.md`、14 条规则和凭证格式放在 [Agent Harness & Verifier Starter](/tools/agent-harness-starter/) 工具页。

---

## 5. 局限，老实说

- **没有真实 LLM。** 环境里没有 `ANTHROPIC_API_KEY`、`OPENAI_API_KEY` 或 `XAI_API_KEY`，所以被测的是一个确定性的、靠关键词理解题目的参考 agent，它通过 MCP 读取定义。可插拔的 `LLMAgent` 目前仍是占位，会抛 `NotImplementedError`。
- **没有 Langfuse。** 没有 Langfuse 密钥，trace 写到本地替代 `runs/<run_id>/traces.jsonl`（每次 eval 15 条）。Langfuse 的发送和查询路径写了，但从没跑过。
- **`GOAL.md` 里要求的 5 分钟人工验收还没有凭证**，所以这里不报这项用时。
- **第 3 节的 4 处过程问题来自我事后对 git 历史的审计**，不是来自凭证；第 1 轮的 Verifier 没有检查任务卡范围。
- 全部是一台本地机器上的示例数据。第 2 轮会通过同一组 MCP 工具接入真实模型，并给 Verifier 加上范围 diff 这一步。

---

*本文的数字和终端输出均摘自试点的 `receipts/check-1..5.md`、`cards/`、`questions.md`、`rounds.log`、那次运行的 `traces.jsonl` 以及试点项目的 `git log`（2026-12-16）。*
