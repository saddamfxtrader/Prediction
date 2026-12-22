"""how long before the ✓ the 70 % hint is there, how often no ✓ follows, and how often the hint's side is right, for hints held down to 70, 65, 60 %. OUT=<file> json"""
import os,json; from count import *; import io
res={}
for name,span,a,b in (('2021','s1','2021-01-04','2021-12-31'),('2022','a','2022-01-04','2022-12-31'),('2023','s2','2023-01-04','2023-12-31'),('2024','b','2024-01-06','2024-12-31'),('2025, 11 months','b','2025-01-01','2025-12-01'),('Dec25-May26','b','2025-12-04','2026-05-31')):
    k,u=load(span,'M5'),load(span,'M15'); z=np.fromfile(f'{D}/{span}-M5.sure',np.float32).reshape(-1,3,3); r=when(k,a,b); i,j=r; c,_=card(k,u); p=np.round(100*np.where(c>0,z[:,2,0],z[:,2,1])); ok=np.where(z[:,2,2]!=0,c,0).astype(int); q=res[name]={}
    for off in (70,65,60):
        s=held(c.astype(int),p,70,off); s=np.where(ok!=0,ok,s).astype(np.int8); x=tell(s,k,'main',r,show=False,H=(12,)); q[f'held to {off}']=dict(lit=round(x['lit'],1),right=round(sum(x['right'])/2,1),opposite=round(sum(x['opp'])/2,1))
    s=held(c.astype(int),p,70,65); s=np.where(ok!=0,ok,s)[i:j]; o=ok[i:j]; cc=c[i:j]; w=[]; last=0; lastat=-10**9
    for x,y,d in runs(o): # every ✓ that would sound: candles since the first hint of the same side, a break of an hour ends the count
        if last!=d or x-lastat>12:
            f=x; g=0; n=x
            while n>0 and g<=12 and cc[n]!=-d:
                n-=1
                if s[n]==d: f=n; g=0
                else: g+=1
            w.append(x-f)
        last=d; lastat=y
    w=np.array(w); q['before the ✓ that sounds']=dict(together=round(100*np.mean(w==0)),upTo15min=round(100*np.mean((w>0)&(w<=3))),upTo1h=round(100*np.mean((w>3)&(w<=12))),longer=round(100*np.mean(w>12)),medianMinutes=5*float(np.median(w)))
    print(name,q)
if os.environ.get('OUT2'): json.dump(res,open(os.environ['OUT2'],'w'),indent=1)
