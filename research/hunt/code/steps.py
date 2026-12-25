"""money steps on the same locked signals (app-only, trend side, 75 and 300 a day, 60 s apart), one trade at a time: flat, 1-2, 1-2-4, 1-2-4-8; and the same steps on coin tosses"""
import glob,numpy as np; from strictlib import *
o=np.concatenate([np.load(f) for f in sorted(glob.glob('d/p3-app-?.npy'))]); T,p,y5,y60=o.T; sd=np.sign(p); A=app(T); tr=(sd*A['main']>=0)&(sd*A['card']>=0); days=len(np.unique(T//86400))-30; rng=np.random.default_rng(3)
def rounds(T,w,L):
    end=-1e18; s=0; cur=0; bal=0; pk=dd=0; R=[]
    for t,v in zip(T,w):
        if t<end or v==0: continue
        end=t+305; g=L[s]*(1 if v>0 else -1); bal+=g; cur+=g; pk=max(pk,bal); dd=max(dd,pk-bal)
        if v>0 or s==len(L)-1: R.append(cur); cur=0; s=0
        else: s+=1
    R=np.array(R); st=mx=0
    for r in R: st=st+1 if r<0 else 0; mx=max(mx,st)
    return R,bal,dd,mx
for per in (75,300):
    k=pick(T,np.abs(p),per,tr,60)
    for lb,y in (('5 s',y5),('60 s',y60)):
        w=np.sign(np.nan_to_num(sd[k]*y[k])); c=np.sign(rng.random(len(k))-.5)
        for L in ((1,),(1,2),(1,2,4),(1,2,4,8)):
            R,b,dd,mx=rounds(T[k],w,L); Rc,bc,ddc,_=rounds(T[k],c,L); st=sum(L); print(f'{per}/d {lb} late, steps {L}: {len(R)/days:.0f} rounds/day, won {100*(R>0).mean():.1f} % (level {100*st/(st+1):.1f}), PF {R[R>0].sum()/-R[R<0].sum():.2f}, {b/days:+.2f}/day, deepest fall ${dd:.0f}, lost rounds in a row {mx} | coin toss: won {100*(Rc>0).mean():.1f} %, {bc/days:+.2f}/day, fall ${ddc:.0f}')
