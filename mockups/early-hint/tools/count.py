"""how often the card would show the 70 % hint, how often it would sound, and what a small hold changes. M5 card, the app's own answers (../confirmed-2/tools/truth.mjs).
python count.py (in the folder of the candles, lab.py beside it) → prints, OUT=<file> json. June .. November 2026 is not in it."""
import os,json,numpy as np
from lab import *
def runs(x):
    e=np.where(np.diff(x)!=0)[0]+1; e=np.concatenate([[0],e,[len(x)]]); return [(a,b,int(x[a])) for a,b in zip(e[:-1],e[1:]) if x[a]]
def held(c,p,on,off):
    s=np.zeros(len(c),int)
    for i in range(1,len(c)):
        if c[i] and (p[i]>=on or (s[i-1]==c[i] and p[i]>=off)): s[i]=c[i]
    return s
if __name__=='__main__':
    out={}
    for name,span,a,b in (('2021','s1','2021-01-04','2021-12-31'),('2022','a','2022-01-04','2022-12-31'),('2023','s2','2023-01-04','2023-12-31'),('2024','b','2024-01-06','2024-12-31'),('2025, 11 months','b','2025-01-01','2025-12-01'),('Dec25-May26','b','2025-12-04','2026-05-31')):
        k,u=load(span,'M5'),load(span,'M15'); z=np.fromfile(f'{D}/{span}-M5.sure',np.float32).reshape(-1,3,3); i,j=when(k,a,b); c,_=card(k,u); p=np.round(100*np.where(c>0,z[:,2,0],z[:,2,1])); ok=np.where(z[:,2,2]!=0,c,0).astype(int); c,p,ok=c[i:j].astype(int),p[i:j],ok[i:j]; days=(j-i)/288; q=out[name]={}
        for off in (70,65,60):
            s=held(c,p,70,off); s=np.where(ok!=0,ok,s); r=runs(s); L=np.array([y-x for x,y,_ in r]); hit=[(ok[x:y]==d).any() for x,y,d in r]; first=[int(np.argmax(ok[x:y]==d)) for x,y,d in r if (ok[x:y]==d).any()]
            q[f'70 on, under {off} off']=dict(perDay=round(len(r)/days,1),share=round(100*np.mean(s!=0),1),medianCandles=float(np.median(L)),oneCandle=round(100*np.mean(L==1)),becomesConfirmed=round(100*np.mean(hit)),startsConfirmed=round(100*np.mean([f==0 for f in first])),medianWait=float(np.median([f for f in first if f])))
        r=runs(ok); L=np.array([y-x for x,y,_ in r]); q['CONFIRMED']=dict(perDay=round(len(r)/days,1),medianCandles=float(np.median(L)),oneCandle=round(100*np.mean(L==1)))
        for rule in ('every','once per side','not within 1 h of the last','not within 2 h of the last'):
            n=0; last=-10**9; side=0; at=[]
            for x,y,d in r:
                new=side!=d or rule=='every'
                if rule=='once per side': new=side!=d or (c[last:x]!=d).any()
                if rule.startswith('not'): new=side!=d or x-last>(12 if '1 h' in rule else 24)
                if new: n+=1; at.append(x)
                side=d; last=x if rule=='once per side' else y
            g=np.bincount(np.array(at)//288,minlength=int(days)); q['sound, '+rule]=dict(perDay=round(n/days,1),quietDays=round(100*np.mean(g==0)),busiestDay=int(g.max()))
        print(name); [print('   ',x,y) for x,y in q.items()]
    if os.environ.get('OUT'): json.dump(out,open(os.environ['OUT'],'w'),indent=1)
