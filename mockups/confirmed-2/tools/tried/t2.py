import sys
from lab import *
T=sys.argv[1] if len(sys.argv)>1 else ''
b5,b15=load('b','M5'),load('b','M15'); a5,a15=load('a','M5'),load('a','M15')
pa,pb=np.load(f'p-main{T}-a.npy'),np.load(f'p-main{T}-b.npy')
R=[(a5,a15,pa,when(a5,'2022-01-04','2022-12-31'),'2022'),(b5,b15,pb,when(b5,'2024-01-04','2025-01-01'),'2024'),(b5,b15,pb,when(b5,'2025-01-04','2025-12-01'),'2025'),(b5,b15,pb,when(b5,'2025-12-04','2026-05-31'),'VAL')]
def sig(p,th,keep=None):
    s=np.where(p[:,0]>=th,1,np.where(p[:,1]>=th,-1,0)).astype(np.int8)
    if keep:
        was=0
        for i in range(len(s)):
            if s[i]==0 and was and p[i,0 if was>0 else 1]>=keep: s[i]=was
            was=s[i]
    return s
if __name__=='__main__':
    for k,u,p,r,n in R:
        c,s=card(k,u); print('==',n); tell(c,k,'main',r,'card'); tell(s,k,'main',r,'CONFIRMED now')
        for th in (.6,.7,.75,.8,.84,.88): tell(sig(p,th),k,'main',r,f'learned {th}')
