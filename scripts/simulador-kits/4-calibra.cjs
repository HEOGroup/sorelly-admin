const fs=require("fs");const D=require("./pastas.cjs").DADOS;const M=require("./modelo.cjs");const {CAT,exp}=M;
const fi=new Map(JSON.parse(fs.readFileSync(D+"/dmafi.json")).map(x=>[x.afi_codigo,x]));
let cs=JSON.parse(fs.readFileSync(D+"/ciclos.json"));
cs.forEach(c=>{const m=c.conds.slice().sort((a,b)=>b.v-a.v)[0];c.plan=Math.max(1,Math.round((Date.parse(fi.get(m.id).afi_prevdevol.slice(0,10))-Date.parse(c.env))/864e5));if(!(c.plan<200))c.plan=c.dias;c.E=CAT.reduce((t,k)=>t+exp(c.T[k]),0);});
const motivo=c=>c.div>Math.max(2,0.1*c.conds.reduce((t,k)=>t+k.sold,0))?"venda nao bate com o kit":c.dias<15?"ciclo com menos de 15 dias":c.dias>75?"ciclo com mais de 75 dias":c.E<30?"menos de 30 pecas":null;
const ex={};cs.forEach(c=>{c.mot=motivo(c);if(c.mot)ex[c.mot]=(ex[c.mot]||0)+1;});const val=cs.filter(c=>!c.mot);
console.log("ciclos",cs.length,"validos",val.length,"zero",val.filter(c=>c.s===0).length,"excluidos",JSON.stringify(ex));
fs.writeFileSync(D+"/ciclos-validos.json",JSON.stringify(val));
const por=new Map();val.forEach(c=>{const l=por.get(c.cli)||[];l.push(c);por.set(c.cli,l);});por.forEach(l=>l.sort((a,b)=>a.env<b.env?-1:1));
const n={};por.forEach(l=>n[l.length]=(n[l.length]||0)+1);console.log("ciclos validos por cliente",JSON.stringify(n));
// BETA: Poisson com efeito fixo cliente×tipo e cliente×ciclo
const clis=[...por.entries()].filter(([,l])=>l.length>=3).map(([,l])=>l.filter(c=>c.s>0));
function ll(beta,lista,cats=CAT){let L=0;for(const l of lista){const n=l.length,K=cats.length;const y=[],x=[];for(const c of l){y.push(cats.map(t=>c.T[t]?c.T[t].s:0));x.push(cats.map(t=>{const e=exp(c.T[t]);return e>0?Math.pow(e,beta):0;}));}
  const a=Array(K).fill(1),g=Array(n).fill(1);const sy=y.map(r=>r.reduce((p,q)=>p+q,0)),sk=cats.map((_,k)=>y.reduce((p,r)=>p+r[k],0));
  for(let it=0;it<25;it++){for(let k=0;k<K;k++){let d=0;for(let i=0;i<n;i++)d+=g[i]*x[i][k];a[k]=d>0?sk[k]/d:0;}for(let i=0;i<n;i++){let d=0;for(let k=0;k<K;k++)d+=a[k]*x[i][k];g[i]=d>0?sy[i]/d:0;}}
  for(let i=0;i<n;i++)for(let k=0;k<K;k++)if(y[i][k]>0&&a[k]*g[i]*x[i][k]>0)L+=y[i][k]*Math.log(a[k]*g[i]*x[i][k]);}return L;}
const grid=[0,.2,.4,.5,.6,.7,.8,.9,1,1.2];
const melhor=(lista,cats)=>{const f=b=>ll(b,lista,cats);let lo=0,hi=1.5;for(let i=0;i<14;i++){const a=lo+(hi-lo)*.382,b=lo+(hi-lo)*.618;if(f(a)<f(b))lo=a;else hi=b;}return (lo+hi)/2;};
console.log("BETA geral",melhor(clis).toFixed(3),"clientes",clis.length);
let s=7;const rnd=()=>(s=(s*16807)%2147483647)/2147483647;const bs=[];for(let i=0;i<12;i++){bs.push(melhor(Array.from({length:700},()=>clis[Math.floor(rnd()*clis.length)])));}bs.sort((a,b)=>a-b);console.log("amostras de 700 clientes",bs.map(x=>x.toFixed(2)).join(" "));
// valor total: venda = k * valor_kit^b com efeito fixo da revendedora (log-log, dentro da revendedora)
let sxy=0,sxx=0,nn=0;por.forEach(l=>{const z=l.filter(c=>c.vS>0);if(z.length<3)return;const X=z.map(c=>Math.log(c.v)),Y=z.map(c=>Math.log(c.vS)),mx=X.reduce((a,b)=>a+b)/z.length,my=Y.reduce((a,b)=>a+b)/z.length;z.forEach((c,i)=>{sxy+=(X[i]-mx)*(Y[i]-my);sxx+=(X[i]-mx)**2;nn++;});});console.log("elasticidade venda x valor do kit (mesma revendedora)",(sxy/sxx).toFixed(3),nn);
