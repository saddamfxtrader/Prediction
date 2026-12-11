import numpy as np, pandas as pd
B=pd.read_pickle('./base.pkl')
F=pd.read_pickle('./feat.pkl')
order=np.lexsort((B.off.values,B.m5.values)); B=B.iloc[order].reset_index(drop=True); F=F.iloc[order].reset_index(drop=True)
OFF=B.off.values; M5=B.m5.values; Y=B.y.values; DAY=B.day.values; TRAIN=B.train.values; Z=B.z.values.astype(float)
UP=(Y==1).astype(float)  # tie counts as Down
def fitlog(X,y,offset=None,l2=1.0,it=25):
    X=np.column_stack([np.ones(len(X)),X]); w=np.zeros(X.shape[1]); o=np.zeros(len(y)) if offset is None else offset
    R=l2*np.eye(len(w)); R[0,0]=1e-6
    for _ in range(it):
        p=1/(1+np.exp(-(X@w+o))); g=X.T@(p-y)+R@w; H=(X.T*(p*(1-p)))@X+R; d=np.linalg.solve(H,g); w-=d
        if np.abs(d).max()<1e-7: break
    return w
def logit(p): p=np.clip(p,1e-6,1-1e-6); return np.log(p/(1-p))
# fair per offset, fitted on train (ties excluded from the fit, as in tools/m5.js)
FAIR=np.full(len(B),np.nan); FAIRW={}
for off in np.unique(OFF):
    m=OFF==off; t=m&TRAIN&(Y>=0)
    w=fitlog(Z[t][:,None],UP[t],l2=1e-6); FAIRW[int(off)]=w
    FAIR[m]=1/(1+np.exp(-(w[0]+w[1]*Z[m])))
# fair 10 s later in the same candle (the price a trader pays after reacting)
def shifted(a,k):
    out=np.full(len(a),np.nan); out[:-k]=a[k:]; same=np.zeros(len(a),bool); same[:-k]=M5[k:]==M5[:-k]; out[~same]=np.nan; return out
FAIR10=shifted(FAIR,2); FAIR5=shifted(FAIR,1); FAIR20=shifted(FAIR,4)
HOURS_TRAIN=len(np.unique(DAY[TRAIN]))*24; HOURS_TEST=len(np.unique(DAY[~TRAIN]))*24
def first_fire(mask):
    idx=np.flatnonzero(mask)
    if not len(idx): return idx
    _,f=np.unique(M5[idx],return_index=True); return idx[f]
def evaluate(idx,d,hours,boot=400,seed=1):
    d=d[idx]; won=np.where(d>0,UP[idx],1-UP[idx]); pay=np.where(d>0,FAIR[idx],1-FAIR[idx])
    pay10=np.where(d>0,FAIR10[idx],1-FAIR10[idx]); simple=np.sign(Z[idx]); swon=np.where(simple>0,UP[idx],np.where(simple<0,1-UP[idx],0.5))
    days=DAY[idx]; ud=np.unique(days); n=len(idx)
    rng=np.random.default_rng(seed); e=won-pay; e10=won-pay10; bw=[];be=[];b10=[]
    if n:
        pos={u:np.flatnonzero(days==u) for u in ud}
        for _ in range(boot):
            pick=np.concatenate([pos[u] for u in rng.choice(ud,len(ud))]); bw.append(won[pick].mean()); be.append(e[pick].mean()); b10.append(np.nanmean(e10[pick]))
    q=lambda a,p: float(np.percentile(a,p)) if len(a) else np.nan
    return dict(n=n,rate=n/hours,win=won.mean() if n else np.nan,winLo=q(bw,2.5),winHi=q(bw,97.5),edge=e.mean() if n else np.nan,edgeLo=q(be,2.5),edgeHi=q(be,97.5),
                pay=pay.mean() if n else np.nan,edge10=np.nanmean(won-pay10) if n else np.nan,edge10Lo=q(b10,2.5),simple=swon.mean() if n else np.nan,
                agree=np.mean(np.sign(Z[idx])==d) if n else np.nan,off=np.mean(OFF[idx]) if n else np.nan,
                up=np.mean(d>0) if n else np.nan,winUp=won[d>0].mean() if (d>0).any() else np.nan,winDn=won[d<0].mean() if (d<0).any() else np.nan)
def tune(score,valid,sel,hours,target=4.0):
    lo,hi=0.0,float(np.nanmax(np.where(valid&sel,score,np.nan)))
    for _ in range(40):
        th=(lo+hi)/2; r=len(first_fire(valid&sel&(score>=th)))/hours
        if r>target: lo=th
        else: hi=th
    return hi
