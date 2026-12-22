"""neural networks that read the raw candles (GRU, and causal convolutions = TCN), one per timeframe, all three depths at once.
argv: gru|tcn tf fold(0..5) ; learned on the blocks bench.py leaves in, answers for the block it leaves out"""
import sys,time,os,torch,torch.nn as nn; os.environ['SEAL']='open'
import bench as B
from cache import parts
from methods import *
kind,tf,fold=sys.argv[1],sys.argv[2],int(sys.argv[3]); mins=float(sys.argv[4]) if len(sys.argv)>4 else 8; torch.set_num_threads(int(os.environ.get('TH','1'))); torch.manual_seed(5); rng=np.random.default_rng(5); SEQ=1024; WARM=384
def look(k):
    r=k.ref; e=unit(k); c=k.c; S=[e,(c-k.o)/r,((np.minimum(c,k.o)-k.l)-(k.h-np.maximum(c,k.o)))/r,(c-ema(c,13))/r/3.6,(c-ema(c,55))/r/7.4,(c-ema(c,200))/r/14]; P=[(k.h-k.l)/r-1,ema((k.h-k.l)/r,14)-1]
    return np.clip(np.nan_to_num(np.column_stack(S+P)),-6,6).astype(np.float32),6
X=[];T=[];o=B.P[(tf,'main')]; at=0; meta=[]
for k,a,b,y,c in parts(tf):
    x,ns=look(k); X.append(x); t=np.zeros((k.n,6),np.float32)
    for d in range(3): t[:,2*d]=(k.A[d]==1)*.5+(k.B[d]==1)*.5; t[:,2*d+1]=(k.A[d]==-1)*.5+(k.B[d]==-1)*.5
    w=np.zeros(k.n,np.float32); blk=np.full(k.n,-1); blk[a:b]=o.blk[at:at+b-a]; nr=np.full(k.n,-1); nr[a:b]=o.near[at:at+b-a]
    if not c: w[a:b]=((blk[a:b]%5!=fold)&~((nr[a:b]>=0)&(nr[a:b]%5==fold)))
    T.append((t,w)); meta.append((a,b,at,c,blk)); at+=b-a
sg=torch.tensor([-1.]*6+[1.]*2)
class Tcn(nn.Module):
    def __init__(s,h=32):
        super().__init__(); s.i=nn.Conv1d(8,h,1); s.d=[1,2,4,8,16,32,64,128]; s.a=nn.ModuleList([nn.Conv1d(h,2*h,3,dilation=q) for q in s.d]); s.b=nn.ModuleList([nn.Conv1d(h,h,1) for _ in s.d]); s.o=nn.Conv1d(h,6,1)
    def forward(s,x):
        x=s.i(x.transpose(1,2)); z=0
        for q,a,b in zip(s.d,s.a,s.b): u,v=a(nn.functional.pad(x,(2*q,0))).chunk(2,1); u=b(torch.tanh(u)*torch.sigmoid(v)); x=x+u; z=z+u
        return s.o(torch.relu(z)).transpose(1,2)
class Gru(nn.Module):
    def __init__(s,h=48): super().__init__(); s.g=nn.GRU(8,h,2,batch_first=True); s.o=nn.Linear(h,6)
    def forward(s,x): return s.o(s.g(x)[0])
m=(Tcn if kind=='tcn' else Gru)(); opt=torch.optim.AdamW(m.parameters(),3e-3,weight_decay=1e-3); t0=time.time()
st=[(j,i) for j,(t,w) in enumerate(T) for i in range(0,len(w)-SEQ,64) if w[i+WARM:i+SEQ].mean()>.5]; steps=0; cost=[]; G=lambda f:float(np.mean(cost[-f:]))
while time.time()-t0<mins*60:
    f=(time.time()-t0)/(mins*60); 
    for g in opt.param_groups: g['lr']=3e-3*min(1,steps/100+.02)*(.5+.5*np.cos(np.pi*f))
    J=[st[q] for q in rng.integers(len(st),size=24)]; x=torch.tensor(np.stack([X[j][i:i+SEQ] for j,i in J])); y=torch.tensor(np.stack([T[j][0][i:i+SEQ] for j,i in J])); w=torch.tensor(np.stack([T[j][1][i:i+SEQ] for j,i in J])); w[:,:WARM]=0
    fl=torch.tensor(rng.random(24)<.5); x[fl]*=sg; y[fl]=y[fl][:,:,[1,0,3,2,5,4]]; l=nn.functional.binary_cross_entropy_with_logits(m(x),y,reduction='none').mean(2); l=(l*w).sum()/w.sum().clamp(min=1); opt.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(m.parameters(),1.); opt.step(); steps+=1; cost.append(float(l))
m.eval(); n=len(o.y); out=np.full((n,6),np.nan,np.float32)
with torch.no_grad():
    for (a,b,at,c,blk),x in zip(meta,X):
        want=np.zeros(len(x),bool); want[a:b]=(blk[a:b]%5==fold) if not c else fold==5
        if not want.any(): continue
        i=0; idx=np.where(want)[0]
        for g in np.split(idx,np.where(np.diff(idx)>1)[0]+1):
            i0=max(0,g[0]-512); z=torch.tensor(x[i0:g[-1]+1])[None]; p=torch.sigmoid(m(z))[0]; q=torch.sigmoid(m(z*sg))[0][:,[1,0,3,2,5,4]]; out[at+g-a]=((p+q)/2).numpy()[g-i0]
np.save(f'r100/net-{kind}-{tf}-{fold}.npy',out); print(kind,tf,fold,'steps',steps,'cost',round(G(200),4),'params',sum(p.numel() for p in m.parameters()),flush=True)
