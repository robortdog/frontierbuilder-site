# Blood, one process per real URL: peak memory per page (to tell one heavy page from accumulation in a 50-URL batch).
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bench
urls = open(os.path.join(bench.ROOT, 'raw', 'real-urls.txt')).read().split()
out = open(os.path.join(bench.ROOT, 'raw', 'blood-real-perpage.jsonl'), 'w')
for u in urls:
    r, s, commit, cpu, n = bench.run_blood([u], os.path.join(bench.ROOT, 'raw', 'perpage.tmp'), real=True)
    row = dict(url=u, wall_ms=r['wall_ms'], exit=r['exit'], cpu_ms=round(cpu), commit_mb=round(commit, 1),
               ws_mb=round(max(x[0] for x in s)/bench.MB, 1) if s else None, priv_mb=round(max(x[1] for x in s)/bench.MB, 1) if s else None)
    out.write(json.dumps(row) + '\n'); out.flush(); print(row, flush=True)
