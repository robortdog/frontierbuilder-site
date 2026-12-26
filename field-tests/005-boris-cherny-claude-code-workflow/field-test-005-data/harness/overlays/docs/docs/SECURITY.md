# @agentlens/traffic: threat model

What we protect: the site owner's visitor data (IP addresses and User-Agents are personal data) and the owner's machine.

- **Log files are untrusted input.** They can contain attacker-controlled User-Agents, paths and headers. Parse defensively, never `eval`, keep regexes linear (no catastrophic backtracking).
- **HTML report**: every string from a log is escaped before it goes into HTML.
- **No network by default** (see PRODUCT.md). Tests enforce this with `test/no-network.ts`.
- **Spoofing is expected**: a User-Agent claiming to be a vendor bot proves nothing without IP-range, rDNS or Web Bot Auth verification.
- Out of scope: protecting against a malicious local user who can already edit the code.
