# the closed-candle measures and the app's own Micro / Middle / Main of the minute just closed
import re as _re
for f_ in ('L23','C24','D24','T25'):
    z_=np.load(f'f/{f_}.meta.npz'); a_=z_['T']//1000
    if a_[0]>=t1 if False else (a_[0]>T[-1] or a_[-1]<T[0]): continue
    sn_=list(map(str,z_['sn'])); X_=np.load(f'f/{f_}.X.npy',mmap_mode='r'); mn=(T//60)*60; i_=np.searchsorted(a_,mn); i_=np.minimum(i_,len(a_)-1); ok_=a_[i_]==mn
    for q_,nm_ in enumerate(sn_):
        if _re.match(r'^(M1|M5|M15|H1|H4) (rsi2|rsi3|rsi7|boll20|stoch5|stoch14|from ema21|macd hist|run|body|supertrend|di|takers3|I sweep|M sweep|E sweep|E side|I side|E from level|I from level|E place|M place|gap in|E block|wicks|close in bar)$',nm_) or nm_.startswith('app ') or nm_ in ('from prev high','from prev low','day sweep','from day open','from day vwap'):
            v_=np.asarray(X_[q_])[i_].astype(np.float64); v_[~ok_]=np.nan; F['m '+nm_]=np.where(np.isnan(F.get('m '+nm_,np.full(len(T),np.nan))),v_,F.get('m '+nm_,np.nan))
