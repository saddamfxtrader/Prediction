/* An OKX order-book day (JSON lines on stdin: a snapshot, then what changed, once a second) → a record every 10 seconds on stdout: float mid, lowest best bid, highest best ask, then what waits (BTC) in 150 steps of 10 dollars
   downwards from the price (bids) and 150 upwards (asks). Records without a book (a gap over 30 s) have mid 0. Built by measure.py: cc -O2. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define MAXP 4000000            /* prices in tenths of a dollar, up to 400,000 $ */
#define N 150
static float *bid, *ask; static long bb = 0, ba = MAXP;
static long tenths(const char *s, char **e) { long v = 0; while (*s >= '0' && *s <= '9') v = v * 10 + *s++ - '0'; v *= 10; if (*s == '.') { s++; if (*s >= '0' && *s <= '9') v += *s++ - '0'; while (*s >= '0' && *s <= '9') s++; } *e = (char *)s; return v; }
static char *side(char *p, float *book, int isbid) {           /* at the '[' of the list; returns the place after it */
  p++; while (*p == '[' || *p == ',') { if (*p == ',') { p++; continue; } char *e; long k = tenths(p + 2, &e); float q = strtof(e + 3, &e); if (k > 0 && k < MAXP) { book[k] = q; if (q > 0) { if (isbid) { if (k > bb) bb = k; } else if (k < ba) ba = k; } } p = strchr(e, ']') + 1; } return p + 1; }
int main(void) {
  bid = calloc(MAXP, sizeof(float)); ask = calloc(MAXP, sizeof(float)); size_t cap = 0; char *line = NULL; long long day = -1, last = 0; long rec = 0; float lo = 1e9f, hi = 0, out[3 + 2 * N];
  while (getline(&line, &cap, stdin) > 0) {
    char *t = strstr(line, "\"ts\":\""), *a = strstr(line, "\"asks\":"), *b = strstr(line, "\"bids\":"); if (!t || !a || !b) continue; long long ts = atoll(t + 6); if (day < 0) day = ts / 86400000 * 86400000;
    while (rec < 8640 && ts >= day + (rec + 1) * 10000LL) {      /* the book as it stood at the end of the ten seconds, before this change */
      memset(out, 0, sizeof out); if (last && bb > 0 && ba < MAXP && day + (rec + 1) * 10000LL - last < 30000) { double mid = (bb + ba) / 20.0; long m = (long)(mid / 10); out[0] = mid; out[1] = lo < 1e9f ? lo : bb / 10.0f; out[2] = hi > 0 ? hi : ba / 10.0f;
        for (int i = 0; i < N; i++) { double s = 0, u = 0; for (long k = (m - i) * 100; k < (m - i + 1) * 100; k++) if (k > 0 && k <= bb) s += bid[k]; for (long k = (m + i) * 100; k < (m + i + 1) * 100; k++) if (k < MAXP && k >= ba) u += ask[k]; out[3 + i] = s; out[3 + N + i] = u; } }
      fwrite(out, sizeof out, 1, stdout); rec++; lo = 1e9f; hi = 0; }
    if (strstr(line, "\"snapshot\"")) { memset(bid, 0, MAXP * sizeof(float)); memset(ask, 0, MAXP * sizeof(float)); bb = 0; ba = MAXP; }
    side(strchr(a, '['), ask, 0); side(strchr(b, '['), bid, 1); while (bb > 0 && bid[bb] <= 0) bb--; while (ba < MAXP - 1 && ask[ba] <= 0) ba++; last = ts; if (bb > 0 && bb / 10.0f < lo) lo = bb / 10.0f; if (ba < MAXP - 1 && ba / 10.0f > hi) hi = ba / 10.0f; }
  memset(out, 0, sizeof out); while (rec < 8640) { fwrite(out, sizeof out, 1, stdout); rec++; } return 0; }
