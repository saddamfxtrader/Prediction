"""RUN: the running M5 candle, k minutes old, shows a side its closed one has not: is it there when the candle closes? One formula for the three depths: how far the reading is past the limit, in usual candles, against what a price still moves in the time left."""
import numpy as np, os
from fit import load,logit,pr,auc,cal,Z,E
R=os.environ['DATA']+'/'; LEN={'micro':4,'middle':13,'main':55}; NO={'micro':1.0118,'middle':1.0081,'main':0.9669}; ON=.6; OFF={'micro':.2,'middle':0,'main':0}
def close(d):
    a=np.fromfile(f'{R}{d}/m1.f64',dtype=np.float64).reshape(-1,5); i=np.round((a[:,0]-a[0,0])/60000).astype(int); n=i[-1]+1; C=np.zeros(n); C[i]=a[:,4]; j=np.where(C==0,0,np.arange(n)); np.maximum.accumulate(j,out=j); return a[0,0],C[j]
def ema(c,n):
    o=np.empty(len(c)); e=c[0]; k=2/(n+1)
    for i,x in enumerate(c): e+=k*(x-e); o[i]=e
    return o
def rows(d):
    t0,C=close(d); A=load(d,'M5'); n=len(A); C=C[:n*5].reshape(n,5); c=C[:,4]; em={q:ema(c,LEN[q]) for q in LEN}; out={}
    g={q:2/(LEN[q]+1)*np.sqrt(LEN[q])/NO[q] for q in LEN}
    num=np.abs((c[1:]-em['main'][:-1])*g['main']); v=np.abs(A[1:,Z['main']+2]); num2=np.abs((c[1:]-em['micro'][:-1])*g['micro']); v2=np.abs(A[1:,Z['micro']+2])
    ref=np.r_[np.nan,(num+num2)/(v+v2)]
    for q in LEN:
        z=Z[q]; was=A[:-1,z]; end=A[1:,z]; L=[]
        for k in range(1,5):
            vk=(C[1:,k-1]-em[q][:-1])/ref[:-1]*g[q]; side=np.where(vk>=ON,1,np.where(vk<=-ON,-1,np.where((was!=0)&(was*vk>=OFF[q]),was,0)))
            idx=np.arange(1,n); good=(idx>1600)&np.isfinite(vk)&np.isfinite(end); new=good&(side!=was)&(side!=0); s=side[new]
            L.append(np.c_[idx[new],np.full(new.sum(),k),(s*vk[new]-ON)/g[q],end[new]==s, np.full(new.sum(),0)])
            gone=good&(side==0)&(was!=0); s=was[gone]; L.append(np.c_[idx[gone],np.full(gone.sum(),k),(OFF[q]-s*vk[gone])/g[q],end[gone]!=s,np.full(gone.sum(),1)])
        out[q]=np.concatenate(L)
    return t0,out
if __name__=='__main__':
    t0,a=rows('trd'); _,b=rows('trd2'); c=int((np.datetime64('2025-01-01').astype('datetime64[ms]').astype(float)-t0)/300000)
    f=lambda x: np.c_[x[:,2]/np.sqrt(5-x[:,1])]
    for kind,nm in ((0,'NEW'),(1,'GONE')):
        S={q:[a[q][(a[q][:,0]<c)&(a[q][:,4]==kind)],a[q][(a[q][:,0]>=c)&(a[q][:,4]==kind)],b[q][b[q][:,4]==kind]] for q in LEN}
        T=np.concatenate([S[q][0] for q in LEN]); X=f(T); w=logit(np.c_[X,X**2,X**3] if 0 else np.c_[np.minimum(X,2)],T[:,3]); print(nm,'w',np.round(w,3).tolist(),len(T))
        for q in LEN:
            for l,D in zip(('fit','25-26H1','Jul-Nov'),S[q]):
                p=pr(w,np.minimum(f(D),2)); y=D[:,3]; print(nm,q.ljust(6),l.ljust(8),'by minute',[f'{100*y[D[:,1]==k].mean():.0f}' for k in (1,2,3,4)],f'auc {auc(p,y):.3f}',cal(p,y,E))
