"""asked again: where is price an hour later, on the card's side? 5 minute candles, everything the studies call useful, learned on left-out blocks"""
import os,time; os.environ['SEAL']='open'
import bench as B, lightgbm as lgb
from cache import DEV,CHK,parts
from lab import *
t0=time.time(); o=B.P[('M5','main')]; X=[];sg=[]; nm=[]
for d,fs in (('main',['rel','flow','clock','regime','signature','bigger','bocpd','cta']),('middle',['rel','flow']),('micro',['rel','flow'])):
    x,s,n=B.table(fs,('M5',d)); X.append(x); sg.append(s); nm+=[d+'.'+q for q in n]
X=np.concatenate(X,1); s=np.concatenate(sg); n=len(X); c=o.c; px=np.load('r100/M5-main-px.npy'); print('measures',X.shape,round(time.time()-t0),flush=True)
# the card's side and the first ADX v2 states, on the same rows
side=np.zeros(n,np.int8); K={}; at=0
for q in DEV+[CHK]:
    if q[0] not in K: k,u=load(q[0],'M5'),load(q[0],'M15'); K[q[0]]=(k,card(k,u)[0])
    k,cs=K[q[0]]; a,b=when(k,q[1],q[2]); assert (k.t[a:b]==o.t[at:at+b-a]).all(); side[at:at+b-a]=cs[a:b]; at+=b-a
base=np.load('r100/base.npz')['M5-main']; edge=B.lit(o,base,.75); conf=np.where(edge==side,side,0)
F=np.where(o.chk,5,o.blk%5); N=np.where(o.near>=0,o.near%5,-1); R={}
for H,name in ((3,'15 minutes'),(12,'1 hour'),(48,'4 hours')):
    y=np.full(n,np.nan)
    for a,b in o.seg: y[a:b-H]=(c[a+H:b]-c[a:b-H])/px[a:b-H,1]
    ok=np.isfinite(y); z=np.clip(y/np.sqrt(H),-3,3); p=np.zeros(n); rng=np.random.default_rng(1); mu=X.mean(0); sd=X.std(0)+1e-6
    for f in range(6):
        i=np.where(ok&~o.chk&(F!=f)&(N!=f))[0][::3]; w=rng.random(len(i))<.5; A=X[i].copy(); A[w]*=s; t=(z[i]>0).astype(float); t[w]=(z[i][w]<0); j=np.where(F==f)[0]
        m=lgb.train(dict(objective='binary',learning_rate=.03,num_leaves=12,min_data_in_leaf=3000,feature_fraction=.3,bagging_fraction=.5,bagging_freq=1,lambda_l2=50,num_threads=4,verbose=-1,max_bin=63),lgb.Dataset(A,t),150); g=(m.predict(X[j])-m.predict(X[j]*s))/2
        S_=np.where(s<0)[0]; Q=np.clip(X[i][:,S_]/sd[S_],-5,5); r=np.linalg.solve(Q.T@Q+.02*len(i)*np.eye(len(S_)),Q.T@np.clip(z[i],-1.5,1.5)); h=np.clip(X[j][:,S_]/sd[S_],-5,5)@r; p[j]=g/g.std()+h/h.std()
    print(f'== {name} ({round(time.time()-t0)} s)'); r_=lambda m:f'{100*np.mean(y[m]*q[m]>0):.1f}% {np.mean(y[m]*q[m]):+.3f}'
    for nme,sel in (('every candle, the forecast',np.sign(p)),('card side',side),('card CONFIRMED (PR 88)',conf)):
        q=sel; print(f'  {nme:52s}',' | '.join(f'{Y} '+r_((o.y==Y)&ok&(q!=0)) for Y in range(2021,2027)))
    for top in (.5,.25,.1):
        th=np.quantile(np.abs(p[~o.chk]),1-top); q=np.sign(p)*(np.abs(p)>=th); print(f'  forecast, surest {int(100*top):3d} %'+' '*30,' | '.join(f'{Y} '+r_((o.y==Y)&ok&(q!=0)) for Y in range(2021,2027)))
    for nme,sel in (('card side',side),('CONFIRMED',conf)):
        a=p*sel; v=a[(sel!=0)&~o.chk]
        for top in (.5,.25,.1): th=np.quantile(v,1-top); q=np.where(a>=th,sel,0); q[sel==0]=0; print(f'  {nme}, only where the forecast agrees most, {int(100*top):3d} %',' '*3,' | '.join(f'{Y} '+r_((o.y==Y)&ok&(q!=0)) for Y in range(2021,2027)),f'share of time {100*np.mean(q!=0):.1f}%')
