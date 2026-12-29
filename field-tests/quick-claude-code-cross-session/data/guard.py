# PreToolUse guard: logs every SendMessage/ListAgents call; blocks SendMessage to any
# recipient not in the allow-list (protects the owner's other live sessions).
import sys, json, time
log, allowed = sys.argv[1], sys.argv[2].split(",")
d = json.load(sys.stdin)
name = d.get("tool_name"); inp = d.get("tool_input", {})
rec = {"t": time.time(), "tool": name, "input": inp}
block = False
if name == "SendMessage":
    to = str(inp.get("to", inp.get("recipient", "")))
    if not any(a and to.startswith(a) for a in allowed):
        block = True
rec["blocked"] = block
with open(log, "a", encoding="utf-8") as f:
    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
if block:
    sys.stderr.write("Blocked by test harness: recipient not allowed in this test.")
    sys.exit(2)
sys.exit(0)
