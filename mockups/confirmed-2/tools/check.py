"""What the study itself (rel() of one.py and the learned model, formula.txt) says of the candles the app's tests use → data/check.json, for tests/trendSure.test.js:
the app's JavaScript is held against another program, not against itself.  python check.py <ref.json: { M1: [the usual candle at every candle], ... }> <candles.json> <out>"""
import sys,json
ref,candles,out=sys.argv[1:4]; sys.argv=['check']
import numpy as np, lightgbm as lgb
from one import rel,DEP
USE=['d1','v1','p0.5','e0.5','m0.5','w0.5','z0.5len','z1age']; m=lgb.Booster(model_file='formula.txt'); R=json.load(open(ref)); C=json.load(open(candles)); o={'keep':999,'last':60}
class K: pass
for tf in ('M1','M5','M15'):
    a=np.array(C[tf],float)[-999:]; k=K(); k.tf,k.n=tf,len(a); k.t,k.o,k.h,k.l,k.c=[np.ascontiguousarray(a[:,j]) for j in range(5)]; k.ref=np.array([x if x else np.nan for x in R[tf]],float); o[tf]={}
    for d in DEP:
        X,sg,nm=rel(k,d); ix=[nm.index(x) for x in USE]; X=X[:,ix][-60:]; s=sg[ix]; o[tf][d]=[[round(float(x),4),round(float(y),4)] for x,y in zip(m.predict(X),m.predict(X*s))]
json.dump(o,open(out,'w'),separators=(',',':')); print({t:{d:o[t][d][-1] for d in DEP} for t in ('M1','M5','M15')})
