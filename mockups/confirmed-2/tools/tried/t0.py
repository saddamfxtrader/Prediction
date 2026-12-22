from lab import *
b5,b15=load('b','M5'),load('b','M15'); a5,a15=load('a','M5'),load('a','M15')
for k,u,P in ((b5,b15,(('2025-01-04','2025-12-01'),('2025-12-04','2026-05-31'),('2024-01-04','2025-01-01'))),(a5,a15,(('2022-01-04','2022-12-31'),))):
    c,s=card(k,u)
    for p in P:
        r=when(k,*p); print(p); tell(c,k,'main',r,'card'); tell(s,k,'main',r,'CONFIRMED')
