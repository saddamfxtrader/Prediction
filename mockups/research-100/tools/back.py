"""the plainest rule of the reversal studies, on our own candles: after a move of m candles (M5), bet the other way for the next H"""
import os; os.environ['NOM1']='1'; from bench import *
o=P[('M5','main')]; px=np.load(R+'M5-main-px.npy'); c,r=px[:,0],px[:,1]; out={}
for m in (1,3,12):
    for H in (3,12):
        y=np.full(len(c),np.nan); x=np.full(len(c),np.nan)
        for a,b in o.seg: y[a:b-H]=c[a+H:b]-c[a:b-H]; x[a+m:b]=(c[a+m:b]-c[a:b-m])/r[a+m:b]
        ok=np.isfinite(x)&np.isfinite(y); th=np.nanquantile(np.abs(x[ok&~o.chk]),.9); row=[]
        for q,sel in (('every',ok),('largest 10 %',ok&(np.abs(x)>=th))):
            w=[(sel&(o.y==Y)&(x!=0)&(y!=0)) for Y in range(2021,2027)]; row.append((q,[round(100*float(np.mean(-np.sign(x[i])*y[i]>0)),1) for i in w],[round(100*float(np.mean(-np.sign(x[i])*y[i]/c[i])),4) for i in w])); print(f'after {5*m} minutes, next {5*H}:',*row[-1])
        out[f'{5*m} → {5*H} minutes']=row
json.dump(out,open(R+'back.json','w'))
