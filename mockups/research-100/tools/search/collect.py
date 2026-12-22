import json,urllib.request,urllib.parse,concurrent.futures as cf,time,re,xml.etree.ElementTree as E
Q={'trend detection':['trend detection financial time series real time','trend filtering l1','Kalman filter trend following trading','local linear trend model state space price trend','trend estimation filtering momentum strategies','trend scanning labels financial','nonparametric trend test Mann-Kendall financial price','Savitzky-Golay causal smoothing financial lag','adaptive moving average trading performance','moving average lag reduction zero lag filter trading'],
'change points':['quickest change detection financial drift','CUSUM drift change detection stock price','Bayesian online changepoint detection financial','slow momentum with fast reversion changepoint','change point detection cryptocurrency Bitcoin','disorder problem detection trend change trading','directional change intrinsic time trend reversal'],
'regimes':['hidden Markov model regime bull bear market detection','Markov switching Bitcoin regimes','trend following trading optimal switching regime','bull bear market identification real time dating algorithm','sideways trending market regime classification intraday','jump model regime identification statistical'],
'momentum':['time series momentum','intraday time series momentum','cryptocurrency momentum reversal intraday','Bitcoin trend following technical trading rules profitability','two centuries of trend following','technical analysis moving average predictability Bitcoin returns','momentum turning points','short-term reversal cryptocurrency high frequency'],
'forecasting Bitcoin':['Bitcoin intraday return prediction machine learning','Bitcoin high frequency price direction prediction','cryptocurrency 5-minute price prediction deep learning','Bitcoin price prediction LSTM transformer minute','cryptocurrency market efficiency intraday','Bitcoin order flow imbalance price prediction'],
'machine learning':['financial time series classification deep learning trend prediction','deep learning limit order book prediction','gradient boosting stock direction prediction','random convolutional kernels time series classification','transformer time series forecasting financial','path signature financial time series','wavelet decomposition financial trend prediction','deep momentum networks trend following','financial machine learning backtest overfitting'],
'measures':['Hurst exponent Bitcoin intraday','variance ratio test Bitcoin','efficiency ratio trend strength indicator','average directional index ADX trading performance','volume and trend confirmation technical analysis','realized volatility jumps high frequency Bitcoin','permutation entropy financial market predictability','multi-timeframe technical analysis trading'],
'labels and decision':['triple barrier meta-labeling','probability calibration financial prediction','conformal prediction financial time series','trend labeling stock price machine learning continuous','data snooping technical trading rules reality check','optimal trend following strategy lag noise']}
def get(u):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'research-list/1.0'}),timeout=30).read()
        except Exception as e: time.sleep(1.5*(k+1)); err=e
    print('failed',u[:120],err); return None
def oa(a):
    t,q=a; r=get('https://api.openalex.org/works?'+urllib.parse.urlencode({'search':q,'per-page':30,'select':'id,doi,title,publication_year,type,cited_by_count,primary_location,abstract_inverted_index,relevance_score,is_retracted'}))
    out=[]
    for w in json.loads(r)['results'] if r else []:
        ab=w.get('abstract_inverted_index') or {}; p=sorted((i,x) for x,l in ab.items() for i in l); s=((w.get('primary_location') or {}).get('source') or {})
        out.append(dict(topic=t,q=q,title=w['title'] or '',year=w['publication_year'],type=w['type'],cited=w['cited_by_count'],venue=s.get('display_name') or '',doi=w['doi'] or w['id'],abstract=' '.join(x for _,x in p),retracted=w.get('is_retracted'),src='openalex'))
    return out
def ar(a):
    t,q=a; r=get('https://export.arxiv.org/api/query?'+urllib.parse.urlencode({'search_query':' AND '.join('all:'+w for w in q.split() if len(w)>2),'max_results':20,'sortBy':'relevance'})); N='{http://www.w3.org/2005/Atom}'; out=[]
    if r:
        for e in E.fromstring(r).iter(N+'entry'): out.append(dict(topic=t,q=q,title=' '.join(e.find(N+'title').text.split()),year=int(e.find(N+'published').text[:4]),type='preprint',cited=None,venue='arXiv',doi=e.find(N+'id').text,abstract=' '.join(e.find(N+'summary').text.split()),src='arxiv'))
    return out
L=[(t,q) for t,v in Q.items() for q in v]; print('queries',len(L))
with cf.ThreadPoolExecutor(5) as x: R=[w for o in x.map(oa,L) for w in o]
print('openalex',len(R),flush=True); json.dump(R,open('oa.json','w'))
