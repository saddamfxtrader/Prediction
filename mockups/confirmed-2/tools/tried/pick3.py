import sys; J=int(sys.argv[1]); sys.argv=['x','a']
src=open('pick.py').read().split('JOB=')[0]; exec(src)
C=['d1','v1','p0.5','d0.75','e0.5','m0.5','w0.5','z0.5len','z1age']; wo=lambda *a:[x for x in C if x not in a]
T=[('C9',C,8,60,.12,1),('C9 d1.45',C+['d1.45'],8,60,.12,1),('C9 -d.75',wo('d0.75'),8,60,.12,1),('C9 -e.5',wo('e0.5'),8,60,.12,1),
('C9 -m.5',wo('m0.5'),8,60,.12,1),('C9 w1',C+['w1'],8,60,.12,1),('C9 -z.5',wo('z0.5len'),8,60,.12,1),('C9 40t',C,8,40,.18,1)]
for n,u,l,t,lr,mo in T[J::4]: a,b=cv(u,l,t,lr,mo); print(f'{n:12s} {len(u)} leaves {l} trees {t} mono {mo}: loss {a:.5f} lit at 90% right {b:.2f}%',flush=True)
