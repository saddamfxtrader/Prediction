from t6 import *
from numba import njit
@njit(cache=True)
def hold(u,d,a,b):
    s=np.zeros(len(u),np.int8); w=0
    for i in range(len(u)):
        if w==1 and u[i]<b: w=0
        if w==-1 and d[i]<b: w=0
        if w==0: w=1 if u[i]>=a else -1 if d[i]>=a else 0
        s[i]=w
    return s
@njit(cache=True)
def em(x,n):
    a=2/(n+1); y=x.copy()
    for i in range(1,len(x)): y[i]=y[i-1]+a*(x[i]-y[i-1])
    return y
def find(P,want,n,gap):
    Q=[(em(p[:,0],n),em(p[:,1],n)) for p in P]; lo,hi=.45,.97
    for _ in range(11):
        t=(lo+hi)/2; q=many(lambda j:hold(*Q[j],t,t-gap)); lo,hi=(t,hi) if prec(q)<want else (lo,t)
    return hi,many(lambda j:hold(*Q[j],hi,hi-gap))
if __name__=='__main__':
    P=probs('-small-tiny'); qc=many(lambda j:NOW[j][0]); qs=many(lambda j:NOW[j][1]); print('CARD now ',row(qc)); print('CONF now ',row(qs))
    for nm,q0 in (('CONF',qs),('CARD',qc)):
        for n in (1,3,6):
            for gap in (0,.06,.12,.2):
                t,q=find(P,prec(q0),n,gap); print(nm,'smooth',n,'gap',gap,f'on {t:.3f}',row(q),flush=True)
    print('calibration: said -> was (mean of both yardsticks), by year')
    for lo in np.arange(.3,.95,.05):
        o=[]
        for k,u,p,r,n in R:
            p=P[0 if n=='2022' else 1]; a,b=r; x=np.concatenate([p[a:b,0],p[a:b,1]]); y=np.concatenate([(k.A[2][a:b]==1)*.5+(k.B[2][a:b]==1)*.5,(k.A[2][a:b]==-1)*.5+(k.B[2][a:b]==-1)*.5]); m=(x>=lo)&(x<lo+.05); o.append(f'{100*x[m].mean():.0f}->{100*y[m].mean():.1f}')
        print('  ',' '.join(o))
