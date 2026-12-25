import numpy as np,json,glob,datetime as dt; S='/tmp/claude-0/s/721569443474/scratchpad/'
T=np.fromfile('all/t.f64'); n=len(T); a=np.concatenate([np.fromfile(S+'old/m1.f64').reshape(-1,7),np.fromfile(S+'smc/m1.f64').reshape(-1,7)])[:,[0,1,4]]; a=a[np.unique(a[:,0],return_index=True)[1]]
def at(t,c): i=np.minimum(np.searchsorted(a[:,0],t),len(a)-1); return np.where(a[i,0]==t,a[i,c],np.nan)
END=dt.datetime(2026,7,14,tzinfo=dt.UTC).timestamp()*1000
def y(d): z=(at(T+(d+4)*6e4,2)/at(T+d*6e4,1)-1)*1e4; z[T+(d+5)*6e4>END]=np.nan; return z
y0,y1=y(0),y(1); s5=np.full(n,np.nan); s60=s5.copy()
for f in sorted(glob.glob(S+'hunt3/d/BTCUSDT-20*.npy')):
    m=f[-11:-4]; t0=dt.datetime(int(m[:4]),int(m[5:]),1,tzinfo=dt.UTC).timestamp(); c=np.load(f,mmap_mode='r')[3]; i=((T/1000-t0)).round().astype(int); L=len(c)
    nx=f.replace(m,f'{int(m[:4])+int(m[5:])//12}-{int(m[5:])%12+1:02d}'); 
    try: c=np.r_[c,np.load(nx,mmap_mode='r')[3][:600]]
    except FileNotFoundError: pass
    for d,s in ((5,s5),(60,s60)): k=(i>=0)&(i<L)&(i+d+300<len(c)); s[k]=(c[i[k]+d+300].astype(float)/c[i[k]+d]-1)*1e4
A=np.concatenate([np.fromfile(S+f'hunt3/f/{q}.app').reshape(-1,20) for q in ('L21','L22','L23','C24','D24','T25')]); A=A[np.unique(A[:,0],return_index=True)[1]]; i=np.minimum(np.searchsorted(A[:,0],T),len(A)-1); ok=A[i,0]==T; A=np.where(ok[:,None],A[i],np.nan)
np.savez('labels.npz',T=T,y0=y0,y1=y1,s5=s5,s60=s60,main=A[:,9],card=A[:,19],app=A[:,1:19].astype(np.float32)); k=np.isfinite(s5); print(n,'s5 known',k.mean().round(3),'y0~s5',np.corrcoef(y0[k&np.isfinite(y0)],s5[k&np.isfinite(y0)])[0,1].round(3),'trend sides known',np.isfinite(A[:,9]).mean().round(3))
