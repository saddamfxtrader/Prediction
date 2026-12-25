"""the kept rules on the choosing year. check.py <depths...> -> r/chosen.json (the 10 locked are written by lock3.py)"""
import sys,json,numpy as np; from numba import njit,prange
RT=np.dtype([('s','f4'),('n','i4'),('w0','i4'),('w1','i4'),('c','i2',6)])
E=[1,3,8,15,30,50,75,100,150,250,400,1500]
def bits(name): J=json.load(open(f'b/{name}.json')); return J,np.load(f'b/{name}.npy',mmap_mode='r')
@njit
def pc(x):
    x=x-((x>>np.uint64(1))&np.uint64(0x5555555555555555)); x=(x&np.uint64(0x3333333333333333))+((x>>np.uint64(2))&np.uint64(0x3333333333333333)); x=(x+(x>>np.uint64(4)))&np.uint64(0x0f0f0f0f0f0f0f0f); return (x*np.uint64(0x0101010101010101))>>np.uint64(56)
@njit(parallel=True)
def count(B,C):
    o=np.zeros((len(C),3),np.int64); W=B.shape[1]
    for r in prange(len(C)):
        n=a=b=0
        for w in range(W):
            v=~np.uint64(0)
            for j in range(6):
                if C[r,j]>=0: v&=B[C[r,j]+2,w]
            if v: n+=pc(v); a+=pc(v&B[0,w]); b+=pc(v&B[1,w])
        o[r]=(n,a,b)
    return o
def main():
    J,B=bits('trend'); JC,BC=bits('trend-c24'); BC=np.asarray(BC); print('base 2024: %.2f %.2f'%tuple(100*np.array([sum(int(x).bit_count() for x in BC[r]) for r in (0,1)])/JC['n']))
    for L in map(int,sys.argv[1:]):
        R=np.fromfile(f'r/trend-{L}.bin',RT); pd=R['n']/J['days']; print(L,'conditions,',len(R),'kept rules')
        for a,b in zip(E[:-1],E[1:]):
            r=R[(pd>=a)&(pd<b)]; r=r[np.argsort(-r['s'])][:2000]
            if not len(r): continue
            o=count(BC,r['c'].astype(np.int64)); q=(o[:,1]+o[:,2])/np.maximum(2*o[:,0],1); top=slice(0,100); print(f'  {a:4d}-{b:4d}/d  learned: best {100*r["s"][0]:.1f}, top 100 {100*r["s"][top].mean():.1f} | 2024: the same 100 at once {100*o[top,1].sum()/o[top,0].sum():.1f}, a minute late {100*o[top,2].sum()/o[top,0].sum():.1f}, {o[top,0].mean()/JC["days"]:.0f}/d; best of 2000 {100*q[o[:,0]>a*JC["days"]*.5].max():.1f}')
if __name__=='__main__': main()
