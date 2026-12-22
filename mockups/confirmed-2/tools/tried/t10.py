import sys; sys.argv=['x','m1']
from t9 import *
ON,OFF,LAM=.73,.61,2
sure=lambda k,p,j:same(hold(p[:,0]-LAM*p[:,1],p[:,1]-LAM*p[:,0],ON,OFF),k,j)
now=lambda k,p,j:np.where(k.st[:,j,4]>=2,k.st[:,j,1],0).astype(np.int8)
if __name__=='__main__':
    a,b=allp(now),allp(sure)
    for i,(tf,d) in enumerate(PL): pr(f'{tf} {d} now',a[i:i+1]); pr(f'{tf} {d} new',b[i:i+1])
    pr('nine now',a); pr('nine new',b)
    sp=DT['M5']; up=DT['M15']; P=FD[('M5','main')]
    for s,(k,f,L,v),(u,*_),p in zip('ab',sp,up,P):
        c,o=card(k,u); n=np.where(sure(k,p,2)==c,c,0).astype(np.int8)
        for r in L+([v] if v else []):
            print(dt.datetime.fromtimestamp(k.t[r[0]]/1000,dt.timezone.utc).date()); tell(o,k,'main',r,'  card CONFIRMED now'); tell(n,k,'main',r,'  card CONFIRMED new')
            for t in (.6,.7,.8): tell(hold(p[:,0],p[:,1],t,t),k,'main',r,f'  chance {t}')
