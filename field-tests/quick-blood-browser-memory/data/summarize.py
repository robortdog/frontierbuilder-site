import csv, statistics as st, sys
rows = list(csv.DictReader(open(sys.argv[1])))
by = {}
for r in rows: by.setdefault(r['engine'], []).append(r)
keys = ['wall_ms', 'cpu_ms', 'peak_tree_ws_mb', 'peak_tree_private_ws_mb', 'peak_job_commit_mb']
med = {}
for e, rs in by.items():
    med[e] = {k: st.median(float(r[k]) for r in rs) for k in keys}
    print(e, 'n=%d' % len(rs), {k: (round(med[e][k], 1), [float(r[k]) for r in rs]) for k in keys})
eng = [e for e in med if e != 'chrome']
if 'chrome' in med:
    for e in eng:
        print('chrome /', e, {k: round(med['chrome'][k] / med[e][k], 2) for k in keys})
