import sys, json; sys.path.insert(0,'.')
import lib
from lib import *
FT=np.load('./fairt.npy'); lib.FAIR[:]=FT; lib.FAIR10[:]=lib.shifted(FT,2)
net=B.m5_net.values.astype(float); side=B.m5_side.values; s15=B.m15_side.values; s1=B.m1_side.values
all3=((side==1)&(s15==1)&(s1==1))|((side==-1)&(s15==-1)&(s1==-1))
BASE={'simple rule (price side, first |z| crossing)':(np.abs(Z),np.sign(Z),np.ones(len(B),bool)),
      'M5 meter side':(np.abs(np.nan_to_num(net)),np.sign(np.nan_to_num(net)),(side==1)|(side==-1)),
      'ALL 3 agree':(np.abs(np.nan_to_num(net)),np.sign(np.nan_to_num(net)),all3)}
out={}
for name,(s,d,valid) in BASE.items():
    sel=(OFF>=20)&(OFF<=240)&(d!=0)
    th=tune(s,valid,sel&TRAIN,HOURS_TRAIN)
    for part,mask,hours in [('train',TRAIN,HOURS_TRAIN),('test',~TRAIN,HOURS_TEST)]:
        r=evaluate(first_fire(valid&sel&mask&(s>=th)),d,hours,boot=1000); out[f'{name}|{part}']=r
        print(f'{name:45s} {part:5s} n={r["n"]} rate={r["rate"]:.2f} win={r["win"]:.4f} [{r["winLo"]:.4f},{r["winHi"]:.4f}] edge={r["edge"]:+.4f} [{r["edgeLo"]:+.4f},{r["edgeHi"]:+.4f}] edge10={r["edge10"]:+.4f}')
# every M5 candle, simple rule at fixed moments (test): reference win rates
for off in [60,120,180,240]:
    m=(~TRAIN)&(OFF==off); sz=np.sign(Z[m]); w=np.where(sz>0,UP[m],np.where(sz<0,1-UP[m],0.5)).mean(); print('test simple rule at',off,'s on every candle:',round(w,4))
json.dump(out,open('./baselines.json','w'),indent=1,default=float)
