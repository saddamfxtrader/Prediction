"""does a longer trend say where price goes next? past N days against the next hours, by period"""
import numpy as np
from lab import *
for s,ps in (('a',[('2022-02-10','2022-12-30')]),('b',[('2024-02-10','2025-01-01'),('2025-01-04','2025-12-01'),('2025-12-04','2026-05-29')])):
    k=load(s,'M15'); c=k.c
    for p in ps:
        a,b=when(k,*p); print(p)
        for N in (1,3,7,14,30):
            o=[]
            for H in (4,16,96):
                i=np.arange(a,b-H); d=np.sign(c[i]-c[i-N*96]); x=d*(c[i+H]/c[i]-1); o.append(f'{100*np.mean(x>0):.1f}% ({1e4*x.mean():+.1f} bp)')
            print(f'  the way of the last {N:2d} days, 1h / 4h / 24h later:',' '.join(o))
