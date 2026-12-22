"""Only to describe (nothing was chosen with it): how early the card's percent speaks. A side of the card with p % or more beside it, on the same measures as CONFIRMED. python early.py → prints, OUT=<file> json"""
import os,json
from lab import *
av=lambda a:sum(a)/2; out={}
for name,span,a,b in (('2021','s1','2021-01-04','2021-12-31'),('2023','s2','2023-01-04','2023-12-31'),('Dec25-May26','b','2025-12-04','2026-05-31')):
    k,u=load(span,'M5'),load(span,'M15'); z=np.fromfile(f'{D}/{span}-M5.sure',np.float32).reshape(-1,3,3); r=when(k,a,b); c,_=card(k,u); p=np.where(c>0,z[:,2,0],z[:,2,1]); out[name]={}
    for n,s in (('side',c),('60 %',np.where(p>=.6,c,0)),('70 %',np.where(p>=.7,c,0)),('80 %',np.where(p>=.8,c,0)),('CONFIRMED',np.where(z[:,2,2]>0,c,0))):
        x=tell(s.astype(np.int8),k,'main',r,show=False,H=(12,)); q=out[name][n]=dict(lit=round(x['lit'],1),right=round(av(x['right']),1),opposite=round(av(x['opp']),1),reach=round(av(x['reach']),1),late=round(av(x['late']),1),gone=round(av(x['gone']),1)); print(name,n,q)
if os.environ.get('OUT'): json.dump(out,open(os.environ['OUT'],'w'),indent=1)
