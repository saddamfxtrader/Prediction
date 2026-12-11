import numpy as np, pandas as pd
df=pd.read_pickle('./all.pkl')
df=df[df.z.notna()].copy()
CUT=int(pd.Timestamp('2026-11-10').value//10**6//86400000)
df['train']=df.day<CUT
f=pd.DataFrame(index=df.index)
f['z']=df.z
f['m5_net']=df.m5_net/100; f['m5_fast']=df.m5_fast/100; f['m5_vel']=df.m5_vel/100; f['m5_up']=df.m5_up-0.5
f['m15_net']=df.m15_net/100; f['m15_fast']=df.m15_fast/100; f['m15_up']=df.m15_up-0.5
f['m1_net']=df.m1_net/100; f['m1_fast']=df.m1_fast/100; f['m1_up']=df.m1_up-0.5
f['m15_pos']=np.clip(np.log(df.price/df.m15_open)/(df.sig1m*np.sqrt(np.maximum(1,(900-df.m15_off))/60)),-6,6)
f['prev']=np.clip((df.prevLow-df.prevHigh)/df.atr5,-10,10)
f['lvl']=np.clip((df.lvlDn.fillna(5*df.atr5)-df.lvlUp.fillna(5*df.atr5))/df.atr5,-5,5)
for c in ['iTrend','eTrend','eBos','iBos','eChoch']: f[c]=df[c]
for c in ['vwap','structure','flow','volume','price','levels','pressure','wick','momentum']: f['s_'+c]=df['sec_'+c]/50
f=f.fillna(0).astype(np.float32)
f.to_pickle('./feat.pkl')
df[['t','m5','off','price','open','close','y','sig1m','z','hour','wd','day','train','m5_side','m15_side','m1_side','m5_net','m5_ready','m5_turn','m5_conflict','m5_volup','m5_early','m5_regime','m5_up','m15_up','m1_up','m5_fast','m5_agree','atr5','lvlUp','lvlDn','iTrend','eTrend']].to_pickle('./base.pkl')
print(f.shape, f.describe().T[['mean','std']].round(3).to_string())
