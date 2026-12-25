"""does any measure look ahead? everything after a moment is replaced by nonsense (second candles, ETH, futures, premium, open interest, order book, minute measures); the measures at that moment must not change. leak.py <month> <seconds into the month...>"""
import sys,numpy as np
m=sys.argv[1]; src=open('mfeat.py').read(); ref=np.load(f'd/ml-{m}.npz'); names=list(map(str,ref['names'])); rng=np.random.default_rng(0)
for q in map(int,sys.argv[2:]):
    row=q//20; S0=src.replace("E=join('ETHUSDT')",f"E=join('ETHUSDT'); _c=PRE+{q}; B[:,_c:]*=np.random.default_rng(1).uniform(.5,1.5,B[:,_c:].shape); E[:,_c:]*=np.random.default_rng(2).uniform(.5,1.5,E[:,_c:].shape); o,h,l,c,v,b,n=B")
    S0=S0.replace("z=np.load('d/slow.npz')",f"z={{_k:_v.copy() for _k,_v in np.load('d/slow.npz').items()}}; _t=t0+{q}\nfor _k in ('fut','prem','met','book'): _a=z[_k]; _g=_a[:,0]>_t; _a[_g,1:]=_a[_g,1:]*np.random.default_rng(3).uniform(.5,1.5,_a[_g,1:].shape)+1\n")
    S0=S0.replace("np.savez(f'd/ml-{m}.npz',","_out=dict(").replace(".astype(np.float32)); print(m,X.shape",".astype(np.float32)); 0 and print(m,X.shape"); g={}; a0=sys.argv; sys.argv=['mfeat.py',m]
    exec(compile(S0,'mfeat','exec'),g); sys.argv=a0; X=g['_out']['X']; a,b=X[row],ref['X'][row]; same=np.isclose(a,b,rtol=1e-3,atol=1e-3)|(np.isnan(a)&np.isnan(b)); a2,b2=X[row+200],ref['X'][row+200]; print(m,'moment',q,'changed:',[(names[i],float(a[i]),float(b[i])) for i in np.flatnonzero(~same)],'| 200 moments later changed:',int((~np.isclose(a2,b2,rtol=1e-3,atol=1e-3)).sum()),'of',len(names),flush=True)
