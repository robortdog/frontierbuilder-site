import json, re, sys, unicodedata
def words(t):
    t = unicodedata.normalize('NFC', t or '').lower()
    return re.findall(r"[^\W_]+", t)
def dice(a, b):
    A, B = set(a), set(b)
    return 2*len(A & B)/(len(A)+len(B)) if A or B else 1.0
# Blood prints JSON Lines in input order with the FINAL url (after redirects), so match by position.
bl = [json.loads(l) for l in open(sys.argv[1], encoding='utf-8') if l.strip()]
cl = [json.loads(l) for l in open(sys.argv[2], encoding='utf-8') if l.strip()]
rows = []
for u, bj, cj in zip([x.rstrip('/') for x in open(sys.argv[3]).read().split()], bl, cl):
    bt = bj.get('content') if isinstance(bj.get('content'), str) else (bj.get('data') if isinstance(bj.get('data'), str) else '')
    bw, cw = words(bt), words(cj.get('text', ''))
    rows.append(dict(url=u, b_final=bj.get('url'), b_title=bj.get('title'), c_title=cj.get('title'), b_status=bj.get('status'), b_err=(bj.get('error') or bj.get('code') or '') , b_words=len(bw), c_words=len(cw), c_err=cj.get('err'), dice=round(dice(bw, cw), 3), ratio=round(len(bw)/len(cw), 2) if cw else None))
for r in rows: print(json.dumps(r))
ok = [r for r in rows if r['c_words'] >= 30]
import statistics as st
print('SUMMARY', json.dumps(dict(pages=len(rows), chrome_ok=len(ok), median_dice=st.median(r['dice'] for r in ok), dice_ge_0_8=sum(r['dice'] >= 0.8 for r in ok), dice_lt_0_5=sum(r['dice'] < 0.5 for r in ok), blood_empty=sum(r['b_words'] < 10 for r in rows), chrome_empty=sum(r['c_words'] < 10 for r in rows), median_word_ratio=st.median(r['ratio'] for r in ok if r['ratio'] is not None))))
