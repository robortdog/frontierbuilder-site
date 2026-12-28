"""Blood Browser vs headless Chromium, Windows. Measures the BROWSER process tree inside a Job Object.
Per run: wall_ms, cpu_ms (job user+kernel), peak_job_commit_mb (OS counter: peak private committed memory of the job),
peak_tree_ws_mb (max of 20 ms samples of summed working set), peak_tree_private_ws_mb (summed private working set, closest to PSS-ish
unique memory; sampled), n_procs.
Engines:
  blood  : blood-browser.exe links -j 1 <all urls>   (CLI is browser + crawler in one process; no CDP on Windows)
  chrome : chrome-headless-shell.exe --remote-debugging-port in the job; Node/Playwright driver OUTSIDE the job.
usage: python -I bench.py --engine blood|chrome --reps N --out raw/x.csv [--limit K]
"""
import argparse, csv, ctypes, json, os, shutil, statistics, subprocess, sys, tempfile, threading, time, urllib.request
from ctypes import wintypes
import psutil
k32 = ctypes.WinDLL("kernel32", use_last_error=True)
class IO_COUNTERS(ctypes.Structure):
    _fields_ = [(n, ctypes.c_ulonglong) for n in ("a","b","c","d","e","f")]
class BASIC(ctypes.Structure):
    _fields_ = [("a", ctypes.c_longlong), ("b", ctypes.c_longlong), ("LimitFlags", wintypes.DWORD), ("c", ctypes.c_size_t),
                ("d", ctypes.c_size_t), ("e", wintypes.DWORD), ("f", ctypes.c_size_t), ("g", wintypes.DWORD), ("h", wintypes.DWORD)]
class EXT(ctypes.Structure):
    _fields_ = [("B", BASIC), ("Io", IO_COUNTERS), ("ProcessMemoryLimit", ctypes.c_size_t), ("JobMemoryLimit", ctypes.c_size_t),
                ("PeakProcessMemoryUsed", ctypes.c_size_t), ("PeakJobMemoryUsed", ctypes.c_size_t)]
class ACCT(ctypes.Structure):
    _fields_ = [("TotalUserTime", ctypes.c_longlong), ("TotalKernelTime", ctypes.c_longlong), ("x", ctypes.c_longlong), ("y", ctypes.c_longlong),
                ("PF", wintypes.DWORD), ("TotalProcesses", wintypes.DWORD), ("Active", wintypes.DWORD), ("Term", wintypes.DWORD)]
k32.CreateJobObjectW.restype = wintypes.HANDLE
k32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
k32.QueryInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD, ctypes.c_void_p]
k32.OpenThread.restype = wintypes.HANDLE
k32.ResumeThread.argtypes = [wintypes.HANDLE]; k32.CloseHandle.argtypes = [wintypes.HANDLE]
MB = 1024*1024
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)  # expects ROOT/bin, ROOT/raw (urls.txt from bfs.py, real-urls.txt)
BLOOD = os.environ.get("BLOOD_EXE", os.path.join(ROOT, "bin", "blood-browser-windows-x64.exe"))
SHELL = os.path.expandvars(r"%LOCALAPPDATA%\ms-playwright\chromium_headless_shell-1255\chrome-headless-shell-win64\chrome-headless-shell.exe")
NODE = shutil.which("node")
os.environ.setdefault("PW_CORE", "playwright-core")  # set PW_CORE to a playwright-core install path
BASE = "127.0.0.1:8765/"  # localhost costs about 1 s per page in Blood on Windows (DNS)

def resume(pid):
    for t in psutil.Process(pid).threads():
        h = k32.OpenThread(0x0002, False, t.id)
        if h: k32.ResumeThread(h); k32.CloseHandle(h)

def tree(root):
    ws = pv = 0
    try: procs = [root] + root.children(recursive=True)
    except psutil.Error: return None
    for p in procs:
        try:
            m = p.memory_full_info()  # uss = private working set on Windows
            ws += m.rss; pv += m.uss
        except psutil.Error: pass
    return ws, pv

def start_in_job(args, **kw):
    job = k32.CreateJobObjectW(None, None)
    p = subprocess.Popen(args, creationflags=0x4, **kw)
    k32.AssignProcessToJobObject(job, int(p._handle)); resume(p.pid)
    return job, p

def sampler(root, samples, stop):
    while not stop.is_set():
        r = tree(root)
        if r: samples.append(r)
        time.sleep(0.02)

