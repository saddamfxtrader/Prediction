import sys; sys.path.insert(0,'.')
from lib import *
P7=np.load('./pm_oof.npy')
net=B.m5_net.values.astype(float); side=B.m5_side.values; s15=B.m15_side.values; s1=B.m1_side.values
up5=B.m5_up.values.astype(float); fast=B.m5_fast.values.astype(float)
caut=(B.m5_turn.values==1)|(B.m5_conflict.values==1)|(B.m5_volup.values==1)
C={}
C['price']=(np.abs(Z), np.sign(Z), np.ones(len(B),bool))
C['meter']=(np.abs(np.nan_to_num(net)), np.sign(np.nan_to_num(net)), (side==1)|(side==-1))
all3=((side==1)&(s15==1)&(s1==1))|((side==-1)&(s15==-1)&(s1==-1))
C['all3']=(np.abs(np.nan_to_num(net)), np.sign(np.nan_to_num(net)), all3)
C['meter+price']=(np.minimum(np.abs(np.nan_to_num(net))/20, np.abs(Z)), np.sign(Z), ((side==1)|(side==-1))&(np.sign(np.nan_to_num(net))==np.sign(Z)))
C['closeEst']=(np.abs(np.nan_to_num(up5,nan=0.5)-0.5), np.sign(np.nan_to_num(up5,nan=0.5)-0.5), ~np.isnan(up5))
votes=np.sign(Z)+np.nan_to_num(side)+np.sign(np.nan_to_num(fast))+np.sign(np.nan_to_num(up5,nan=0.5)-0.5)+np.nan_to_num(s15)+np.nan_to_num(s1)+np.sign(F.m5_vel.values)
C['votes']=(np.abs(votes)+np.abs(np.nan_to_num(net))/100, np.sign(votes), np.abs(votes)>=1)
ok=~np.isnan(P7)
C['modelEdge']=(np.abs(P7-FAIR), np.sign(P7-FAIR), ok)
C['modelProb']=(np.abs(P7-0.5), np.sign(P7-0.5), ok)
d7=np.sign(P7-0.5); C['modelProb+edge2']=(np.abs(P7-0.5), d7, ok&(np.where(d7>0,P7-FAIR,FAIR-P7)>=0.02))
C['modelEdge-caution']=(np.abs(P7-FAIR), np.sign(P7-FAIR), ok&~caut)
res=[]
for name,(s,d,valid) in C.items():
    for a,b in [(20,240),(20,180),(60,240),(30,210)]:
        sel=TRAIN&(OFF>=a)&(OFF<=b)&(d!=0); th=tune(s,valid,sel,HOURS_TRAIN)
        r=evaluate(first_fire(valid&sel&(s>=th)),d,HOURS_TRAIN); r.update(cand=f'{name} {a}-{b}',th=th); res.append(r)
for v in ['full7','full3','noagg3','sec+pos3','compact1','compact3']:
    P=np.load(f'./oof_{v}.npy'); d=np.sign(P-0.5); em=np.where(d>0,P-FAIR,FAIR-P)
    for mm in [0.01,0.02,0.03,0.04]:
        valid=~np.isnan(P)&(em>=mm); s=np.abs(P-0.5); sel=TRAIN&(OFF>=20)&(OFF<=240)&(d!=0)
        th=tune(s,valid,sel,HOURS_TRAIN); r=evaluate(first_fire(valid&sel&(s>=th)),d,HOURS_TRAIN); r.update(cand=f'prob+edge{mm} {v} 20-240',th=th); res.append(r)
R=pd.DataFrame(res)[['cand','th','n','rate','win','winLo','winHi','edge','edgeLo','edge10','edge10Lo','simple','agree','off']]
R['eligible']=(R.edge10Lo>0)
pd.set_option('display.width',250); print(R.round(4).to_string())
E=R[R.eligible].sort_values('win',ascending=False); print('\nEligible by train win rate:'); print(E.head(8).round(4).to_string())
print('configs compared:', len(R))
R.to_csv('./selection_train.csv',index=False)
