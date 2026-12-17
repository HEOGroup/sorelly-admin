// 1. Cabeçalhos das condicionais (dmafi) e das vendas (dmach) de 2026. Só leitura (GET).
const {dm}=require("./lib.cjs"),fs=require("fs"),path=require("path");
const D=require("./pastas.cjs").DADOS;
(async()=>{
 const meses=[];for(let m=11;m>=0;m--)meses.push(m);
 const faixa=i=>{const a=new Date(Date.UTC(2026,i,1)),b=new Date(Date.UTC(2026,i+1,1));return {gte:a.toISOString().slice(0,10)+"T00:00:00",lt:b.toISOString().slice(0,10)+"T00:00:00"};};
 const puxa=async(t,campo,campos)=>{const out=[];const fila=meses.slice();await Promise.all(Array.from({length:6},async()=>{while(fila.length){const m=fila.shift();out.push(...await dm.todasAsPaginas(t,{filtro:{[campo]:faixa(m)},campos},400));}}));return out;};
 const t0=Date.now();
 const fi=await puxa("dmafi","afi_data",["afi_codigo","afi_cliente","afi_vendedor","afi_data","afi_status","afi_prevdevol","afi_dtfechamento","afi_dataacerto","afi_valormerc","afi_qtditens","afi_valorvendido","afi_valorretornado","afi_xreposicao","afi_temtroca","afi_codagendamento"]);
 fs.writeFileSync(path.join(D,"dmafi.json"),JSON.stringify(fi));
 const ch=await puxa("dmach","ach_emissao",["ach_codigo","ach_cliente","ach_emissao","ach_datacanc","ach_valormerc","ach_valortotal","ach_vendedor","ach_origem","ach_codorigem","ach_tespadrao","ach_qtdtotal","ach_situacao"]);
 fs.writeFileSync(path.join(D,"dmach.json"),JSON.stringify(ch));
 const c=(l,f)=>{const o={};l.forEach(x=>{const k=f(x);o[k]=(o[k]||0)+1;});return JSON.stringify(Object.fromEntries(Object.entries(o).sort()));};
 console.log("seg",(Date.now()-t0)/1000,"dmafi",fi.length,"dmach",ch.length);
 console.log("fi mes",c(fi,x=>x.afi_data.slice(0,7)));console.log("status",c(fi,x=>x.afi_status));console.log("repos",c(fi,x=>x.afi_xreposicao),"troca",c(fi,x=>x.afi_temtroca));
 console.log("acerto preenchido",fi.filter(x=>x.afi_dataacerto&&!/^(0001|19)/.test(x.afi_dataacerto)).length);
 console.log("F sem fechamento",fi.filter(x=>x.afi_status==="F"&&(!x.afi_dtfechamento||/^(0001|19)/.test(x.afi_dtfechamento))).length);
 console.log("ch origem",c(ch,x=>x.ach_origem),"tes",c(ch,x=>x.ach_tespadrao),"cod orig",ch.filter(x=>x.ach_codorigem).length);
 console.log(JSON.stringify(fi.filter(x=>x.afi_status==="F").slice(100,103)));
})().catch(e=>{console.log("ERRO",e.message);process.exitCode=1;});
