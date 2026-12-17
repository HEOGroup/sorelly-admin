// Monta os CICLOS (acertos) a partir das condicionais fechadas e das vendas, por ID. Saída: dados/ciclos.json + relatório de validação.
const fs=require("fs"),path=require("path"),rl=require("readline");const {jiti,RAIZ}=require("./lib.cjs");const D=require("./pastas.cjs").DADOS;
const {classificarItem}=jiti(path.join(RAIZ,"src/apps/montagem/domain/composicao-kit.js"));
const J=f=>JSON.parse(fs.readFileSync(D+"/"+f));const ok=d=>d&&!/^(0001|18|19)/.test(d);const dia=d=>String(d||"").slice(0,10);const dif=(a,b)=>Math.round((Date.parse(dia(b))-Date.parse(dia(a)))/864e5);
const r2=n=>Math.round(n*100)/100;
// CLASSIFICAÇÃO OFICIAL = grupo do produto na DevMaster (dmaad). O trio de argolas não tem grupo: sai da descrição, dentro de Brincos. Grupos sem categoria (Premium, Collection…) usam a descrição.
const GR={"01":"aneis","15":"aneis","42":"aneis","02":"brincos","28":"brincos","30":"brincos","66":"brincos","65":"brincos","19":"select","40":"select","06":"pulseiras","43":"pulseiras","45":"pulseiras","63":"pulseiras","03":"conjuntos","61":"conjuntos","04":"colares","41":"colares","34":"colares","64":"colares","05":"infantil","60":"infantil","07":"tornozeleiras","62":"tornozeleiras","10":"masculino","13":"pingentes"};
const APOIO=new Set(["08","14","27","31","35","37","32","44"]);
const prod=new Map(J("produto.json").map(p=>[String(p.codigo).trim(),p]));
const SUB={"34":"choker","64":"choker","45":"bracelete","63":"bracelete"};
const memo=new Map();
function tipoDe(c){c=String(c||"").trim();if(memo.has(c))return memo.get(c);const p=prod.get(c);let t,f;
 if(!p){t="sem_cadastro";f="sem_cadastro";}
 else if(APOIO.has(p.grupo)){t="apoio";f="grupo";}
 else{const k=classificarItem(c,p.descricao).tipo;if(k==="flanela"){t="apoio";f="descricao";}else if(GR[p.grupo]){t=GR[p.grupo];f="grupo";if((t==="brincos")&&k==="trios"){t="trios";f="grupo+descricao";}}
  else if(k){t=k;f="descricao";}else{t="outros";f="nenhuma";}}
 const o={t,f,g:p?p.grupo:"",s:p&&SUB[p.grupo]||""};memo.set(c,o);return o;}
