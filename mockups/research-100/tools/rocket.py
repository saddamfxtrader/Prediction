"""MiniRocket (Dempster 2021) read online: 84 fixed kernels, several spacings; share of the last L candles where kernel > bias; a ridge on top, per place"""
import itertools,os; os.environ['SEAL']='open'
import bench as B
from cache import parts
from methods import *
KER=[c for c in itertools.combinations(range(9),3)]
@njit(cache=True)
def ppv(x,D,ker,b,n):
    N=len(x); f=np.zeros(N,np.float32); s=np.zeros(N)
    for i in range(8*D,N):
        z=0.
        for j in range(9): z-=x[i-j*D]
        for j in ker: z+=3*x[i-j*D]
        s[i]=1. if z>b else 0.
    a=0.
    for i in range(N):
        a+=s[i]
        if i>=n: a-=s[i-n]
        f[i]=a/n
    return f
def feats_(k,d,seed=1):
    L=LEN[d]; x=np.cumsum(unit(k)); o=[]; rng=np.random.default_rng(seed)
    for D in sorted({max(1,round(L*q/8)) for q in (.25,.5,1,2)}):
        for ker in KER: b=rng.choice([.0,.5,1.])*np.sqrt(D)*3; w=max(3,int(L*rng.choice([.25,.5,1.]))); o.append(ppv(x,D,ker,b,w)); o.append(ppv(-x,D,ker,b,w))
    return np.column_stack(o)
def run(p):
    o=B.P[p]; X=np.concatenate([feats_(k,p[1])[a:b] for k,a,b,*_ in parts(p[0])]); m=X.shape[1]; sw=np.arange(m).reshape(-1,2)[:,::-1].ravel(); base=np.load('r100/base.npz')[f'{p[0]}-{p[1]}']; Z=np.concatenate([X[:,::2]-X[:,1::2],X[:,::2]+X[:,1::2]],1); s=np.array([-1]*(m//2)+[1]*(m//2),np.float32); Z[:,m//2:]-=Z[:,m//2:].mean(0); u=np.zeros((len(Z),2),np.float32); F=np.where(o.chk,5,o.blk%5); N=np.where(o.near[o.i]>=0,o.near[o.i]%5,-1)
    for f in range(6):
        i=o.i[(F[o.i]!=f)&(N!=f)]; A=np.concatenate([Z[i],Z[i]*s]); Y=np.concatenate([o.Y[i,0],o.Y[i,1]])-.5*(o.Y[i].sum(1).mean()); G=A.T@A+300*np.eye(m,dtype=np.float32); w=np.linalg.solve(G,A.T@Y); j=np.where(F==f)[0]; c=o.Y[i].sum(1).mean()/2; u[j,0]=Z[j]@w+c; u[j,1]=(Z[j]*s)@w+c
    np.save(f'r100/rocket-{p[0]}-{p[1]}.npy',u); return u
if __name__=='__main__':
    import sys,time; t0=time.time(); p=(sys.argv[1],sys.argv[2]); u=run(p); o=B.P[p]; i=~o.chk; print(p,'corr with truth',round(float(np.corrcoef(u[i,0]-u[i,1],o.Y[i,0]-o.Y[i,1])[0,1]),3),'PR88',round(float(np.corrcoef(*(lambda b:(b[i,0]-b[i,1],o.Y[i,0]-o.Y[i,1]))(np.load('r100/base.npz')[f'{p[0]}-{p[1]}']))[0,1]),3),round(time.time()-t0),flush=True)
