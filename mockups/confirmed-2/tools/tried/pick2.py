import sys; J=int(sys.argv[1]); sys.argv=['x','a']
src=open('pick.py').read().split('JOB=')[0]; exec(src)
B=['d1','v1','p0.5','d0.75','e0.5','m0.5','d1.45','w0.5','z0.5len','w1','p1','v0.75','z1age','z0.7len','w2','m0.25']; wo=lambda *a:[x for x in B if x not in a]
T=[('B16',B,8,100,.08,0),('B16 mono',B,8,100,.08,1),('B16 80x.1',B,8,80,.1,1),('B16 60x.12',B,8,60,.12,1),
('-w2 m.25',wo('w2','m0.25'),8,80,.1,1),('-z.7',wo('z0.7len'),8,80,.1,1),('-v.75 z.7',wo('v0.75','z0.7len'),8,80,.1,1),('-p1 w1',wo('p1','w1'),8,80,.1,1),
('+a14',B+['a14'],8,80,.1,1),('+z.5age',B+['z0.5age'],8,80,.1,1),('+z1.6age',B+['z1.6age'],8,80,.1,1),('+z1back,len',B+['z1back','z1len'],8,80,.1,1),
('-e.5',wo('e0.5'),8,80,.1,1),('-m.5 m.25',wo('m0.5','m0.25'),8,80,.1,1),('-z1age',wo('z1age'),8,80,.1,1),('-d1.45',wo('d1.45'),8,80,.1,1)]
for n,u,l,t,lr,mo in T[J::4]: a,b=cv(u,l,t,lr,mo); print(f'{n:12s} {len(u)} leaves {l} trees {t} mono {mo}: loss {a:.5f} lit at 90% right {b:.2f}%',flush=True)
