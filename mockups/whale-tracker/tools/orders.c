/* unzip -p DAY.zip | orders MINUTES WHALES : Binance's aggTrades of a day → one line a minute, and every order of 100,000 dollars or more. An order: trades one after the other with the same time stamp and the same taker's side.
   A minute: number, last price, high, low, then dollars bought and sold of: all; orders to 10 k; from 50 k, 100 k, 250 k, 1 M; then how many of the last four; then of the whole seconds with 100 k, 250 k, 500 k, 1 M or more: bought and sold. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
static double B[1440][6][2], Q[1440][4][2], C[1440], H[1440], L[1440]; static int N[1440][4];
static const double from[4] = {5e4, 1e5, 2.5e5, 1e6}, sec[4] = {1e5, 2.5e5, 5e5, 1e6};
int main(int c, char **v) {
  static char line[512]; FILE *out = fopen(v[1], "w"), *big = fopen(v[2], "w"); if (!out || !big) return 1;
  long long day = -1, ot = -1, os = -1; int oside = 0, om = 0; double ov = 0, sv[2] = {0, 0}, sum = 0, qty = 0; long lines = 0;
#define ORDER() do { if (ot >= 0) { B[om][0][oside] += ov; if (ov <= 1e4) B[om][1][oside] += ov; for (int k = 0; k < 4; k++) if (ov >= from[k]) { B[om][2 + k][oside] += ov; N[om][k]++; } if (ov >= 1e5) fprintf(big, "%lld,%.2f,%.0f,%d\n", ot, ov / qty, ov, oside ? -1 : 1); } } while (0)
#define SECOND() do { if (os >= 0) { int m = (os / 60) % 1440; for (int k = 0; k < 4; k++) if (sv[0] + sv[1] >= sec[k]) { Q[m][k][0] += sv[0]; Q[m][k][1] += sv[1]; } } } while (0)
  while (fgets(line, sizeof line, stdin)) {
    char *p = line, *f[8]; int n = 0; while (n < 8 && p) { f[n++] = p; p = strchr(p, ','); if (p) *p++ = 0; } if (n < 7 || f[0][0] < '0' || f[0][0] > '9') continue;
    double price = atof(f[1]), q = atof(f[2]), usd = price * q; long long t = atoll(f[5]); long long s = t > 100000000000000LL ? t / 1000000 : t / 1000; int side = f[6][0] == 'T' || f[6][0] == 't', m = (int)((s / 60) % 1440); /* the buyer waited: the taker sold */
    if (day < 0) day = s / 86400; if (s / 86400 != day) continue; lines++;
    if (t != ot || side != oside) { ORDER(); ot = t; oside = side; om = m; ov = 0; qty = 0; } ov += usd; qty += q;
    if (s != os) { SECOND(); os = s; sv[0] = sv[1] = 0; } sv[side] += usd; sum += usd;
    C[m] = price; if (price > H[m]) H[m] = price; if (!L[m] || price < L[m]) L[m] = price;
  }
  ORDER(); SECOND();
  for (int m = 0; m < 1440; m++) { fprintf(out, "%lld,%.2f,%.2f,%.2f", day * 1440 + m, C[m], H[m], L[m]); for (int k = 0; k < 6; k++) fprintf(out, ",%.0f,%.0f", B[m][k][0], B[m][k][1]); for (int k = 0; k < 4; k++) fprintf(out, ",%d", N[m][k]); for (int k = 0; k < 4; k++) fprintf(out, ",%.0f,%.0f", Q[m][k][0], Q[m][k][1]); fputc('\n', out); }
  fclose(out); fclose(big); fprintf(stderr, "%ld trades, %.0f M dollars\n", lines, sum / 1e6); return lines < 1000;
}
