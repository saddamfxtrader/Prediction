import sys; sys.path.insert(0,'.')
from lib import *
FEATS=[c for c in F.columns if c!='z']
X=F[FEATS].values.astype(float); SD=X[TRAIN].std(0); X=X/SD
BUCKETS=[(5,45),(50,90),(95,135),(140,180),(185,225),(230,270),(275,295)]
LF=logit(FAIR)
PM_OOF=np.full(len(B),np.nan); PM=np.full(len(B),np.nan); W={}
tdays=np.unique(DAY[TRAIN]); folds=np.array_split(tdays,5)
for a,b in BUCKETS:
    inb=(OFF>=a)&(OFF<=b)
    for k,fd in enumerate(folds):
        tr=inb&TRAIN&(Y>=0)&~np.isin(DAY,fd); te=inb&np.isin(DAY,fd)
        w=fitlog(X[tr],UP[tr],offset=LF[tr],l2=50.0); PM_OOF[te]=1/(1+np.exp(-(w[0]+X[te]@w[1:]+LF[te])))
    tr=inb&TRAIN&(Y>=0); w=fitlog(X[tr],UP[tr],offset=LF[tr],l2=50.0); W[(a,b)]=w
    PM[inb]=1/(1+np.exp(-(w[0]+X[inb]@w[1:]+LF[inb])))
    print(a,b,' '.join(f'{f}:{v:+.3f}' for f,v in sorted(zip(FEATS,w[1:]),key=lambda x:-abs(x[1]))[:12]))
np.save('./pm_oof.npy',PM_OOF); np.save('./pm.npy',PM)
# log-loss gain (OOF, train) by bucket
def ll(p,y): p=np.clip(p,1e-6,1-1e-6); return -np.mean(y*np.log(p)+(1-y)*np.log(1-p))
for a,b in BUCKETS:
    m=(OFF>=a)&(OFF<=b)&TRAIN&(Y>=0); mt=(OFF>=a)&(OFF<=b)&~TRAIN&(Y>=0)
    print(a,b,'OOF gain x1e4', round((ll(FAIR[m],UP[m])-ll(PM_OOF[m],UP[m]))*1e4,1), ' test gain', round((ll(FAIR[mt],UP[mt])-ll(PM[mt],UP[mt]))*1e4,1))
