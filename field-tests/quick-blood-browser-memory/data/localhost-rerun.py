"""Rerun for issue 618: localhost vs 127.0.0.1, same page, identical flags, 10 fetches each.
Server: python http.server bound to 127.0.0.1 only, then to :: (http.server DualStackServer, IPV6_V6ONLY=0 -> IPv6 + IPv4).
One process per fetch; wall time of the whole process is recorded.
  blood : blood-browser links -j 1 --wait-until load --wait-for "#nav a" http://HOST:8766/amiibo/index.html
  blood-proxyflags : same + --proxy http://127.0.0.1:9 --no-proxy localhost,127.0.0.1 (flags used in the original crawl)
  chrome: chrome-headless-shell --headless --disable-gpu --no-first-run --user-data-dir=<tmp> --dump-dom URL
"""
import subprocess, time, json, os, sys, statistics, tempfile, shutil, socket
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
BLOOD = os.path.join(ROOT, "bin", "blood-browser-windows-x64.exe")
SHELL = os.path.expandvars(r"%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1255\chrome-headless-shell-win64\chrome-headless-shell.exe")
DOC = os.path.join(ROOT, "corpus", "demo", "public")
OUT = os.path.join(ROOT, "rerun-localhost"); PORT = 8766; N = 10
PATH = "/amiibo/index.html"

def cmd(engine, host):
    url = f"http://{host}:{PORT}{PATH}"
    if engine == "blood": return [BLOOD, "links", "-j", "1", "--wait-until", "load", "--wait-for", "#nav a", url], None
    if engine == "blood-proxyflags": return [BLOOD, "links", "-j", "1", "--wait-until", "load", "--wait-for", "#nav a", "--proxy", "http://127.0.0.1:9", "--no-proxy", "localhost,127.0.0.1", url], None
    d = tempfile.mkdtemp(prefix="chs-")
    return [SHELL, "--headless", "--disable-gpu", "--no-first-run", f"--user-data-dir={d}", "--dump-dom", url], d

def listen_info():
    r = subprocess.run(["netstat", "-ano", "-p", "TCP"], capture_output=True, text=True).stdout
    r6 = subprocess.run(["netstat", "-ano", "-p", "TCPv6"], capture_output=True, text=True).stdout
    return [l.strip() for l in (r + r6).splitlines() if f":{PORT} " in l and "LISTENING" in l]

rows = []
for bind in ["127.0.0.1", "::"]:
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", bind, "--directory", DOC], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    li = listen_info(); print("bind", bind, li, flush=True)
    for engine in ["blood", "blood-proxyflags", "chrome"]:
        for host in ["localhost", "127.0.0.1"]:
            for i in range(N + 1):  # i=0 warm-up, not counted
                c, tmp = cmd(engine, host); t = time.perf_counter()
                p = subprocess.run(c, capture_output=True, timeout=60)
                ms = (time.perf_counter() - t) * 1000
                ok = p.returncode == 0 and (b"amiibo" in p.stdout.lower() or b"href" in p.stdout.lower())
                if tmp: shutil.rmtree(tmp, ignore_errors=True)
                rows.append({"bind": bind, "listening": li, "engine": engine, "host": host, "i": i, "warmup": i == 0, "ms": round(ms, 1), "rc": p.returncode, "ok": ok, "stdout_bytes": len(p.stdout), "stderr": p.stderr.decode(errors="replace")[-300:]})
            ms = [r["ms"] for r in rows if r["bind"] == bind and r["engine"] == engine and r["host"] == host and not r["warmup"]]
            print(bind, engine, host, "median", round(statistics.median(ms)), "min", min(ms), "max", max(ms), "ok", sum(r["ok"] for r in rows if r["bind"] == bind and r["engine"] == engine and r["host"] == host and not r["warmup"]), flush=True)
    srv.terminate(); srv.wait()
with open(os.path.join(OUT, "fetches.jsonl"), "w") as f:
    for r in rows: f.write(json.dumps(r) + "\n")