def job_stats(job):
    e = EXT(); k32.QueryInformationJobObject(job, 9, ctypes.byref(e), ctypes.sizeof(e), None)
    a = ACCT(); k32.QueryInformationJobObject(job, 1, ctypes.byref(a), ctypes.sizeof(a), None)
    return e.PeakJobMemoryUsed/MB, (a.TotalUserTime + a.TotalKernelTime)/10000, a.TotalProcesses

def run_blood(urls, outpath, real=False, tuned=False):
    if real: args = [BLOOD, "text", "-j", "1", "--json"] + urls
    else: args = [BLOOD, "links", "-j", "1"] + (["--wait-until", "load", "--wait-for", "#nav a"] if tuned else []) + ["--proxy", "http://127.0.0.1:9", "--no-proxy", "localhost,127.0.0.1"] + [BASE+u for u in urls]
    assert len(subprocess.list2cmdline(args)) < 32000, "command line too long"
    t0 = time.perf_counter()
    f = open(outpath, "wb")
    job, p = start_in_job(args, stdout=f, stderr=subprocess.PIPE)
    s, stop = [], threading.Event(); th = threading.Thread(target=sampler, args=(psutil.Process(p.pid), s, stop), daemon=True); th.start()
    _, err = p.communicate(timeout=1800); wall = (time.perf_counter()-t0)*1000
    stop.set(); th.join(); f.close()
    commit, cpu, n = job_stats(job); k32.CloseHandle(job)
    return dict(wall_ms=round(wall), exit=p.returncode, err=err.decode("utf-8","replace")[-300:].strip()), s, commit, cpu, n

def run_chrome(urls, outpath, listfile, real=False):
    prof = tempfile.mkdtemp(prefix="bb-chrome-prof-")
    args = [SHELL, "--remote-debugging-port=9333", f"--user-data-dir={prof}", "--no-first-run"] + ([] if real else
            ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost, EXCLUDE 127.0.0.1"]) + ["about:blank"]
    job, p = start_in_job(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    s, stop = [], threading.Event(); th = threading.Thread(target=sampler, args=(psutil.Process(p.pid), s, stop), daemon=True); th.start()
    for _ in range(200):
        try: urllib.request.urlopen("http://127.0.0.1:9333/json/version", timeout=1).read(); break
        except Exception: time.sleep(0.05)
    t0 = time.perf_counter()
    drv = [os.path.join(HERE, "chrome-text.cjs"), "http://127.0.0.1:9333", listfile, outpath] if real else           [os.path.join(HERE, "chrome-crawl.cjs"), "http://127.0.0.1:9333", listfile, "http://"+BASE, outpath]
    d = subprocess.run([NODE] + drv,
                       capture_output=True, timeout=1800)
    wall = (time.perf_counter()-t0)*1000
    try: p.wait(timeout=10)
    except subprocess.TimeoutExpired: p.kill(); p.wait()
    stop.set(); th.join()
    commit, cpu, n = job_stats(job); k32.CloseHandle(job)
    shutil.rmtree(prof, ignore_errors=True)
    return dict(wall_ms=round(wall), exit=d.returncode, err=d.stderr.decode("utf-8","replace")[-300:].strip()), s, commit, cpu, n

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--engine", required=True); ap.add_argument("--reps", type=int, default=3)
    ap.add_argument("--limit", type=int, default=0); ap.add_argument("--out", required=True); a = ap.parse_args()
    real = a.engine.endswith("-real"); tuned = a.engine == "blood-tuned"; eng = a.engine.replace("-real", "").replace("-tuned", "")
    urls = open(os.path.join(ROOT, "raw", "real-urls.txt" if real else "urls.txt")).read().split()
    if a.limit: urls = urls[:a.limit]
    listfile = os.path.join(ROOT, "raw", f"urls-{len(urls)}.txt"); open(listfile, "w").write("\n".join(urls)+"\n")
    rows = []
    for rep in range(a.reps):
        outp = os.path.join(ROOT, "raw", f"out-{a.engine}-{len(urls)}-{rep}.jsonl")
        r, s, commit, cpu, n = (run_blood(urls, outp, real, tuned) if eng == "blood" else run_chrome(urls, outp, listfile, real))
        row = dict(engine=a.engine, pages=len(urls), rep=rep, **r, cpu_ms=round(cpu), peak_job_commit_mb=round(commit,1),
                   peak_tree_ws_mb=round(max(x[0] for x in s)/MB,1) if s else "", peak_tree_private_ws_mb=round(max(x[1] for x in s)/MB,1) if s else "",
                   n_samples=len(s), n_procs=n)
        rows.append(row); print(row, flush=True)
    new = not os.path.exists(a.out)
    with open(a.out, "a", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); 
        if new: w.writeheader()
        w.writerows(rows)
if __name__ == "__main__": main()
