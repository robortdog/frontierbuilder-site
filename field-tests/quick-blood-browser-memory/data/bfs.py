import json, os, sys, collections
d = sys.argv[1]
start = 'index.html'
seen = {start}; q = collections.deque([start]); order=[]
def jsonfor(page):
    if page == 'index.html':
        import re
        m = re.search(r"loadAmiibo\('([^']+)'\)", open(os.path.join(d,page),encoding='utf-8').read()); return m.group(1)
    return page.replace('.html','.json')
while q:
    p = q.popleft(); order.append(p)
    j = json.load(open(os.path.join(d, jsonfor(p)), encoding='utf-8'))
    links = [j['prev'], j['next']] + [k+'.html' for k in j['list']]
    for l in links:
        if l not in seen and os.path.exists(os.path.join(d,l)):
            seen.add(l); q.append(l)
print(len(order), file=sys.stderr)
print('\n'.join(order))
