// MODELO (simulador; não faz parte do motor em uso). Conta fixa: mesma entrada = mesma saída.
// Esperado de um tipo c num ciclo em que foram E peças: mu = a_c * E^BETA   (a_c = vendidas das OUTRAS revendedoras do mesmo estrato ÷ soma de E^BETA delas, só ciclos fechados antes)
// nível da revendedora:  T = (soma w*S + kT) / (soma w*mu + kT)
// gosto dela pelo tipo:  D = (soma w*S_c + kD) / (T * soma w*mu_c + kD)        D = 1 quer dizer "igual às outras"
// confiança do tipo:     C = (T*soma w*mu_c) / (T*soma w*mu_c + kD)            0 = sem informação; 1 = muita informação
const CAT=["colares","pulseiras","conjuntos","trios","brincos","select","aneis","infantil","masculino","tornozeleiras"];
const exp=t=>t?Math.max(t.e-t.b-t.o,t.s):0;         // peças disponíveis para venda = enviadas − brinde − troca/indicação/premiação
const faixaV=v=>v<=8500?0:v<=12500?1:2, faixaD=d=>d<=40?0:1;
const estrato=(v,d)=>faixaV(v)+"|"+faixaD(d);
const somaDias=(d,n)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
// referência das outras: soma por estrato dos ciclos fechados em [corte-JANELA, corte)
function referencia(ciclos,corte,beta,janela=120){const de=somaDias(corte,-janela),R={};const poe=(k,c,s)=>{const r=R[k]||(R[k]={});CAT.forEach(t=>{const x=c.T[t],E=exp(x);if(!(E>0))return;const g=r[t]||(r[t]={S:0,M:0,E:0,V:0,n:0});g.S+=s*x.s;g.M+=s*Math.pow(E,beta);g.E+=s*E;g.V+=s*x.vE/x.e*E;g.n+=s;});};
 const por=new Map();ciclos.forEach(c=>{if(c.fech>=corte||c.fech<de)return;poe(estrato(c.v,c.plan),c,1);poe("todas",c,1);const l=por.get(c.cli)||[];l.push(c);por.set(c.cli,l);});
 return {R,por,beta,corte,de,
  a(cli,k,t){const tira=(key)=>{const g=R[key]&&R[key][t];if(!g)return null;let S=g.S,M=g.M,E=g.E,V=g.V,n=g.n;(por.get(cli)||[]).forEach(c=>{if(key!=="todas"&&estrato(c.v,c.plan)!==key)return;const x=c.T[t],e=exp(x);if(!(e>0))return;S-=x.s;M-=Math.pow(e,beta);E-=e;V-=x.vE/x.e*e;n--;});return {S,M,E,V,n};};
   let g=tira(k);if(!g||g.S<100)g=tira("todas");if(!g||!(g.M>0))return null;return {a:g.S/g.M,giro:g.S/g.E,preco:g.V/g.E,media:g.E/g.n,n:g.n};}};}
// hist = ciclos anteriores dela, do mais novo para o mais antigo
function perfil(hist,ref,P){const mu={},S={},E={};let sS=0,sM=0;CAT.forEach(t=>{mu[t]=0;S[t]=0;E[t]=0;});
 hist.forEach((c,i)=>{const w=Math.pow(P.rho,i),k=estrato(c.v,c.plan);CAT.forEach(t=>{const x=c.T[t],e=exp(x);if(!(e>0))return;const r=ref.a(c.cli,k,t);if(!r)return;const m=r.a*Math.pow(e,ref.beta);mu[t]+=w*m;S[t]+=w*x.s;E[t]+=e;sS+=w*x.s;sM+=w*m;});});
 const T=(sS+P.kT)/(sM+P.kT),D={},C={};CAT.forEach(t=>{const m=T*mu[t];D[t]=(S[t]+P.kD)/(m+P.kD);C[t]=m/(m+P.kD);});return {T,D,C,S,E,mu};}
module.exports={CAT,exp,estrato,referencia,perfil,somaDias};
