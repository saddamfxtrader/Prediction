"""the same market with the way of every single minute drawn by a coin: same sizes, same restless hours, but nothing in the past can say anything about the future.
x<span>-M5/M15 beside the real ones"""
import sys,numpy as np
from base import group
D='.'
for s,seed in (('s1',11),('a',12),('s2',13),('b',14)):
    q=np.load(f'{s}-M1.npy'); L=np.log(q[:,1:5]); pc=np.concatenate([[L[0,0]],L[:-1,3]]); g=np.random.default_rng(seed).choice([-1.,1.],len(q)); o,h,l,c=(L-pc[:,None]).T; H=np.where(g>0,h,-l); B=np.where(g>0,l,-h); C=g*c; O=g*o; P=L[0,0]+np.concatenate([[0],np.cumsum(C)[:-1]]); x=q.copy(); x[:,1]=np.exp(P+O); x[:,2]=np.exp(P+H); x[:,3]=np.exp(P+B); x[:,4]=np.exp(P+C); x[:,7]=np.where(g>0,q[:,7],q[:,5]-q[:,7])
    for tf,k in (('M5',5),('M15',15)): a=group(x,k); np.save(f'x{s}-{tf}.npy',a); np.save(f'x{s}-{tf}-fut.npy',a); a[:,:6].astype(np.float64).tofile(f'x{s}-{tf}.f64')
    print(s,'price from',round(x[0,1]),'to',round(x[-1,4]),'lowest',round(x[:,3].min()),'highest',round(x[:,2].max()))
