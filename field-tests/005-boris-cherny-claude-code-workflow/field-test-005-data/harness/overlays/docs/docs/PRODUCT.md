# @agentlens/traffic: product principles

Who it is for: a hotel or restaurant owner (or their web person) who wants to know whether AI agents visit the site and get to the booking engine.

1. **Nothing leaves the machine by default.** No network calls unless the user passes `--rdns`.
2. **Logs are messy; never crash on them.** A parser reports a bad line as `{ line, reason }` and keeps going. One bad line must never lose the rest of the file.
3. **Lines that are not requests are skipped silently** (comments, server/TLS/build messages); only malformed request lines count as errors.
4. **CLI user errors are one clear line on stderr and exit code 2.** The message names the flag and, where there is a fixed set, lists the accepted values. No stack traces for user mistakes.
5. **Be honest about uncertainty.** Heuristic labels carry probabilities and reasons.
