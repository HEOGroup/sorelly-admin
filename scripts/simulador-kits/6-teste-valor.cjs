// Decisão A (valor do kit): qual conta prevê melhor a venda do próximo ciclo? Mesmos casos do teste de composição. Zeros reais ficam.
const fs=require("fs");const D=require("./pastas.cjs").DADOS;const M=require("./modelo.cjs");
const val=JSON.parse(fs.readFileSync(D+"/ciclos-validos.json"));const por=new Map();val.forEach(c=>{const l=por.get(c.cli)||[];l.push(c);por.set(c.cli,l);});por.forEach(l=>l.sort((a,b)=>a.env<b.env?-1:1));
const casos=(de,ate)=>{const o=[];por.forEach(l=>l.forEach((c,i)=>{if(c.env<de||c.env>=ate)return;const h=l.slice(0,i).filter(x=>x.fech<=c.env).reverse();if(h.length>=2)o.push({c,h});}));return o;};
const aj=casos("2026-06-01","2026-10-01"),te=casos("2026-10-01","2026-12-31");const media=v=>v.reduce((a,b)=>a+b,0)/v.length;
const peso=(h,r,n)=>{let a=0,b=0;h.slice(0,n).forEach((c,i)=>{a+=r**i*c.vS;b+=r**i;});return a/b;};
const glob=lst=>media(lst.map(x=>x.c.vS));
const tend=h=>h.length>=4?(h[0].vS+h[1].vS+200)/(h[2].vS+h[3].vS+200):1;
const F={"ultima venda":x=>x.h[0].vS,"media atual (ate 4, sem os zeros)":x=>{const v=x.h.map(c=>c.vS).filter(v=>v>0).slice(0,4);return v.length?media(v):0;},"media ate 4 com zeros":x=>media(x.h.slice(0,4).map(c=>c.vS)),"pesos 40/30/20/10 com zeros":x=>{const w=[.4,.3,.2,.1];let a=0,b=0;x.h.slice(0,4).forEach((c,i)=>{a+=w[i]*c.vS;b+=w[i];});return a/b;}};
const mg=glob(aj);for(const r of [.6,.7,.8,.9])F["recencia "+r+" ate 8"]=x=>peso(x.h,r,8);for(const k of [.5,1,2])F["recencia .8 + puxada para a media geral k="+k]=x=>{const n=x.h.slice(0,8).reduce((a,_,i)=>a+.8**i,0);return (peso(x.h,.8,8)*n+mg*k)/(n+k);};
for(const t of [-.2,.2,.4])F["recencia .8 x tendencia^"+t]=x=>peso(x.h,.8,8)*tend(x.h)**t;
const ev=(l,f)=>{let a=0,s=0,b=0;l.forEach(x=>{const p=f(x);a+=Math.abs(p-x.c.vS);b+=p-x.c.vS;s+=x.c.vS;});return {erro:+(a/s*100).toFixed(1),vies:+(b/s*100).toFixed(1)};};
console.log("ajuste",aj.length,"teste",te.length);const R=[];for(const n in F){const r={conta:n,ajuste:ev(aj,F[n]),teste:ev(te,F[n])};R.push(r);console.log(n.padEnd(48),JSON.stringify(r.ajuste),JSON.stringify(r.teste));}
// tendência se repete?
const g={cresc:[],est:[],queda:[]};te.concat(aj).forEach(x=>{if(x.h.length<4)return;const t=tend(x.h);const k=t>1.2?"cresc":t<.8?"queda":"est";const m4=media(x.h.slice(0,4).map(c=>c.vS)),m2=media(x.h.slice(0,2).map(c=>c.vS));g[k].push([x.c.vS,m4,m2]);});
const T={};for(const k in g){const s=i=>g[k].reduce((a,x)=>a+x[i],0);T[k]={casos:g[k].length,realSobreMedia4:+(s(0)/s(1)).toFixed(3),realSobreUltimas2:+(s(0)/s(2)).toFixed(3)};}console.log(JSON.stringify(T));
// zeros: quem zerou no ciclo anterior
const z=te.concat(aj).filter(x=>x.h[0].vS===0),vz=z.map(x=>x.c.vS);console.log("apos zero: casos",z.length,"zerou de novo",vz.filter(v=>v===0).length,"media seguinte",media(vz).toFixed(0),"media sem zeros previa",media(z.map(F["media atual (ate 4, sem os zeros)"])).toFixed(0));
// venda por valor de kit: quanto do valor enviado vende em cada faixa de media
const fx=[0,400,700,1000,1600,2500,4000,1e9];fx.slice(0,-1).forEach((a,i)=>{const l=te.filter(x=>{const m=F["media atual (ate 4, sem os zeros)"](x);return m>=a&&m<fx[i+1];});if(l.length)console.log("media",a,"n",l.length,"kit medio",Math.round(media(l.map(x=>x.c.v))),"venda seguinte",Math.round(media(l.map(x=>x.c.vS))),"giro R$",(l.reduce((s,x)=>s+x.c.vS,0)/l.reduce((s,x)=>s+x.c.v,0)*100).toFixed(1)+"%");});
fs.writeFileSync(D+"/teste-valor.json",JSON.stringify({ajuste:aj.length,teste:te.length,contas:R,tendencia:T},null,1));
