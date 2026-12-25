"""six real hours for tests/five.test.js: the candles the page would hold, and what the learned model (Python, LightGBM) said each minute"""
from strict import *; z=np.load('june.npz'); a=ms('2026-06-07T20:30'); q=(T[z['k']]>=a)&(T[z['k']]<a+360*6e4); S='/tmp/claude-0/s/721569443474/scratchpad/'; m=np.fromfile(S+'smc/m1.f64').reshape(-1,7); end=a+360*6e4
num=lambda v:int(v) if float(v).is_integer() else float(repr(round(float(v),5)))
def rows_(k,n,full):
    st=k*6e4; t0=np.floor(a/st)*st-n*st; x=m[(m[:,0]>=t0)&(m[:,0]<np.floor(end/st)*st)].reshape(-1,k,7); r=[[int((y[0,0]-t0)/6e4),num(y[0,1]),num(y[:,2].max()),num(y[:,3].min()),num(y[-1,4])]+([num(y[:,5].sum()),num(y[:,6].sum())] if full else []) for y in x]; return dict(from_=int(t0),rows=r)
says=[[round(float(p),6),int(s) if o else 0,int(g) if o else -1] for p,s,o,g in zip(z['p'][q],z['s'][q],z['on'][q],z['g'][q])]; assert len(says)==360
D=dict(about='BTCUSDT spot, 2026-06-07 20:30 to 2026-06-08 02:30 UTC and the 999 candles before it (data.binance.vision). M1, M15: [minutes from `from`, open, high, low, close, volume, takers\' buys]; M5 without the last two. says: for each minute the number, side and grade of the learned model in Python.',start=int(a),M1=rows_(1,999,True),M5=rows_(5,999,False),M15=rows_(15,999,True),says=says)
for x in ('M1','M5','M15'): D[x]['from']=D[x].pop('from_')
s='{\n'+',\n'.join(f'"{k}": '+('{"from": %d, "rows": [\n%s\n]}'%(v['from'],',\n'.join(json.dumps(r,separators=(',',':')) for r in v['rows'])) if k[0]=='M' else json.dumps(v,separators=(',',':'))) for k,v in D.items())+'\n}\n'; open('/home/user/Prediction/research/five/sample.json','w').write(s); print(len(s),'bytes',{x:len(D[x]['rows']) for x in ('M1','M5','M15')},'called',sum(x[1]!=0 for x in says))
