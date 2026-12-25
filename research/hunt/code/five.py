import numpy as np; from strictlib import pick; from money import report
o=np.load('d/ml5.npy'); o=o[np.argsort(o[:,0],kind='stable')]; T,ci,p,y0,y1,main,card=o.T; N=['BTC','ETH','SOL','BNB','XRP']; sd=np.sign(p); q=np.abs(p); tr=(sd*main>=0)&(sd*card>=0); days=len(np.unique(T//86400))-30
def pickm(coins,per,mask):
    # one shared bar for all coins, from the 30 days before; each minute-coin is its own signal
    m=np.isin(ci,coins)&mask; day=(T//86400).astype(int); D=np.unique(day); out=[]
    for n,d in enumerate(D[30:]):
        if n%5==0: h=q[(day<d)&(day>=d-30)&m]; thr=np.sort(h)[::-1][min(per*30,len(h)-1)]
        out.append(np.flatnonzero((day==d)&m&(q>=thr)))
    return np.concatenate(out)
def line(nm,k):
    w0=np.sign(np.nan_to_num(sd[k]*y0[k])); w1=np.sign(np.nan_to_num(sd[k]*y1[k])); f=lambda w:100*(w[w!=0]>0).mean(); print(f'{nm}: {len(k)/days:.0f}/day, at once {f(w0):.1f}, a minute late {f(w1):.1f}',end='  '); print(' '.join(f'{N[int(c)]} {f(w0[ci[k]==c]):.0f} ({(ci[k]==c).sum()/days:.0f})' for c in np.unique(ci[k])))
for per in (5,20,75,150):
    for t,mk in (('trend side',tr),('any side',np.ones(len(T),bool))):
        line(f'five coins, {t} [{per}]',pickm([0,1,2,3,4],per,mk)); line(f'   BTC alone, {t} [{per}]',pickm([0],per,mk))
    line(f'   without BNB, trend side [{per}]',pickm([0,1,2,4],per,tr))
