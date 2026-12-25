# A second counting of bet5, written apart from it: prices straight from the monthly zips.
import json,zipfile,glob,datetime,sys
B='/tmp/claude-0/s/721569443474/scratchpad/'; O={};C={}
U=datetime.timezone.utc
for f in sorted(glob.glob(B+'old/raw/BTCUSDT-1m-202[34]-*.zip')+glob.glob(B+'smc/raw/BTCUSDT-1m-2024-12.zip')+glob.glob(B+'smc/raw/BTCUSDT-1m-2025-0*.zip')):
    z=zipfile.ZipFile(f)
    for l in z.read(z.namelist()[0]).decode().splitlines():
        p=l.split(',',5)
        if p[0].isdigit():
            t=int(p[0]); t=t//1000 if t>10**14 else t; O[t]=float(p[1]); C[t]=float(p[4])
S={}
for p in range(4):
    for x in json.load(open(f'st-BTC-{p}.json')): S.setdefault(x['d'],{})[x['T']]=x
res={k:[0,0,0,0,0] for k in 'কখগঘঙ'}
def ck(x): return x['g']!=0 and x['b']>=5
for d,s in S.items():
    for T,x in s.items():
        if T<d or x.get('gap') or not x['g']: continue
        r=[]
        for q in (0,60000):
            a=O.get(T+q); b=C.get(T+q+240000); r.append(None if a is None or b is None else (b>a)-(b<a))
        if None in r: continue
        kind=x.get('k'); st=[]
        if ck(x): st.append('ক' if kind=='dip' else 'খ')
        elif kind!='chase': st.append('ঘ')
        if kind=='chase': st.append('ঙ')
        prev=[s.get(T-300000*i) for i in range(1,13)]
        if all(y and not y.get('gap') for y in prev) and x['mi']==x['g']!=prev[0]['mi']:
            for y in prev:
                if y['g']!=x['g']: break
                if ck(y): st.append('গ'); break
        for k in st:
            e=res[k]; e[0]+=1; e[1]+=r[0]==x['g']; e[2]+=r[0]!=0; e[3]+=r[1]==x['g']; e[4]+=r[1]!=0
for k,e in res.items(): print(k,e[0],e[1],'of',e[2],round(100*e[1]/e[2],1),'|',e[3],'of',e[4],round(100*e[3]/e[4],1))
