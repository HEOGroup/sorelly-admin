// Dados e resultados têm nome de revendedora: ficam FORA do projeto (nunca no Git).
const path=require("path"),fs=require("fs"),os=require("os");
const SAIDA=process.env.SIM_SAIDA||path.join(os.homedir(),"Downloads","simulador-kits");const DADOS=process.env.SIM_DADOS||path.join(SAIDA,"dados-brutos");
fs.mkdirSync(DADOS,{recursive:true});module.exports={SAIDA,DADOS};
