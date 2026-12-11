import sys; sys.path.insert(0,'.')
from lib import *
LF=logit(FAIR)
def ll(p,y): p=np.clip(p,1e-6,1-1e-6); return -np.mean(y*np.log(p)+(1-y)*np.log(1-p))
tdays=np.unique(DAY[TRAIN]); folds=np.array_split(tdays,5)
def oof(feats,buckets,l2=50.0):
    X=F[feats].values.astype(float); SD=X[TRAIN].std(0); X=X/SD
    P=np.full(len(B),np.nan)
    for a,b in buckets:
        inb=(OFF>=a)&(OFF<=b)
        for fd in folds:
            tr=inb&TRAIN&(Y>=0)&~np.isin(DAY,fd); te=inb&TRAIN&np.isin(DAY,fd)
            w=fitlog(X[tr],UP[tr],offset=LF[tr],l2=l2); P[te]=1/(1+np.exp(-(w[0]+X[te]@w[1:]+LF[te])))
    return P
ALL=[c for c in F.columns if c!='z']
AGG=['m5_net','m5_fast','m15_net','m15_fast','m1_net','m1_fast','m5_vel']
NOAGG=[c for c in ALL if c not in AGG]
SEC=['s_vwap','s_structure','s_flow','s_volume','s_price','s_levels','s_pressure','s_wick','s_momentum']
V={'full7':(ALL,[(5,45),(50,90),(95,135),(140,180),(185,225),(230,270)]),
   'full3':(ALL,[(5,90),(95,165),(170,270)]),
   'noagg3':(NOAGG,[(5,90),(95,165),(170,270)]),
   'sec+pos3':(SEC+['prev','m15_pos','m5_up','m15_up','m1_up'],[(5,90),(95,165),(170,270)]),
   'compact1':(['s_price','s_momentum','prev','m15_pos','m5_up','s_flow','s_vwap','s_pressure'],[(5,270)]),
   'compact3':(['s_price','s_momentum','prev','m15_pos','m5_up','s_flow','s_vwap','s_pressure'],[(5,90),(95,165),(170,270)]),
}
out=[]
for name,(feats,bk) in V.items():
    P=oof(feats,bk); np.save(f'./oof_{name}.npy',P)
    m=TRAIN&(Y>=0)&(OFF>=20)&(OFF<=240)&~np.isnan(P)
    g=(ll(FAIR[m],UP[m])-ll(P[m],UP[m]))*1e4
    for mm in [0.01,0.02,0.03,0.04]:
        d=np.sign(P-0.5); em=np.where(d>0,P-FAIR,FAIR-P); valid=~np.isnan(P)&(em>=mm); s=np.abs(P-0.5)
        sel=TRAIN&(OFF>=20)&(OFF<=240)&(d!=0)
        th=tune(s,valid,sel,HOURS_TRAIN); idx=first_fire(valid&sel&(s>=th)); r=evaluate(idx,d,HOURS_TRAIN,boot=200)
        r.update(v=name,gain=g,m=mm,th=th); out.append(r)
R=pd.DataFrame(out)[['v','gain','m','th','n','rate','win','winLo','edge','edgeLo','edge10','off','winUp','winDn']]
pd.set_option('display.width',250); print(R.round(4).to_string())
