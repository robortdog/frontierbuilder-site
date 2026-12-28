# Compare per-page extracted links between Blood and Chromium outputs for the same URL list.
import json, sys
def load_blood(p):
    out = {}
    for l in open(p, encoding='utf-8'):
        if not l.strip(): continue
        j = json.loads(l); u = j['url'].split('/')[-1]
        out[u] = sorted(set(x['url'].split('/')[-1] for x in (j.get('data') or [])))
    return out
def load_chrome(p):
    out = {}
    for l in open(p, encoding='utf-8'):
        j = json.loads(l); out[j['url']] = sorted(set(x.split('/')[-1] for x in j['links']))
    return out
b, c = load_blood(sys.argv[1]), load_chrome(sys.argv[2])
urls = open(sys.argv[3]).read().split()
same = sum(1 for u in urls if b.get(u) == c.get(u))
bempty = sum(1 for u in urls if not b.get(u)); cempty = sum(1 for u in urls if not c.get(u))
reach_b = set(x for v in b.values() for x in v) | {'index.html'}; reach_c = set(x for v in c.values() for x in v) | {'index.html'}
print(json.dumps(dict(pages=len(urls), blood_rows=len(b), chrome_rows=len(c), identical_link_sets=same, blood_empty=bempty, chrome_empty=cempty,
  blood_links_total=sum(len(v) for v in b.values()), chrome_links_total=sum(len(v) for v in c.values()),
  reachable_from_blood_links=len(reach_b & set(urls)), reachable_from_chrome_links=len(reach_c & set(urls)),
  diffs=[u for u in urls if b.get(u) != c.get(u)][:10])))
