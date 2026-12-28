# Rerun 2026-12-28: localhost vs 127.0.0.1 (issue 618)

Windows 11 Home 10.0.26300.10251 (see env.txt). `Resolve-DnsName localhost` returns ::1 (AAAA) and 127.0.0.1 (A); `ping -n 1 localhost` uses ::1; no hosts-file entries; default prefix policy (::1 precedence 50).
Page: corpus/demo/public/amiibo/index.html via `python -m http.server 8766`. One process per fetch, wall time, 10 fetches per cell after 1 warm-up (not counted). Script: scripts/localhost-rerun.py; per-fetch rows: fetches.jsonl (132 rows, all rc 0).

- blood: `blood-browser links -j 1 --wait-until load --wait-for "#nav a" URL` (0.1.12)
- blood + proxy flags: same + `--proxy http://127.0.0.1:9 --no-proxy localhost,127.0.0.1` (the original crawl's flags)
- chrome-headless-shell 159.0.8154.6: `--headless --disable-gpu --no-first-run --user-data-dir=<fresh tmp> --dump-dom URL` (includes browser start, so ~700 ms baseline)

Median ms (min-max), n=10:

| Server listens on | Engine | localhost | 127.0.0.1 |
|---|---|---|---|
| 127.0.0.1 only (IPv4) | Blood | 829 (822-842) | 40 (36-62) |
| 127.0.0.1 only (IPv4) | Blood + proxy flags | 823 (809-853) | 41 (32-69) |
| 127.0.0.1 only (IPv4) | chrome-headless-shell | 726 (700-3483) | 748 (692-884) |
| :: dual-stack (0.0.0.0 + [::]) | Blood | 39 (36-61) | 40 (35-61) |
| :: dual-stack (0.0.0.0 + [::]) | Blood + proxy flags | 32 (31-41) | 34 (31-57) |
| :: dual-stack (0.0.0.0 + [::]) | chrome-headless-shell | 732 (694-753) | 722 (680-777) |

Reading: the ~0.8 s extra appears only for Blood, only with `localhost`, only when the server is IPv4-only. localhost resolves to ::1 first here; with nothing listening on ::1 Blood takes ~0.8 s before it reaches 127.0.0.1. chrome-headless-shell shows no gap. Not a DNS-lookup cost, as our page first said. The original session did not record how its server was bound; the ~1 s it saw matches the IPv4-only row.
