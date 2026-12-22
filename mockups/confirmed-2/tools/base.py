"""zips -> arrays. The sealed years (2021, 2023) are refused unless SEAL=open."""
import zipfile,io,os,sys,numpy as np
D=os.path.dirname(os.path.abspath(__file__))
def months(kind,ys):
    out=[]
    for y,m in ys:
        if y in (2021,2023) and os.environ.get('SEAL')!='open': raise SystemExit('sealed year asked for')
        z=zipfile.ZipFile(f'{D}/zip/{kind}-{y}-{m:02d}.zip'); b=z.read(z.namelist()[0])
        if b[:4]==b'open': b=b[b.index(b'\n')+1:]
        a=np.loadtxt(io.BytesIO(b),delimiter=',',usecols=(0,1,2,3,4,5,8,9)); a[:,0]=np.where(a[:,0]>1e14,a[:,0]/1000,a[:,0]); out.append(a)
    return np.concatenate(out)
def fill(a,b,t0,t1):
    """a minute grid; a missing minute is a flat candle without trades. a: spot, b: futures"""
    n=int((t1-t0)//60000); r=[]
    for x in (a,b):
        q=np.full((n,8),np.nan); q[((x[:,0]-t0)//60000).astype(int)]=x; miss=np.isnan(q[:,0]); q[:,0]=t0+60000*np.arange(n)
        c=q[:,4].copy(); idx=np.where(~np.isnan(c),np.arange(n),0); np.maximum.accumulate(idx,out=idx); c=c[idx]
        for j in (1,2,3,4): q[miss,j]=c[miss]
        q[miss,5:]=0; r.append(q); print('missing minutes',int(miss.sum()))
    return r
def group(q,k):
    n=len(q)//k; q=q[:n*k].reshape(n,k,8)
    return np.column_stack([q[:,0,0],q[:,0,1],q[:,:,2].max(1),q[:,:,3].min(1),q[:,-1,4],q[:,:,5].sum(1),q[:,:,6].sum(1),q[:,:,7].sum(1)])
import datetime as dt
ms=lambda y,m:dt.datetime(y,m,1,tzinfo=dt.timezone.utc).timestamp()*1000
SPANS={'a':[(2022,m) for m in range(1,13)],'b':[(y,m) for y in (2024,2025,2026) for m in range(1,13) if (y,m)<=(2026,5)],'s1':[(2021,m) for m in range(1,13)],'s2':[(2023,m) for m in range(1,13)]}
if __name__=='__main__':
    for s in sys.argv[1:]:
        ys=SPANS[s]; y,m=ys[-1]; t1=ms(y+(m==12),m%12+1); sp,fu=fill(months('spot',ys),months('fut',ys),ms(*ys[0]),t1)
        for tf,k in (('M1',1),('M5',5),('M15',15)):
            a=group(sp,k); f=group(fu,k); np.save(f'{D}/{s}-{tf}.npy',a); np.save(f'{D}/{s}-{tf}-fut.npy',f)
            a[:,:6].astype(np.float64).tofile(f'{D}/{s}-{tf}.f64'); print(s,tf,len(a),flush=True)
