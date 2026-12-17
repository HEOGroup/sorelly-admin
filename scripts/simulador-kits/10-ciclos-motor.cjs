// 10. Ciclos de todas as revendedoras pelo MÓDULO OFICIAL do motor novo (domain/motor-kits-ciclos.js) e a referência das semelhantes. Usa os dados já baixados (passos 1 e 2).
const fs=require("fs"),path=require("path"),rl=require("readline");const {jiti,RAIZ}=require("./lib.cjs");const {DADOS:D}=require("./pastas.cjs");
const C=jiti(path.join(RAIZ,"src/apps/montagem/domain/motor-kits-ciclos.js")),M=jiti(path.join(RAIZ,"src/apps/montagem/domain/motor-kits.js")),H=jiti(path.join(RAIZ,"src/apps/montagem/domain/habitual-kits.js"));const J=f=>JSON.parse(fs.readFileSync(D+"/"+f));
const linhas=async(b,fn)=>{for(const f of [b+"-a.ndjson",b+".ndjson"].filter(f=>fs.existsSync(D+"/"+f)))for await(const l of rl.createInterface({input:fs.createReadStream(D+"/"+f)}))if(l)fn(JSON.parse(l));};
(async()=>{
 const prod=new Map(J("produto.json").map(p=>[String(p.codigo).trim(),p])),memo=new Map(),tipo=c=>{if(!memo.has(c))memo.set(c,C.tipoDoProduto(c,prod.get(c)));return memo.get(c);};
 const itens=new Map(),vendas=new Map(),poe=(m,k,a)=>{const l=m.get(k);if(l)l.push(a);else m.set(k,[a]);};
 await linhas("dmafj",a=>poe(itens,a[0],a));await linhas("dmaci",a=>{if(a[8])poe(vendas,a[8],a);});
 const por=new Map();J("dmafi.json").forEach(x=>{if(x.afi_data<"2026-01-01"||["04","91","EK"].includes(x.afi_vendedor)||!["A","F"].includes(x.afi_status))return;poe(por,x.afi_cliente,x);});const kits=[];
 const ciclos=[],tr={};por.forEach(todas=>{kits.push(...H.kitsEnviados(todas,itens,tipo,M.CATS));const conds=todas.filter(x=>x.afi_status==="F");if(!conds.length)return;const r=C.ciclosDaRevendedora({conds,itens,vendas,tipo});ciclos.push(...r.ciclos);r.trilha.forEach(t=>{const k=t.motivo.replace(/condicional \d+/,"outra").replace(/Acerto de \S+ fora da conta\. /,"");tr[k]=(tr[k]||0)+1;});});
 fs.writeFileSync(D+"/ciclos-motor.json",JSON.stringify(ciclos));fs.writeFileSync(D+"/kits-reais.json",JSON.stringify(kits));
 const corte=process.env.SIM_CORTE||ciclos.reduce((m,c)=>c.fech>m?c.fech:m,"");const ref=M.montarReferencia(ciclos,corte,undefined,kits);
 fs.writeFileSync(D+"/referencia-motor-kits.local.json",JSON.stringify(ref));
 const ant=J("ciclos-validos.json"),a=new Map(ant.map(c=>[c.cli+c.env+c.fech,c])),val=ciclos.filter(c=>!c.mot);let ig=0;val.forEach(c=>{const z=a.get(c.cli+c.env+c.fech);if(z&&Math.abs(z.vS-c.vS)<.01&&z.s===c.s&&z.plan===c.plan&&M.CATS.every(t=>(z.T[t]?z.T[t].e:0)===(c.T[t]?c.T[t].e:0)))ig++;});
 console.log("ciclos",ciclos.length,"validos",val.length,"| estudo anterior",ant.length,"iguais",ig,"| trilha",JSON.stringify(tr),"| referencia",ref.de,"a",ref.corte,ref.ciclos,"ciclos, padrao habitual de",ref.habitual.kits,"kits",Math.round(JSON.stringify(ref).length/1024)+" KB");
})().catch(e=>{console.log("ERRO",e.stack);process.exitCode=1;});
