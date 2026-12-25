// search <bits.npy> <W> <C> <days> <depth> <keep per bucket> <out>: every pair, then a beam: the kept rules of each frequency x every condition
#include <immintrin.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <fcntl.h>
#include <omp.h>
typedef uint64_t u64; typedef struct { float s; int n,w0,w1; int16_t c[6]; } R;
#define TW 1024
#define PB 48
#define CB 32
static const double E[]={1,3,8,15,30,50,75,100,150,250,400,1500}; enum{NB=11};
static int W,C; static double days; static u64*B; static size_t K;
static inline void push(R*h,size_t*n,R r){ size_t i; if(*n<K){ i=(*n)++; while(i&&h[(i-1)/2].s>r.s){h[i]=h[(i-1)/2]; i=(i-1)/2;} h[i]=r; } else if(r.s>h[0].s){ i=0; for(;;){ size_t a=2*i+1; if(a>=K)break; if(a+1<K&&h[a+1].s<h[a].s)a++; if(h[a].s>=r.s)break; h[i]=h[a]; i=a;} h[i]=r; } }
static int cmp(const void*a,const void*b){ const R*x=a,*y=b; if(x->s!=y->s) return x->s<y->s?1:-1; if(x->n!=y->n) return x->n<y->n?1:-1; return x->w0-y->w0; }
int main(int ac,char**av){ W=atoi(av[2]); C=atoi(av[3]); days=atof(av[4]); int depth=atoi(av[5]); size_t keep=atol(av[6]); K=keep*3; int f=open(av[1],O_RDONLY); struct stat st; fstat(f,&st); char*m=mmap(0,st.st_size,PROT_READ,MAP_PRIVATE|MAP_POPULATE,f,0); size_t off=st.st_size-(size_t)(C+2)*W*8; B=aligned_alloc(64,(size_t)(C+2)*W*8); memcpy(B,m+off,(size_t)(C+2)*W*8); munmap(m,st.st_size); u64*Y0=B,*Y1=B+W,*D=B+2*(size_t)W;
 R*beam=malloc(sizeof(R)*(keep*NB+C)); size_t nb=C; for(int i=0;i<C;i++){ beam[i]=(R){0}; for(int j=0;j<6;j++) beam[i].c[j]=-1; beam[i].c[0]=i; } int T=omp_get_max_threads(); R**H=malloc(sizeof(R*)*T*NB); for(int i=0;i<T*NB;i++) H[i]=malloc(sizeof(R)*K); size_t*HN=malloc(sizeof(size_t)*T*NB); unsigned long long total=0; double t0=omp_get_wtime();
 for(int L=1;L<depth;L++){ memset(HN,0,sizeof(size_t)*T*NB); size_t blocks=(nb+PB-1)/PB; unsigned long long lev=0;
 #pragma omp parallel reduction(+:lev)
 { int me=omp_get_thread_num(); u64*P=aligned_alloc(64,(size_t)3*PB*W*8); static __thread int cn[PB][CB][3];
  #pragma omp for schedule(dynamic,1)
  for(size_t b=0;b<blocks;b++){ int np=nb-b*PB<PB?nb-b*PB:PB; for(int i=0;i<np;i++){ R*r=&beam[b*PB+i]; u64*p=P+(size_t)i*3*W; memcpy(p,D+(size_t)r->c[0]*W,W*8); for(int j=1;j<L;j++){ u64*q=D+(size_t)r->c[j]*W; for(int w=0;w<W;w++) p[w]&=q[w]; } for(int w=0;w<W;w++){ p[W+w]=p[w]&Y0[w]; p[2*W+w]=p[w]&Y1[w]; } }
   for(int c0=0;c0<C;c0+=CB){ if(L==1&&c0+CB<=b*PB) continue; int nc=C-c0<CB?C-c0:CB; memset(cn,0,sizeof cn);
    for(int w0=0;w0<W;w0+=TW){ int e=W-w0<TW?W-w0:TW; for(int i=0;i<np;i++){ u64*p=P+(size_t)i*3*W+w0; for(int j=0;j<nc;j++){ u64*q=D+(size_t)(c0+j)*W+w0; __m512i a=_mm512_setzero_si512(),x=a,y=a; for(int w=0;w<e;w+=8){ __m512i v=_mm512_load_si512(q+w); a=_mm512_add_epi64(a,_mm512_popcnt_epi64(_mm512_and_si512(v,_mm512_load_si512(p+w)))); x=_mm512_add_epi64(x,_mm512_popcnt_epi64(_mm512_and_si512(v,_mm512_load_si512(p+W+w)))); y=_mm512_add_epi64(y,_mm512_popcnt_epi64(_mm512_and_si512(v,_mm512_load_si512(p+2*W+w)))); } cn[i][j][0]+=_mm512_reduce_add_epi64(a); cn[i][j][1]+=_mm512_reduce_add_epi64(x); cn[i][j][2]+=_mm512_reduce_add_epi64(y); } } }
    for(int i=0;i<np;i++){ R*r=&beam[b*PB+i]; for(int j=0;j<nc;j++){ int c=c0+j,skip=0; if(L==1&&c<=r->c[0]) continue; for(int k=0;k<L;k++) if(r->c[k]==c) skip=1; if(skip) continue; lev++; int n=cn[i][j][0]; double pd=n/days; if(pd<1||(L>1&&n==r->n)) continue; int q=0; while(q<NB-1&&pd>=E[q+1]) q++; R z=*r; z.n=n; z.w0=cn[i][j][1]; z.w1=cn[i][j][2]; z.s=(z.w0+z.w1)/(2.f*n); z.c[L]=c; push(H[me*NB+q],&HN[me*NB+q],z); } } } }
  free(P); }
 total+=lev; nb=0; char fn[300]; snprintf(fn,300,"%s-%d.bin",av[7],L+1); FILE*o=fopen(fn,"wb"); printf("%d conditions: %.1f M rules, all %.1f M, %.0f s\n",L+1,lev/1e6,total/1e6,omp_get_wtime()-t0);
 for(int q=0;q<NB;q++){ size_t n=0; for(int t=0;t<T;t++) n+=HN[t*NB+q]; R*all=malloc(sizeof(R)*(n+1)); n=0; for(int t=0;t<T;t++){ memcpy(all+n,H[t*NB+q],sizeof(R)*HN[t*NB+q]); n+=HN[t*NB+q]; } qsort(all,n,sizeof(R),cmp); size_t g=0; for(size_t i=0;i<n&&g<keep;i++){ if(i&&all[i].n==all[i-1].n&&all[i].w0==all[i-1].w0&&all[i].w1==all[i-1].w1) continue; beam[nb++]=all[i]; g++; } if(g) printf("  %4.0f-%4.0f a day: best %.2f %% (%.1f a day), 100th %.2f\n",E[q],E[q+1],100*beam[nb-g].s,beam[nb-g].n/days,g>100?100*beam[nb-g+100].s:0.); free(all); }
 fwrite(beam,sizeof(R),nb,o); fclose(o); fflush(stdout); }
}
