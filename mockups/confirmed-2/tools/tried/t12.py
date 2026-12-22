import sys; sys.argv=['x','m1']
import t9; from t9 import *
now=lambda k,p,j:np.where(k.st[:,j,4]>=2,k.st[:,j,1],0).astype(np.int8)
ALL=list(t9.PL)
for d in DEP:
    t9.PL[:]=[x for x in ALL if x[1]==d]; a=allp(now); pr(d+' now',a); W=a.mean(0)[1,0]
    for on in ((.72,.74,.76,.78) if d!='main' else (.66,.68,.70,.72)): x=allp(lambda k,p,j:same(hold(p[:,0]-2*p[:,1],p[:,1]-2*p[:,0],on,on-.12),k,j)); pr(f'  on {on}',x)
