import sys; sys.path.insert(0,'.')
from lib import *
P=np.load('./oof_sec+pos3.npy')   # out-of-fold on train, against lib.FAIR (per-offset fit on train)
d=np.sign(P-0.5); em=np.where(d>0,P-FAIR,FAIR-P); valid=~np.isnan(P)&(em>=0.02); s=np.abs(P-0.5)
sel=TRAIN&(OFF>=20)&(OFF<=240)&(d!=0); th=tune(s,valid,sel,HOURS_TRAIN); idx=first_fire(valid&sel&(s>=th))
side=np.sign(Z); won=np.where(side>0,UP,np.where(side<0,1-UP,np.nan)); fs=np.where(side>0,FAIR,1-FAIR)
w=np.where(d[idx]>0,UP[idx],1-UP[idx]); f=np.where(d[idx]>0,FAIR[idx],1-FAIR[idx])
print('train OOF signals', len(idx), 'agree with price', np.mean(np.sign(Z[idx])==d[idx]).round(4), 'win', w.mean().round(4), 'fair', f.mean().round(4), 'edge', (w-f).mean().round(4))
m=TRAIN&(OFF>=20)&(OFF<=240)&(side!=0)
byoff={o:np.flatnonzero(m&(OFF==o)) for o in np.unique(OFF[m])}
rng=np.random.default_rng(1); cw=[];cf=[]
for k,i in enumerate(idx):
    pool=byoff[OFF[i]]; c=pool[(np.abs(fs[pool]-f[k])<0.005)&(M5[pool]!=M5[i])]
    if len(c): j=rng.choice(c,min(20,len(c)),replace=False); cw.extend(won[j]); cf.extend(fs[j])
cw=np.array(cw); cf=np.array(cf)
print('train matched control', len(cw), 'win', cw.mean().round(4), 'fair', cf.mean().round(4), 'edge', (cw-cf).mean().round(4))
