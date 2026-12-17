// Teste de previsão (fora da amostra): usa só ciclos fechados até a data de envio do ciclo testado.
const fs=require("fs");const D=require("./pastas.cjs").DADOS;const M=require("./modelo.cjs");const {CAT,exp,estrato}=M;
const val=JSON.parse(fs.readFileSync(D+"/ciclos-validos.json"));const por=new Map();val.forEach(c=>{const l=por.get(c.cli)||[];l.push(c);por.set(c.cli,l);});por.forEach(l=>l.sort((a,b)=>a.env<b.env?-1:1));
const refs=new Map();const ref=(env,b)=>{const c=env.slice(0,8)+(env.slice(8)>="16"?"16":"01");const k=c+b;if(!refs.has(k))refs.set(k,M.referencia(val,c,b));return refs.get(k);};
let fora=0;const casos=(de,ate)=>{const o=[];por.forEach(l=>l.forEach((c,i)=>{if(c.env<de||c.env>=ate)return;const h=l.slice(0,i).filter(x=>x.fech<=c.env).reverse();if(i&&!h.length)fora++;if(h.length)o.push({c,h:h.slice(0,10)});}));return o;};
function avalia(lst,nome,f){let dT=0,dC=0,ae=0,pec=0,nC=0,hit=0,n=0;for(const x of lst){const p=f(x);const y=CAT.map(t=>x.c.T[t]?x.c.T[t].s:0),Y=y.reduce((a,b)=>a+b,0),PP=p.reduce((a,b)=>a+b,0);if(!(PP>0))continue;n++;
   dT+=2*((Y>0?Y*Math.log(Y/PP):0)-(Y-PP));ae+=Math.abs(Y-PP);pec+=Y;
   if(Y>0){nC+=Y;y.forEach((s,k)=>{const q=Math.max(p[k]/PP,1e-4);if(s>0)dC+=2*s*Math.log(s/Y/q);});}}
  return {nome,n,composicao:+(dC/nC).toFixed(4),totalErro:+(ae/pec*100).toFixed(1)};}
const proposta=P=>x=>{const r=ref(x.c.env,P.beta),k=estrato(x.c.v,x.c.plan),f=M.perfil(x.h,r,P);return CAT.map(t=>{const e=exp(x.c.T[t]);const a=r.a(x.c.cli,k,t);return e>0&&a?a.a*Math.pow(e,P.beta)*f.T*f.D[t]:0;});};
const env=x=>CAT.map(t=>exp(x.c.T[t]));const soma=(h,t)=>h.reduce((a,c)=>{const z=c.T[t];if(z){a.s+=z.s;a.e+=exp(z);}return a;},{s:0,e:0});
const bases={
 "A. so pela quantidade enviada":x=>env(x),
 "B. giro medio das outras":x=>{const r=ref(x.c.env,.85),k=estrato(x.c.v,x.c.plan);return CAT.map(t=>{const e=exp(x.c.T[t]),a=r.a(x.c.cli,k,t);return e>0&&a?a.a*Math.pow(e,.85):0;});},
 "C. so o que ela vendeu (recomendacao atual)":x=>{const h=x.h.slice(0,4);return CAT.map(t=>exp(x.c.T[t])>0?soma(h,t).s+.3:0);},
 "C2. recomendacao atual com limites 0,5 a 1,5":x=>{const h=x.h.slice(0,4),v=CAT.map(t=>soma(h,t).s),V=v.reduce((a,b)=>a+b,0),e=env(x),ET=e.reduce((a,b)=>a+b,0);return e.map((q,i)=>V>=10&&q>0?q*Math.max(.5,Math.min(1.5,(v[i]/V)/(q/ET))):q);},
 "D. giro bruto dela":x=>{const h=x.h.slice(0,4);return CAT.map(t=>{const z=soma(h,t);return z.e>0?(z.s+.1)/(z.e+1)*exp(x.c.T[t]):.12*exp(x.c.T[t]);});}};
const aj=casos("2026-08-01","2026-10-01"),te=casos("2026-10-01","2026-12-31");console.log("ajuste",aj.length,"teste",te.length,"sem historico fechado a tempo",fora);
const cand=[];for(const beta of [.7,.85,1])for(const kT of [5,10,20])for(const kD of [10,15,20,30,45])for(const rho of [.6,.8,1])cand.push({beta,kT,kD,rho});
const R=cand.map(P=>({...P,...avalia(aj,"",proposta(P))}));R.sort((a,b)=>a.composicao-b.composicao);console.log("melhores na composicao (ajuste)");R.slice(0,6).forEach(r=>console.log(JSON.stringify(r)));
const porT=R.slice().sort((a,b)=>a.totalErro-b.totalErro);console.log("melhor no total",JSON.stringify(porT[0]));console.log("pior",JSON.stringify(R[R.length-1]));
const b=R[0];console.log("\nTESTE (out a dez)");const res=[];for(const n in bases)res.push(avalia(te,n,bases[n]));res.push(avalia(te,"E. proposta",proposta(b)));res.push(avalia(te,"E2. proposta beta 1",proposta({...b,beta:1})));res.push(avalia(te,"E3. proposta beta .7",proposta({...b,beta:.7})));res.push(avalia(te,"E4. sem recencia",proposta({...b,rho:1})));res.push(avalia(te,"E5. kD 5",proposta({...b,kD:5})));res.push(avalia(te,"E6. kD 40",proposta({...b,kD:40})));res.forEach(r=>console.log(JSON.stringify(r)));
for(const [nm,fn] of [["hist 1",x=>x.h.length===1],["hist 2-3",x=>x.h.length>=2&&x.h.length<=3],["hist 4+",x=>x.h.length>=4]]){const l=te.filter(fn);console.log(nm,l.length,"B",avalia(l,"",bases["B. giro medio das outras"]).composicao,"C",avalia(l,"",bases["C. so o que ela vendeu (recomendacao atual)"]).composicao,"E",avalia(l,"",proposta(b)).composicao);}
// o gosto previsto (D) se confirma? agrupa por D previsto e mede vendido real ÷ esperado pelas outras
const faixas=[0,.75,.9,1.1,1.33,9];const ag=faixas.slice(1).map(()=>({n:0,s:0,m:0,d:0}));te.forEach(x=>{const r=ref(x.c.env,b.beta),k=estrato(x.c.v,x.c.plan),f=M.perfil(x.h,r,b);const mus=CAT.map(t=>{const e=exp(x.c.T[t]),a=r.a(x.c.cli,k,t);return e>0&&a?a.a*Math.pow(e,b.beta):0;});const Y=CAT.reduce((z,t)=>z+(x.c.T[t]?x.c.T[t].s:0),0),MM=mus.reduce((p,q)=>p+q,0);CAT.forEach((t,i)=>{if(!(mus[i]>0))return;const g=ag[faixas.findIndex((z,j)=>f.D[t]>=z&&f.D[t]<faixas[j+1])];g.n++;g.s+=x.c.T[t].s;g.m+=mus[i]*Y/MM;g.d+=f.D[t];});});
console.log("\ngosto previsto x real");ag.forEach((g,i)=>console.log(faixas[i]+" a "+faixas[i+1],"casos",g.n,"previsto",(g.d/g.n).toFixed(2),"real",(g.s/g.m).toFixed(2)));
fs.writeFileSync(D+"/teste.json",JSON.stringify({ajuste:aj.length,teste:te.length,parametros:b,resultado:res,faixas:ag.map((g,i)=>({de:faixas[i],ate:faixas[i+1],casos:g.n,previsto:g.d/g.n,real:g.s/g.m}))},null,1));
