"""conditions as bits. bits.py <universe trend|any> <out> <names...>; thresholds always from L21-L23 of that universe"""
import sys,numpy as np,json,os; U,out=sys.argv[1:3]; names=sys.argv[3:]
def inst(n):
    z=np.load(f'f/{n}.meta.npz'); X=np.load(f'f/{n}.X.npy',mmap_mode='r'); sn,pn=list(map(str,z['sn'])),list(map(str,z['pn'])); N=len(sn); g=lambda q:np.asarray(X[sn.index(q)])
    m=g('app M15.main.side'); h=np.sign(g('H1 ema 9-21')); card=g('app card'); out=[]
    if U=='trend': d=np.where(m!=0,m,h); k=np.flatnonzero((d!=0)&(d*card>=0)); return X,z,sn,pn,k,d[k].astype(np.float32)
    k=np.arange(len(m)); return X,z,sn,pn,np.r_[k,k],np.r_[np.ones(len(k)),-np.ones(len(k))].astype(np.float32)
Q=[.02,.05,.1,.2,.35,.5,.65,.8,.9,.95,.98]
def main():
    I=[inst(n) for n in names]; sn,pn=I[0][2],I[0][3]; F='thr-%s.json'%U
    if os.path.exists(F): thr=json.load(open(F))
    else:
        assert names==['L21','L22','L23']; thr=[]; rng=np.random.default_rng(1)
        for r,q in enumerate(sn+pn):
            v=np.concatenate([(np.asarray(X[r])[k]*(d if r<len(sn) else 1))[::7] for X,z,_,_,k,d in I]); qs=np.quantile(v,Q); used=set()
            for a,t in zip(Q,qs):
                t=float(t)
                for s in ((-1,1) if .1<a<.9 else (-1,) if a<=.1 else (1,)):
                    sh=((v<=t) if s<0 else (v>=t)).mean()
                    if .004<sh<.85 and (s,round(sh,3)) not in used: used.add((s,round(sh,3))); thr.append([r,s,t])
        json.dump(thr,open(F,'w'))
    n=sum(len(i[4]) for i in I); W=(n+511)//512*8; B=np.lib.format.open_memmap(out+'.npy','w+',np.uint64,(len(thr)+2,W))
    def put(j,b): p=np.packbits(b,bitorder='little'); z=np.zeros(W*8,np.uint8); z[:len(p)]=p; B[j]=z.view(np.uint64)
    y=[np.concatenate([(i[1][q][i[4]]==i[5]) for i in I]) for q in ('y0','y1')]; put(0,y[0]); put(1,y[1]); prev=-1
    for j,(r,s,t) in enumerate(thr):
        if r!=prev: v=np.concatenate([np.asarray(X[r])[k]*(d if r<len(sn) else 1) for X,z,_,_,k,d in I]); prev=r
        put(j+2,(v<=np.float32(t)) if s<0 else (v>=np.float32(t)))
    B.flush(); T=np.concatenate([i[1]['T'][i[4]] for i in I]); np.savez(out+'.t.npz',T=T,d=np.concatenate([i[5] for i in I]).astype(np.int8)); print(U,names,'instances',n,'conditions',len(thr),'base',y[0].mean().round(4),y[1].mean().round(4))
    json.dump(dict(n=n,W=W,C=len(thr),days=int(len(np.unique(T//86400000))),names=sn+pn,signed=len(sn)),open(out+'.json','w'))
main()
