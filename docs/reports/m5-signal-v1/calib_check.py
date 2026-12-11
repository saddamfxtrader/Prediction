import sys; sys.path.insert(0,'.')
import lib
from lib import *
FT=np.load('./fairt.npy'); PM=np.load('./pm_final.npy')
TEST=~TRAIN
side=np.sign(Z); won=np.where(side>0,UP,np.where(side<0,1-UP,np.nan))
fs=np.where(side>0,FT,1-FT)
m=TEST&(OFF>=20)&(OFF<=240)&(side!=0)
print('validation rows 20-240s:', m.sum())
for lo,hi in [(0.5,0.6),(0.6,0.7),(0.7,0.8),(0.8,0.85),(0.85,0.9),(0.9,0.95),(0.95,0.99)]:
    b=m&(fs>=lo)&(fs<hi)
    print(f'fair(side of price) {lo:.2f}-{hi:.2f}: n={b.sum():7d} fair={fs[b].mean():.4f} actual={np.nanmean(won[b]):.4f} diff={np.nanmean(won[b])-fs[b].mean():+.4f}')
mt=TRAIN&(OFF>=20)&(OFF<=240)&(side!=0)
print('train for reference:')
for lo,hi in [(0.8,0.85),(0.85,0.9),(0.9,0.95)]:
    b=mt&(fs>=lo)&(fs<hi)
    print(f'  {lo:.2f}-{hi:.2f}: n={b.sum()} fair={fs[b].mean():.4f} actual={np.nanmean(won[b]):.4f} diff={np.nanmean(won[b])-fs[b].mean():+.4f}')
# signal moments (validation) and a matched control: same candle offsets & fair level but not selected
d=np.sign(PM-0.5); em=np.where(d>0,PM-FT,FT-PM)
import json; spec=json.load(open('./frozen.json')); th=spec['minProb']-0.5
valid=~np.isnan(PM)&(em>=0.02); s=np.abs(PM-0.5)
sel=TEST&(OFF>=20)&(OFF<=240)&(d!=0)
idx=first_fire(valid&sel&(s>=th))
wsig=np.where(d[idx]>0,UP[idx],1-UP[idx]); fsig=np.where(d[idx]>0,FT[idx],1-FT[idx])
print('signals', len(idx), 'win', wsig.mean().round(4), 'fair', fsig.mean().round(4), 'edge', (wsig-fsig).mean().round(4))
# control: for each signal, all rows in validation with same offset and fair(side of price) within +-0.01, not the signal candle
rng=np.random.default_rng(1)
ctrl_w=[];ctrl_f=[]
byoff={}
for o in np.unique(OFF[m]): byoff[o]=np.flatnonzero(m&(OFF==o))
for i in idx:
    pool=byoff[OFF[i]]; f0=fsig[list(idx).index(i)] if False else (FT[i] if d[i]>0 else 1-FT[i])
    c=pool[np.abs(fs[pool]-f0)<0.005]
    c=c[M5[c]!=M5[i]]
    if len(c): j=rng.choice(c, min(20,len(c)), replace=False); ctrl_w.extend(won[j]); ctrl_f.extend(fs[j])
ctrl_w=np.array(ctrl_w); ctrl_f=np.array(ctrl_f)
print('matched control (same offset, same fair level, price side):', len(ctrl_w), 'win', ctrl_w.mean().round(4), 'fair', ctrl_f.mean().round(4), 'edge', (ctrl_w-ctrl_f).mean().round(4))
