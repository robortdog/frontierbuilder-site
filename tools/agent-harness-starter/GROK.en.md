# GROK.md: harness pilot rules

1. Work only from the files in this folder, /workspace/harness-pilot (GOAL.md, cards/, questions.md, rounds.log).
2. Put all output inside this folder. The user can undo everything by deleting the whole folder.
3. The builder only does the work. It may not mark any check or task as "done" or "passed".
4. Only the verifier may write receipts/. The builder may not create, modify or delete files in receipts/.
5. The verifier starts from a new session every time, looks only at GOAL.md, the changes and the task cards, and re-runs the checks itself.
6. Each receipt receipts/<check id>.md records the command, the output and the time. A check without a receipt does not pass.
7. Each task card names its owner and the files it is allowed to change. Only the owner may change those files.
8. One builder only, no parallel work. One git commit in project/ per card.
9. After finishing each card, the builder pastes the output of the tests it ran into that card and appends a line to rounds.log.
10. Anything that sends, publishes, pushes to a remote repo, pays, or deletes something outside this folder goes into approvals.md first and waits for the user to confirm.
11. Write anything uncertain into questions.md, then keep doing the parts you can.
12. Run at most 3 rounds. If the same check fails twice, stop and get the user.
13. When keys, payment or public release are needed, stop and report.
14. Finally, the user does a 5-minute manual acceptance by following the README.
