"""the hint by itself: only the candles that show the hint's look and not the ✓, by the very rule of ../lib/rules.js (on at 70, off under 65, a ✓ keeps it). python alone.py <year name>, one json line"""
import sys,json,io,contextlib
with contextlib.redirect_stdout(io.StringIO()): from count import *
SPAN={'2021':('s1','2021-01-04','2021-12-31'),'2022':('a','2022-01-04','2022-12-31'),'2023':('s2','2023-01-04','2023-12-31'),'2024':('b','2024-01-06','2024-12-31'),'2025, 11 months':('b','2025-01-01','2025-12-01'),'Dec25-May26':('b','2025-12-04','2026-05-31')}
name=sys.argv[1]; span,a,b=SPAN[name]; k,u=load(span,'M5'),load(span,'M15'); z=np.fromfile(f'{D}/{span}-M5.sure',np.float32).reshape(-1,3,3); r=when(k,a,b); i,j=r; c,_=card(k,u); c=c.astype(int); p=np.round(100*np.where(c>0,z[:,2,0],z[:,2,1])); ok=np.where(z[:,2,2]!=0,c,0).astype(int)
level=np.zeros(len(c),int)
for n in range(1,len(c)): level[n]=0 if not c[n] else 2 if ok[n] else 1 if p[n]>=70 or (level[n-1] and c[n-1]==c[n] and p[n]>=65) else 0
out={}
for what,s in (('hint alone',np.where(level==1,c,0)),('hint or CONFIRMED',np.where(level>0,c,0)),('CONFIRMED',ok),('plain side, under the hint',np.where(level==0,c,0))):
    x=tell(s.astype(np.int8),k,'main',r,show=False,H=(12,)); out[what]=dict(lit=round(float(x['lit']),1),right=round(float(sum(x['right'])/2),1),opposite=round(float(sum(x['opp'])/2),1))
print(json.dumps({name:out}))
