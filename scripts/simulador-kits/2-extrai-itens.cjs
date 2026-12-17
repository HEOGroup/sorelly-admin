// 2. Itens (dmafj e dmaci), produtos e módulos do admin. Só leitura (GET e begin read only).
const {dm,sql}=require("./lib.cjs"),fs=require("fs"),path=require("path");const D=require("./pastas.cjs").DADOS;
const fi=JSON.parse(fs.readFileSync(D+"/dmafi.json")),ch=JSON.parse(fs.readFileSync(D+"/dmach.json"));
async function grava(tab,campo,cods,campos,arq,tam){const w=fs.createWriteStream(D+"/"+arq);const lotes=[];for(let i=0;i<cods.length;i+=tam)lotes.push(cods.slice(i,i+tam));const tot=lotes.length;let f=0,n=0;const falhou=[];
 await Promise.all(Array.from({length:6},async()=>{while(lotes.length){const l=lotes.shift();let t=0;for(;;){try{const r=await dm.todasAsPaginas(tab,{filtro:{[campo]:{in:l}},campos},400);r.forEach(x=>w.write(JSON.stringify(campos.map(c=>x[c]===undefined?null:x[c]))+"\n"));n+=r.length;break;}catch(e){if(++t>5){falhou.push(...l);break;}await new Promise(z=>setTimeout(z,1500*t));}}if(++f%50===0)console.log(tab,f+"/"+tot,n);}}));
 await new Promise(z=>w.end(z));console.log("FIM",tab,"linhas",n,"codigos sem leitura",falhou.length);if(falhou.length)process.exitCode=1;}
(async()=>{
 const t0=Date.now();
 const conds=fi.filter(x=>x.afi_status==="F"&&x.afi_data>="2026-01-01"&&!["04","91","EK"].includes(x.afi_vendedor)).map(x=>x.afi_codigo);
 console.log("conds",conds.length);
 await grava("dmafj","afj_condicional",conds,["afj_condicional","afj_item","afj_produto","afj_quantidade","afj_valorun","afj_qtdvendido","afj_qtdretorno"],"dmafj.ndjson",30);
 const vendas=ch.filter(x=>x.ach_emissao>="2026-01-01"&&x.ach_situacao==="F"&&x.ach_vendedor!=="EK").map(x=>x.ach_codigo);console.log("vendas",vendas.length);
 await grava("dmaci","aci_venda",vendas,["aci_venda","aci_item","aci_produto","aci_quantidade","aci_valorun","aci_valorbase","aci_tes","aci_cancelado","aci_condicional","aci_itemcond"],"dmaci.ndjson",80);
 await sql(async q=>{fs.writeFileSync(D+"/produto.json",JSON.stringify(await q("select codigo,grupo,descricao,precovenda,precobase from sorelly.dm_produto")));
  fs.writeFileSync(D+"/rpf_a.json",JSON.stringify(await q("select chave,valor->>'kitId' kit,valor->>'repCod' rep,valor->>'data' data,valor->>'tipo' tipo,valor->>'modalidade' modalidade,valor->'memoria'->>'valorAcerto' valor,valor->'memoria'->>'dataAcerto' dataacerto,valor->'memoria'->>'vendaLiquida' vliq from sorelly.estado_item where modulo='rpf' and split_part(chave,'_',1)='a'")));
  fs.writeFileSync(D+"/lst.json",JSON.stringify(await q("select k->>'id' id,k->>'codRev' cod,k->>'repCod' rep,k->>'status' st,k->>'tipoKit' tipo,k->>'valor' valor,k->'cond'->'nums' nums,k->'emitidoDm' emit,k->>'criadoEm' criado,k->>'modalidade' modal from sorelly.estado_modulo, jsonb_array_elements(conteudo->'kits') k where modulo='lst'")));
  fs.writeFileSync(D+"/cfg.json",JSON.stringify((await q("select conteudo->'cfg' cfg from sorelly.estado_modulo where modulo='nav'"))[0].cfg));
  fs.writeFileSync(D+"/pref.json",JSON.stringify(await q("select id,respostas,atualizado_em from sorelly.preferencia_app where tem_prefs")));});
 console.log("total seg",Math.round((Date.now()-t0)/1000));
})().catch(e=>{console.log("ERRO",e.message);process.exitCode=1;});
