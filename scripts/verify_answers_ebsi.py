# © 2026 김용현
"""모든 시험의 답을 EBSi 해설지 정답표와 대조한다. 자료는 고치지 않고 다른 곳만 알려 준다.

2026-12-25: 시험 16개의 답이 통째로 다른 해 시험 것이던 결함을 이것으로 찾았다.
새 시험을 넣은 뒤 프로젝트 폴더에서 돌린다. 처음에는 해설지를 내려받느라 몇 분 걸린다.
글자가 없는 스캔본 해설지 등은 '못 읽음'으로 나오니 메가스터디 정답이나 그림으로 확인한다.

    python scripts/verify_answers_ebsi.py
"""
import json,glob,os,re,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
import fitz
sys.stdout.reconfigure(encoding='utf-8')
C={c:i+1 for i,c in enumerate('①②③④⑤')}
D='C:/Users/Public/tmp/tongsarang_answers/'; os.makedirs(D,exist_ok=True)
def get(u):
    p=D+u.split('/01exam/')[1].replace('/','_')
    if not os.path.exists(p):
        for i in range(3):
            try:
                b=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=60).read()
                if b[:4]==b'%PDF': open(p,'wb').write(b); break
            except Exception as e: pass
    return p
def pairs(t,N):
    a={}
    for m in re.finditer(r'(?<![0-9])(\d{1,2})\s*[.번]?\s*([①②③④⑤])',t):
        n=int(m[1])
        if 1<=n<=N and n not in a: a[n]=C[m[2]]
        if len(a)==N: return [a[i] for i in range(1,N+1)]
def parse(p,N):
    try: d=fitz.open(p)
    except Exception: return None
    t=re.sub(r'\s+',' ',' '.join(x.get_text() for x in d))
    for i,ch in enumerate('⓵⓶⓷⓸⓹'): t=t.replace(ch,'①②③④⑤'[i])
    h=t[:1200]
    r=pairs(h,N) or pairs(t,N)
    if not r:
        nums=[int(x) for x in re.findall(r'(?<!\d)(\d{2})\.',h)][:N]
        cs=re.findall('[①②③④⑤]',h)[:N]
        if nums==list(range(1,N+1)) and len(cs)==N: r=[C[c] for c in cs]
    if r: return r
    # 해설마다 '정답 ③' 이 붙은 형식
    s=re.findall(r'정답\s*:?\s*([①②③④⑤])',t)
    if len(s)==N: return [C[x] for x in s]
    # 번호 줄과 답 줄이 따로인 표
    s=re.match(r'.{0,400}?((?:[①②③④⑤]\s*){5,})',t)
    x=re.findall(r'[①②③④⑤]',t[:700])
    return None
jobs=[]
for p in sorted(glob.glob('public/data/해설/*.json')):
    s=os.path.basename(p)[:-5]
    e=json.load(open(p,encoding='utf-8'))['exams']
    d=json.load(open(f'public/data/{s}.json',encoding='utf-8'))
    by={}
    for q in d:
        k=f"{q['학년도']}_{q['분류']}"+('_고2' if q.get('학년')=='고2' else '')
        by.setdefault(k,{})[int(q['번호'])]=q['답']
    for k,a in by.items(): jobs.append((s,k,a,e.get(k,{}).get('url')))
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda j: j[3] and get(j[3]),jobs))
ok=0;un=[];bad=[];res={}
for s,k,a,u in jobs:
    if not u: un.append((s,k,'주소 없음')); continue
    N=max(a); r=parse(get(u),N)
    if not r: un.append((s,k,'정답표 못 읽음')); continue
    df=[(n,a.get(n),r[n-1]) for n in range(1,N+1) if str(a.get(n))!=str(r[n-1])]
    if df: bad.append((s,k,df)); res[f'{s}|{k}']=r
    else: ok+=1
print('일치',ok,'못 읽음',len(un)); print(un)
for b in bad: print(b[0],b[1],len(b[2]),b[2])
json.dump(res,open('C:/Users/Public/tmp/tongsarang_answers/bad.json','w',encoding='utf-8'),ensure_ascii=False)