const TES={S001:"venda",S002:"venda",S008:"venda",S501:"venda",S502:"venda",S009:"brinde",S503:"brinde",S006:"troca",S504:"troca",S007:"indicacao",S505:"indicacao",S011:"premiacao"};
const linhas=async(f,fn)=>{for await(const l of rl.createInterface({input:fs.createReadStream(D+"/"+f)}))if(l)fn(JSON.parse(l));};
(async()=>{
 const fi=J("dmafi.json"),ch=J("dmach.json"),rel={};
 const it=new Map();let nl=0;const viu=new Set();let dup=0;
 for(const arq of ["dmafj-a.ndjson","dmafj.ndjson"].filter(f=>fs.existsSync(D+"/"+f)))await linhas(arq,a=>{const k=a[0]+"|"+a[1];if(viu.has(k)){dup++;return;}viu.add(k);nl++;const l=it.get(a[0])||[];l.push(a);it.set(a[0],l);});
 const vendaPorCond=new Map(),itv=new Map();const vv=new Set();
 for(const arq of ["dmaci-a.ndjson","dmaci.ndjson"].filter(f=>fs.existsSync(D+"/"+f)))await linhas(arq,a=>{const k=a[0]+"|"+a[1];if(vv.has(k))return;vv.add(k);if(a[7]==="S")return;const l=itv.get(a[0])||[];l.push(a);itv.set(a[0],l);if(a[8]){const m=vendaPorCond.get(a[8])||[];m.push(a);vendaPorCond.set(a[8],m);}});
 rel.itensCond=nl;rel.itensCondRepetidos=dup;rel.itensVenda=vv.size;
 // condicional → resumo por tipo
 const conds=[];let semItens=0;
 for(const x of fi){if(x.afi_status!=="F"||x.afi_data<"2026-01-01"||["04","91","EK"].includes(x.afi_vendedor)||!ok(x.afi_dtfechamento)||(process.env.SIM_ATE&&dia(x.afi_dtfechamento)>process.env.SIM_ATE))continue;const l=it.get(x.afi_codigo);if(!l){semItens++;continue;}
  const tes=new Map();(vendaPorCond.get(x.afi_codigo)||[]).forEach(v=>{const k=v[9];const o=tes.get(k)||{};const t=TES[v[6]]||"outros";o[t]=(o[t]||0)+(+v[3]||0);tes.set(k,o);});
  const c={id:x.afi_codigo,cli:x.afi_cliente,rep:x.afi_vendedor,env:dia(x.afi_data),fech:dia(x.afi_dtfechamento),acP:ok(x.afi_dataacerto)?dia(x.afi_dataacerto):"",repos:x.afi_xreposicao==="S",ag:x.afi_codagendamento||"",vm:+x.afi_valormerc||0,qi:+x.afi_qtditens||0,vv:+x.afi_valorvendido||0,vr:+x.afi_valorretornado||0,T:{},prods:new Map(),q:0,v:0,sold:0,ret:0,apoioQ:0,apoioV:0,vendas:[...new Set((vendaPorCond.get(x.afi_codigo)||[]).map(v=>v[0]))]};
  let dv=0,semTes=0,vSold=0,vRet=0;
  for(const a of l){const q=+a[3]||0,p=+a[4]||0,s=+a[5]||0,r=+a[6]||0,k=tipoDe(a[2]);c.q+=q;c.v+=q*p;c.sold+=s;c.ret+=r;vSold+=s*p;vRet+=r*p;c.prods.set(a[2],(c.prods.get(a[2])||0)+q);
   const ts=tes.get(a[1])||{};let vd=ts.venda||0,br=ts.brinde||0,tr=ts.troca||0,ot=(ts.indicacao||0)+(ts.premiacao||0)+(ts.outros||0);const st=vd+br+tr+ot;
   if(Math.abs(st-s)>0.001){dv+=Math.abs(st-s);if(st===0&&s>0){semTes+=s;}}
   if(Math.abs(q-s-r)>0.001)c.naoFecha=(c.naoFecha||0)+Math.abs(q-s-r);
   if(k.t==="apoio"){c.apoioQ+=q;c.apoioV+=q*p;c.apoioS=(c.apoioS||0)+vd*p;continue;}
   const g=c.T[k.t]||(c.T[k.t]={e:0,vE:0,s:0,vS:0,b:0,o:0,r:0});g.e+=q;g.vE+=q*p;g.s+=vd;g.vS+=vd*p;g.b+=br;g.o+=tr+ot;g.r+=r;}
  c.v=r2(c.v);c.divTes=dv;c.semTes=semTes;conds.push(c);}
 rel.condicionais=conds.length;rel.condSemItens=semItens;
 const pc=(n,d)=>n+" ("+(d?Math.round(n/d*1000)/10:0)+"%)";
 rel.valorConfere=pc(conds.filter(c=>Math.abs(c.v-c.vm)<1).length,conds.length);rel.qtdConfere=pc(conds.filter(c=>Math.abs(c.q-c.qi)<0.5).length,conds.length);
 rel.enviadoIgualVendidoMaisRetorno=pc(conds.filter(c=>!c.naoFecha).length,conds.length);rel.vendidoIgualItensDaVenda=pc(conds.filter(c=>c.divTes<0.5).length,conds.length);
 // concordância da classificação
 let conc=0,tot=0;for(const [c,l] of it){for(const a of l){const p=prod.get(a[2]);if(!p)continue;const o=tipoDe(a[2]);if(o.t==="apoio"||o.f==="descricao")continue;tot++;if((classificarItem(a[2],p.descricao).tipo||"pingentes")===o.t)conc++;}}rel.classificacaoGrupoIgualDescricao=pc(conc,tot);
 const porF={};memo.forEach((o,c)=>{porF[o.f]=(porF[o.f]||0)+1;});rel.produtosPorFonte=porF;
 // ciclos por cliente
 const por=new Map();conds.forEach(c=>{const l=por.get(c.cli)||[];l.push(c);por.set(c.cli,l);});
 const ciclos=[];let reem=0,cont=0;
 const sobre=(a,b)=>{let i=0;a.prods.forEach((q,p)=>{i+=Math.min(q,b.prods.get(p)||0);});return i/Math.max(1,a.q);};
 por.forEach((l,cli)=>{l.sort((a,b)=>a.fech<b.fech?-1:a.fech>b.fech?1:0);
  // condicional fechada sem venda cujas peças reaparecem numa condicional emitida junto do fechamento = reemissão: sai da exposição e passa a data de envio adiante
  const val=[];for(const c of l){if(c.sold===0){const n=l.find(y=>y!==c&&Math.abs(dif(c.fech,y.env))<=5&&y.env>=c.env&&y.fech>=c.fech&&sobre(c,y)>=0.6);if(n){n.envReal=[n.envReal||n.env,c.envReal||c.env].sort()[0];n.veioDe=(n.veioDe||[]).concat(c.veioDe||[],c.id);cont++;continue;}
    if(dif(c.env,c.fech)<=10){reem++;continue;}}val.push(c);}
  let g=null;for(const c of val){if(g&&dif(g.fech,c.fech)<=3){g.cs.push(c);g.fech=c.fech;}else{g={cli,cs:[c],fech:c.fech};ciclos.push(g);}}
 });
 rel.condSemVendaReemitidas=cont;rel.condSemVendaAteDezDias=reem;
 const out=ciclos.map(g=>{const T={};let q=0,v=0,vS=0,s=0,b=0,o=0;g.cs.forEach(c=>{for(const k in c.T){const a=T[k]||(T[k]={e:0,vE:0,s:0,vS:0,b:0,o:0,r:0});for(const z in a)a[z]+=c.T[k][z];}});for(const k in T){q+=T[k].e;v+=T[k].vE;vS+=T[k].vS;s+=T[k].s;b+=T[k].b;o+=T[k].o;for(const z of ["vE","vS"])T[k][z]=r2(T[k][z]);}
  const env=g.cs.map(c=>c.envReal||c.env).sort()[0];const maior=g.cs.slice().sort((a,b)=>b.v-a.v)[0];
  return {cli:g.cli,rep:maior.rep,env,fech:g.fech,dias:dif(env,g.fech),conds:g.cs.map(c=>({id:c.id,env:c.env,fech:c.fech,repos:c.repos||undefined,ag:c.ag||undefined,q:c.q,v:c.v,sold:c.sold,ret:c.ret,apoioQ:c.apoioQ,divTes:c.divTes||undefined,naoFecha:c.naoFecha,valorDif:Math.abs(c.v-c.vm)>=1?r2(c.v-c.vm):undefined,veioDe:c.veioDe,vendas:c.vendas})),q,v:r2(v),s,vS:r2(vS),apoioS:r2(g.cs.reduce((t,c)=>t+(c.apoioS||0),0)),b,o,T,div:g.cs.reduce((t,c)=>t+c.divTes,0),nf:g.cs.reduce((t,c)=>t+(c.naoFecha||0),0)};});
 rel.ciclos=out.length;rel.ciclosVendaZero=out.filter(c=>c.s===0).length;rel.clientes=por.size;
 fs.writeFileSync(D+"/tipos.json",JSON.stringify(Object.fromEntries(memo)));fs.writeFileSync(D+"/ciclos.json",JSON.stringify(out));fs.writeFileSync(D+"/validacao-base.json",JSON.stringify(rel,null,1));console.log(JSON.stringify(rel,null,1));
 const tt={};out.forEach(c=>{for(const k in c.T){const a=tt[k]||(tt[k]={e:0,s:0,vE:0,b:0,o:0});a.e+=c.T[k].e;a.s+=c.T[k].s;a.vE+=c.T[k].vE;a.b+=c.T[k].b;a.o+=c.T[k].o;}});for(const k in tt)console.log(k.padEnd(14),"env",Math.round(tt[k].e),"vend",Math.round(tt[k].s),"giro",(tt[k].s/tt[k].e*100).toFixed(1)+"%","preço",(tt[k].vE/tt[k].e).toFixed(0),"brinde",tt[k].b,"outros",tt[k].o);
 const m={};prod.forEach(()=>0);const nc={};memo.forEach((o,c)=>{if(o.t==="outros"||o.f==="descricao"){const p=prod.get(c);nc[p.grupo+">"+o.t]=(nc[p.grupo+">"+o.t]||0)+1;}});console.log("por descricao/outros (grupo>tipo: produtos)",JSON.stringify(nc));
})();
