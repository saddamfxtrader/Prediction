import numpy as np,json,datetime as dt,lightgbm as lgb,time
z=np.load('labels.npz'); T,y0,y1,s5,s60,main,card,app=[z[k] for k in ('T','y0','y1','s5','s60','main','card','app')]; n=len(T); N=json.load(open('all/names.json')); names=[a for a,_ in N]; signed=np.array([b for _,b in N]); X=np.memmap('all/X.f32',np.float32,'r',shape=(len(names),n)); ms=lambda s:dt.datetime.fromisoformat(s).replace(tzinfo=dt.UTC).timestamp()*1000; unit=np.exp(np.asarray(X[names.index('usual move')],float))*1e4*np.sqrt(5); day=(T//864e5).astype(int)
def rows(k,cols,extra=None):
    out=np.empty((len(k),len(cols)+(18 if extra else 0)),np.float32)
    for j,c in enumerate(cols): out[:,j]=X[c][k]
    if extra: out[:,len(cols):]=np.nan_to_num(app[k])
    return out
class M:
    def __init__(s,a,b,target='y0',trees=300,leaves=31,seed=1,trend=False,extra=False,lr=.03,mind=2000,bins=63,cols=None,cap=None,ff=.25):
        s.cols=list(range(len(names))) if cols is None else cols; s.extra=extra; y={'y0':y0,'avg':(y0+y1)/2}[target]; g=np.isfinite(y)&np.isfinite(y1)&(T>=ms(a))&(T<ms(b)-6*6e4)&(y!=0)
        if trend: side=np.where(main!=0,main,card); g&=np.isfinite(side)
        k=np.flatnonzero(g); 
        if cap and len(k)>cap: k=np.sort(np.random.default_rng(seed).choice(k,cap,False))
        A=rows(k,s.cols,extra); s.sg=np.r_[signed[s.cols],np.ones(18,bool)] if extra else signed[s.cols]; F=np.empty((2*len(k),A.shape[1]),np.float32); F[:len(k)]=A; F[len(k):]=A; F[len(k):,s.sg]*=-1; del A
        t=.5+.5*np.tanh(y[k]/unit[k]*.9); F=lgb.Dataset(F,np.r_[t,1-t].astype(np.float32),free_raw_data=True); s.g=lgb.train(dict(objective='cross_entropy',learning_rate=lr,num_leaves=leaves,min_data_in_leaf=mind,feature_fraction=ff,bagging_fraction=.3,bagging_freq=1,lambda_l2=20,num_threads=4,verbose=-1,max_bin=bins,seed=seed),F,trees)
    def __call__(s,k):
        out=np.empty(len(k))
        for a in range(0,len(k),200000): A=rows(k[a:a+200000],s.cols,s.extra); B=A.copy(); B[:,s.sg]*=-1; out[a:a+200000]=(s.g.predict(A,raw_score=True)-s.g.predict(B,raw_score=True))/2
        return out
def right(sd,y): z=sd*y; z=z[np.isfinite(z)&(z!=0)]; return 100*(z>0).mean()
def withtrend(p,k): s=np.sign(p); return (s*main[k]>=0)&(s*card[k]>=0)
def table(p,k,per=(5,20,75)):
    out=[]; days=len(np.unique(day[k]))
    for nm,g in (('trend',withtrend(p,k)),('any',np.ones(len(k),bool))):
        q=np.flatnonzero(g); o=q[np.argsort(-np.abs(p[q]))]; out.append(nm+' '+' '.join(f'{w}/d {right(np.sign(p[o[:w*days]]),s5[k[o[:w*days]]]):.1f}|{right(np.sign(p[o[:w*days]]),s60[k[o[:w*days]]]):.1f}' for w in per))
    return '   '.join(out)
