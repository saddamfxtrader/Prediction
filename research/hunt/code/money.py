"""signals -> what the user asked about: win rate, signals a day, profit factor, losing streak, months; flat $1 and the $1->$2 round; Up/Down pays double. import: report(T, res) with res = +1 / -1 / 0 for each signal in time order"""
import numpy as np, datetime as dt
def report(T,w,name,days,show=True):
    ok=w!=0; T,w=T[ok],w[ok]; n=len(w); p=(w>0).mean(); st=mx=0
    for v in w:
        st=st+1 if v<0 else 0; mx=max(mx,st)
    # $1 then $2: the second trade is the NEXT signal at least 5 minutes after the first (its result must be known)
    pl=[];wn=lo=0;stake=1;end=-1e18;rounds=[];cur=0;bal=0;peak=0;dd=0
    for t,v in zip(T,w):
        if t<end: continue
        end=t+305; g=stake*(1 if v>0 else -1); bal+=g; cur+=g; peak=max(peak,bal); dd=max(dd,peak-bal)
        if v>0 or stake==2: rounds.append((t,cur)); cur=0; stake=1
        else: stake=2
    R=np.array([r for _,r in rounds]); se=1.96*np.sqrt(p*(1-p)/n)*100
    s=f'{name}: {n} signals, {n/days:.0f}/day, win {100*p:.1f} % (+-{se:.1f}), PF {p/(1-p):.2f}, longest losing run {mx}, ${100*(2*p-1):+.1f} per $100 staked'
    r=f'    $1->$2 rounds one at a time: {len(R)} rounds, {len(R)/days:.0f}/day, won {100*(R>0).mean():.1f} % (level = 75.0), PF {R[R>0].sum()/max(1e-9,-R[R<0].sum()):.2f}, total ${bal:+.0f} ({bal/days:+.2f}/day), deepest fall ${dd:.0f}'
    mo=np.array([dt.datetime.fromtimestamp(x,dt.UTC).strftime('%y-%m') for x in T]); rm=np.array([dt.datetime.fromtimestamp(x,dt.UTC).strftime('%y-%m') for x,_ in rounds])
    q='    months: '+' '.join(f'{m} {100*(w[mo==m]>0).mean():.1f}/{100*(R[rm==m]>0).mean():.0f}' for m in np.unique(mo))
    if show: print(s); print(r); print(q,flush=True)
    return p,R
