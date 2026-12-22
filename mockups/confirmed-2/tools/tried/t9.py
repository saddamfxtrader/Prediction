import sys
from one import *
av=lambda a:sum(a)/2; G=dict(lit=lambda x:x['lit'],right=lambda x:av(x['right']),opp=lambda x:av(x['opp']),quiet=lambda x:av(x['quiet']),stay=lambda x:x['stay'],day=lambda x:x['day'],reach=lambda x:av(x['reach']),late=lambda x:av(x['late']),gone=lambda x:av(x['gone']))
PL=[(tf,d) for tf in ('M5','M15') for d in DEP]+([('M1',d) for d in DEP] if len(sys.argv)>1 else []); DT={}
for tf in {a for a,_ in PL}: DT[tf]=spans(tf)[0]
FD={(tf,d):[np.load(f'f-{s}-{tf}-{d}.npy').astype(float) for s in 'ab'] for tf,d in PL}
def rg(tf,d):
    sp=DT[tf]; P=FD[(tf,d)]; k0,k=sp[0][0],sp[1][0]; L=sp[1][2]; v=sp[1][3]; return [(k,P[1],L[1]),(k,P[1],v)] if tf=='M1' else [(k0,P[0],sp[0][2][0]),(k,P[1],L[0]),(k,P[1],L[1]),(k,P[1],v)]
def allp(f): # f(k,p,j) -> signal; mean over places of (learn mean, val)
    o=[]
    for tf,d in PL:
        q=[tell(f(k,p,DEP[d]),k,d,r,show=False,H=(12,)) for k,p,r in rg(tf,d)]; o.append([[np.mean([g(x) for x in q[:-1]]),g(q[-1])] for g in G.values()])
    return np.array(o)
pr=lambda n,x:print(f'{n:34s}',' '.join(f'{g} {a:5.1f}|{b:5.1f}' for g,(a,b) in zip(G,x.mean(0))),flush=True)
same=lambda s,k,j:np.where(s==k.st[:,j,1],s,0).astype(np.int8)
if __name__=='__main__':
    now=allp(lambda k,p,j:np.where(k.st[:,j,4]>=2,k.st[:,j,1],0).astype(np.int8)); pr('now',now); W=now.mean(0)[1,0]
    for lam in (0,1,2,4):
        for gap in (0,.06):
            lo,hi=.3,.97
            for _ in range(8):
                t=(lo+hi)/2; x=allp(lambda k,p,j:same(hold(p[:,0]-lam*p[:,1],p[:,1]-lam*p[:,0],t,t-gap*(1+lam/2)),k,j)); lo,hi=(t,hi) if x.mean(0)[1,0]<W else (lo,t)
            pr(f'up - {lam} x down, gap {gap}: {hi:.3f}',x)
    # the chance, and the swing of the depth's own size on the same way / price near its best
    for nm,cond in (('own swing same way',lambda z:z[:,0]),):
        pass
