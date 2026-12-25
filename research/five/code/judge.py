"""the locked model's signals with a fixed bar: judge.py"""
import sys,os; from lib import *; import datetime as dt; rng=np.random.default_rng(1); F=[np.load(f'fw-{f}.npz') for f in range(7) if os.path.exists(f'fw-{f}.npz')]
def bar(z,per=76): g=withtrend(z['p'],z['k']); q=np.sort(np.abs(z['p'][g]))[::-1]; return q[int(per*len(np.unique(day[z['k']])))]
def show(nm,k,sd,days):
    w,l=sd*s5[k],sd*s60[k]; f=lambda z:100*(z[np.isfinite(z)&(z!=0)]>0).mean(); D=np.unique(day[k]); a=np.array([(w[day[k]==d]>0).sum() for d in D]); m=np.array([((w[day[k]==d]!=0)).sum() for d in D]); b=[(lambda i:a[i].sum()/m[i].sum())(rng.integers(0,len(D),len(D))) for _ in range(1000)]; p=f(w)/100; q=f(l)/100; mo=np.array([dt.datetime.fromtimestamp(t/1000,dt.UTC).strftime('%y-%m') for t in T[k]]); end=0; run=mx=0; one=[]
    for t,v in zip(T[k],w):
        if t<end or v==0: continue
        end=t+305e3; one.append(v>0); run=0 if v>0 else run+1; mx=max(mx,run)
    print(f'{nm}: {len(k)} signals, {len(k)/days:.0f}/day, {100*p:.1f} ({100*np.quantile(b,.025):.1f}-{100*np.quantile(b,.975):.1f}) | a minute late {100*q:.1f} | PF {p/(1-p):.2f}/{q/(1-q):.2f} | one at a time {len(one)/days:.0f}/day {100*np.mean(one):.1f}, {mx} losses in a row | '+' '.join(f'{x} {f(w[mo==x]):.0f}/{f(l[mo==x]):.0f} ({(mo==x).sum()})' for x in np.unique(mo)))
K=[];P=[];TH=[]
for i in range(1,len(F)):
    th=bar(F[i-1]); k,p=F[i]['k'],F[i]['p']; g=withtrend(p,k)&(np.abs(p)>=th); K.append(k[g]);P.append(np.sign(p[g])); TH.append(round(float(th),4))
print('bars',TH)
if __name__=='__main__':
    k=np.concatenate(K[:5]); sd=np.concatenate(P[:5]); g=T[k]>=ms('2025-10-01'); show('Oct 2025-Jun 2026',k[g],sd[g],273); show('with September',k,sd,303)
    if len(K)>5: show('1-13 July 2026',K[5],P[5],13)
    if os.path.exists('fw-old.npz'): z=np.load('fw-old.npz'); g=withtrend(z['p'],z['k'])&(np.abs(z['p'])>=TH[0]); show('never learned again after August 2025',z['k'][g],np.sign(z['p'][g]),303)
    M=json.load(open('marks.json')); on={}
    for t,s,kind,q in M:
        for j in range(5): on[t+j*6e4]=(s,kind)
    st=np.array([(lambda x:0 if x is None else (1 if x[1]=='dip' else 2)*x[0])(on.get(t)) for t in T[k]]); same=st*sd
    for nm,q in (('no mark',same==0),('DIP on, same side',same==1),("DON'T CHASE on, same side",same==2),('DIP on, other side',same==-1),("DON'T CHASE on, other side",same==-2)):
        if q.sum(): show(nm,k[q],sd[q],303)
