"""every family's numbers for one place (timeframe, depth), kept on disk. argv: tf depth [family ...]"""
import os,sys,json,time; os.environ['SEAL']='open'
from methods import *
COIN=bool(os.environ.get('COIN')); OUT='r100x' if COIN else 'r100'
DEV=[('s1','2021-01-06','2022-01-01'),('a','2022-01-06','2023-01-01'),('s2','2023-01-06','2024-01-01'),('b','2024-01-06','2025-01-01'),('b','2025-01-01','2025-12-01')]; CHK=('b','2025-12-04','2026-05-31')
# one minute candles: two blocks of about two months of every year are enough and cost a third
M1P=[('s1','2021-03-01','2021-05-01'),('s1','2021-09-01','2021-11-01'),('a','2022-03-01','2022-05-01'),('a','2022-09-01','2022-11-01'),('s2','2023-03-01','2023-05-01'),('s2','2023-09-01','2023-11-01'),('b','2024-03-01','2024-05-01'),('b','2024-09-01','2024-11-01'),('b','2025-03-01','2025-05-01'),('b','2025-09-01','2025-11-01')]; M1C=('b','2026-02-01','2026-04-01')
def cut(k,a,b):
    q=Tf(); q.span,q.tf,q.n=k.span,k.tf,b-a
    for n in ('t','o','h','l','c','v','nt','tb','fc','fv','fnt','ftb','ref','st'): setattr(q,n,np.ascontiguousarray(getattr(k,n)[a:b]))
    q.A=[x[a:b] for x in k.A]; q.B=[x[a:b] for x in k.B]; return q
def parts(tf):
    """[(candles, first, end, year, check?)], 2500 candles of run-up before first"""
    P=[(*x,False) for x in (M1P if tf=='M1' else DEV)]+[(*(M1C if tf=='M1' else CHK),True)]; K={}; out=[]
    for s,a,b,c in P:
        if s not in K: K[s]=load(('x' if COIN else '')+s,tf)
        a=a.replace('-01-06','-01-13') if tf=='M15' else a; i,j=when(K[s],a,b); r0=np.where(np.isfinite(K[s].ref)&(K[s].ref>0))[0][0]; g=max(r0,i-2500); e=min(K[s].n,j+400); out.append((cut(K[s],g,e),i-g,j-g,2026 if c else int(a[:4]),c))
    return out
if __name__=='__main__':
    tf,d=sys.argv[1:3]; fs=sys.argv[3:]; t0=time.time(); O={}; M={}
    for k,a,b,y,c in parts(tf):
        F=fams(k,d,fs or None)
        if not fs or 'rel' in fs: X,s,n=rel(k,d); F['rel']=({x:X[:,i] for i,x in enumerate(n) if s[i]<0},{x:X[:,i] for i,x in enumerate(n) if s[i]>0})
        for f,(S,P) in F.items():
            X=np.column_stack([S[x] for x in S]+[P[x] for x in P])[a:b]; bad=~np.isfinite(X); assert bad.mean()<.001,(f,bad.mean()); X[bad]=0; O.setdefault(f,[]).append(X.astype(np.float32)); M[f]=[list(S),list(P)]
        if not fs: O.setdefault('truth',[]).append(np.column_stack([k.A[DEP[d]],k.B[DEP[d]]])[a:b]); O.setdefault('px',[]).append(np.column_stack([k.c,k.ref])[a:b]); O.setdefault('t',[]).append(np.column_stack([np.full(b-a,y),k.t[a:b]]))
    for f,x in O.items(): np.save(f'{OUT}/{tf}-{d}-{f}.npy',np.concatenate(x))
    for f in M: json.dump(M[f],open(f'{OUT}/{f}-{tf}-{d}.json','w'))
    print(tf,d,round(time.time()-t0),{f:np.concatenate(x).shape for f,x in O.items()} if tf=='M15' and d=='main' else '')
