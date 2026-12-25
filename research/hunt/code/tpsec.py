"""take profit / stop loss on SECOND candles, for every 20-second moment, both sides, entry 5 s late. tpsec.py <month> -> d/tp-<month>.npz: R[n, side(long,short), combo] in bps gross, H = minutes held"""
import sys,numpy as np; from numba import njit
m=sys.argv[1]; y,mo=map(int,m.split('-')); nm=f'{y+mo//12}-{mo%12+1:02d}'; MX=4*3600
CB=np.array([(tp,tp*k) for tp in (.5,1.,2.) for k in (1.,2.,3.,4.)]+[(2.,1.),(1.,.5)])
a=np.load(f'd/BTCUSDT-{m}.npy',mmap_mode='r'); 
try: b=np.asarray(np.load(f'd/BTCUSDT-{nm}.npy',mmap_mode='r')[:4,:MX+600])
except FileNotFoundError: b=np.full((4,MX+600),np.nan,np.float32)
o,h,l,c=np.concatenate([a[:4],b],1).astype(np.float64); z=np.load(f'd/ml-{m}.npz'); X=z['X']; nms=list(z['names']); u=X[:,nms.index('vol 1h')].astype(float)*np.sqrt(300) # bps, one 5-minute sigma
s=(z['T']-z['T'][0]).astype(np.int64)+5
@njit
def run(s,u,h,l,c,CB,MX):
    n=len(s); K=len(CB); R=np.full((n,2,K),np.nan,np.float32); M=np.zeros((n,2,K),np.float32)
    for r in range(n):
        e=c[s[r]]
        if s[r]+MX>=len(c) or not c[s[r]+MX]==c[s[r]+MX]: continue
        for d in range(2):
            for k in range(K):
                tp=e*CB[k,0]*u[r]*1e-4; sl=e*CB[k,1]*u[r]*1e-4; done=False; up=e+tp if d==0 else e+sl; dn=e-sl if d==0 else e-tp
                for j in range(s[r]+1,s[r]+MX+1):
                    a=h[j]>=up; b=l[j]<=dn
                    if a or b:
                        win=(a and not b) if d==0 else (b and not a); R[r,d,k]=(tp if win else -sl)/e*1e4; M[r,d,k]=(j-s[r])/60; done=True; break
                if not done: R[r,d,k]=(c[s[r]+MX]/e-1)*1e4*(1 if d==0 else -1); M[r,d,k]=MX/60
    return R,M
R,M=run(s,u,h,l,c,CB,MX); np.savez(f'd/tp-{m}.npz',R=R,M=M,cb=CB,u=u.astype(np.float32)); print(m,R.shape,'unit bps',np.median(u).round(1),flush=True)
