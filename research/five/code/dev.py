import sys; from lib import *; k=np.flatnonzero((T>=ms('2025-01-01'))&(T<ms('2025-09-01'))); V={'A 2023-24':('2023-01-01',{}),'B 2021-24':('2021-01-15',{}),'C average target':('2021-01-15',dict(target='avg')),'D 15 leaves':('2021-01-15',dict(leaves=15,trees=500,seed=2)),'E with Micro/Middle/Main':('2021-01-15',dict(extra=True)),'F 31 bins':('2021-01-15',dict(bins=31)),'G A+avg+15':('2023-01-01',dict(target='avg',leaves=15,trees=500))}
for q in sys.argv[1:]:
    for nm,(a,kw) in V.items():
        if nm[0]==q: t=time.time(); m=M(a,'2025-01-01',**kw); p=m(k); np.save(f'dev-{q}.npy',p); print(nm,table(p,k),round(time.time()-t),'s',flush=True)
