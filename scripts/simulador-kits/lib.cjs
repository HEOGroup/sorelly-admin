// leitura: DevMaster (GET) e banco (begin read only). Rodar de dentro de uma pasta do projeto que tenha .env.local e node_modules.
const path=require("path"),fs=require("fs");
const RAIZ=process.env.SORELLY_RAIZ||process.cwd();
for(const l of fs.readFileSync(path.join(RAIZ,".env.local"),"utf8").split(/\r?\n/)){const m=l.match(/^([A-Z0-9_]+)=(.*)$/);if(m&&!process.env[m[1]])process.env[m[1]]=m[2].replace(/^"|"$/g,"");}
const {createJiti}=require(path.join(RAIZ,"node_modules","jiti"));
const jiti=createJiti(path.join(RAIZ,"x.js"),{alias:{"@":path.join(RAIZ,"src")},interopDefault:true});
const dm=jiti(path.join(RAIZ,"src/server/devmaster2.js"));
const {Client}=require(path.join(RAIZ,"node_modules","pg"));
async function sql(fn){const c=new Client({connectionString:process.env.DATABASE_URL});await c.connect();try{await c.query("begin read only");return await fn((t,p)=>c.query(t,p).then(r=>r.rows));}finally{await c.query("rollback").catch(()=>{});await c.end();}}
async function emLote(tabela,campo,codigos,campos,tam=40,par=6,extra={}){const lotes=[];for(let i=0;i<codigos.length;i+=tam)lotes.push(codigos.slice(i,i+tam));const out=[];let feito=0;
 await Promise.all(Array.from({length:par},async()=>{while(lotes.length){const l=lotes.shift();let t=0;for(;;){try{const r=await dm.todasAsPaginas(tabela,{filtro:{[campo]:{in:l},...extra},campos},400);out.push(...r);break;}catch(e){if(++t>4)throw e;await new Promise(z=>setTimeout(z,1500*t));}}feito++;if(feito%25===0)console.error(tabela,feito,"lotes",out.length);}}));return out;}
module.exports={RAIZ,jiti,dm,sql,emLote};
