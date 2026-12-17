// Roda tudo em ordem, dentro da pasta do projeto:  node scripts/simulador-kits/rodar.cjs
// --sem-extrair = reusa os dados já baixados (mesmos dados = mesmo resultado).
const {spawnSync}=require("child_process"),path=require("path");const p=["1-extrai-cabecalhos","2-extrai-itens","3-ciclos","4-calibra","5-teste-composicao","6-teste-valor","7-teste-mistura","7b-teste-mistura-nivel","8-simula","9-entrega"];
for(const f of process.argv.includes("--sem-extrair")?p.slice(2):p){console.log("\n== "+f);const r=spawnSync(process.execPath,["--max-old-space-size=8000",path.join(__dirname,f+".cjs")],{stdio:"inherit"});if(r.status!==0){console.log("PAROU em "+f);process.exit(1);}}
