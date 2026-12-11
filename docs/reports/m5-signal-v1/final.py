import sys, json; sys.path.insert(0,'.')
from lib import *
# 1) fair table: (a, b) fitted on train at knots, linear in between (what the app computes)
KN=[5,30,60,90,120,150,180,210,240,270,295]
TAB=[]
for k in KN:
    t=(OFF==k)&TRAIN&(Y>=0); w=fitlog(Z[t][:,None],UP[t],l2=1e-6); TAB.append((k,float(w[0]),float(w[1])))
ka=np.array([x[1] for x in TAB]); kb=np.array([x[2] for x in TAB])
A=np.interp(OFF,KN,ka); Bc=np.interp(OFF,KN,kb); FAIRT=1/(1+np.exp(-(A+Bc*Z)))
print('fair table', [(k,round(a,3),round(b,3)) for k,a,b in TAB]); print('max |FAIRT-FAIR|', np.nanmax(np.abs(FAIRT-FAIR)))
# 2) model sec+pos3 on all train days, with the table fair as offset
FEATS=['s_vwap','s_structure','s_flow','s_volume','s_price','s_levels','s_pressure','s_wick','s_momentum','prev','m15_pos','m5_up','m15_up','m1_up']
BK=[(5,90),(95,165),(170,270)]
X=F[FEATS].values.astype(float); SD=X[TRAIN].std(0); Xs=X/SD; LF=logit(FAIRT)
PM=np.full(len(B),np.nan); MODEL=[]
for a,b in BK:
    inb=(OFF>=a)&(OFF<=b); tr=inb&TRAIN&(Y>=0)
    w=fitlog(Xs[tr],UP[tr],offset=LF[tr],l2=50.0); PM[inb]=1/(1+np.exp(-(w[0]+Xs[inb]@w[1:]+LF[inb])))
    MODEL.append(dict(from_=a,to=b,intercept=float(w[0]),w={f:float(v/s) for f,v,s in zip(FEATS,w[1:],SD)}))
# 3) the rule: window 20–240 s, 5 s grid, P(d) − 0.5 >= th, P(d) − fair(d) >= 0.02; th for 4.0/h on train (in-sample final model)
MARGIN=0.02; LO,HI=20,240
d=np.sign(PM-0.5); em=np.where(d>0,PM-FAIRT,FAIRT-PM); valid=~np.isnan(PM)&(em>=MARGIN); s=np.abs(PM-0.5)
sel=TRAIN&(OFF>=LO)&(OFF<=HI)&(d!=0); th=tune(s,valid,sel,HOURS_TRAIN)
spec=dict(features=FEATS,buckets=MODEL,fair=TAB,margin=MARGIN,window=[LO,HI],grid=5,minProb=0.5+th,trainRate=4.0,
          trainDays=[str(pd.Timestamp(int(DAY[TRAIN].min())*86400000,unit='ms').date()),str(pd.Timestamp(int(DAY[TRAIN].max())*86400000,unit='ms').date())])
json.dump(spec,open('./frozen.json','w'),indent=1)
print('frozen: minProb', 0.5+th)
np.save('./pm_final.npy',PM); np.save('./fairt.npy',FAIRT)
