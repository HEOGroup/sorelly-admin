// Sorelly Admin · montagem — domain/cadastro-identidades.js
// IDENTIDADES CONFIRMADAS PELA DIREÇÃO (Marcus, 18 decisões de 15/12/2026). Não é cadastro: só diz quais registros, que continuam nos módulos de hoje, são a MESMA pessoa ou empresa.
// Cada papel, negociação, conta, chave e numerário continua no registro de origem. Nada é somado nem movido.
// rid = "<fonte>:<id do registro>" (os mesmos de domain/cadastro-fontes.js). `exibir` = nome mostrado quando nenhum registro tem o nome certo. Final "|*" = qualquer banco.
// Só entra aqui o que a direção confirmou. Nome, telefone ou chave igual continua sendo só aviso de possível duplicidade.
var IDENTIDADES = [
  {n:"3.1", exibir:"Madalosso", rids:["pf.fornecedores:24", "cp.destinos:dmwpxs7puhoq", "cp.chaves:prest|Madalosso"]},
  {n:"3.3", exibir:"Point", rids:["pf.fornecedores:2", "pf.fornecedores:8"]},
  {n:"3.4", rids:["quadro:diego-franco", "ff.prest:prmwmivfhmlws"]},
  {n:"3.5", exibir:"João · Show Banca", rids:["ff.prest:seed_prest_p3", "cp.chaves:ffp|show banca"]},
  {n:"3.6", exibir:"Greicy", rids:["ff.prest:seed_prest_p4", "ff.prest:cmur2tx3t000002jzy29jkw06", "ff.prest:cmuh7t1js000102kzp4wrf311", "cp.chaves:ffp|greicy"]},
  {n:"3.7", rids:["rh.colab:nickolas-gabriel-leal-neves", "pf.fornecedores:16", "ff.prest:cmtlvleip000002lacghil8ic"]},
  {n:"3.8", rids:["pf.fornecedores:19", "cp.destinos:dmwwbcd3rbft"]},
  {n:"3.9", rids:["pf.fornecedores:48", "cp.destinos:dmx669gzx78o"]},
  {n:"3.10", rids:["rh.colab:priscila-schmidt-pinheiro", "pf.fornecedores:15", "cp.destinos:dmwv4fj8v29d", "cp.chaves:prest|Priscila Schmidt", "ff.prest:seed_prest_p7"]},
  {n:"3.11", rids:["rh.colab:higor-fernando-goulart-de-oliveira", "pf.fornecedores:9", "cp.destinos:dmvpd070toyk", "cp.chaves:prest|Higor Fernando Goulart De Oliveira|*", "ff.prest:seed_prest_p1"]},
  {n:"3.12", rids:["quadro:marco-antonio-de-oliveira", "ff.personas:marco"]},
  {n:"3.13", rids:["quadro:marcus-vinicius-hess-de-oliveira", "ff.personas:marcus", "ff.prest:cmtk19a7q000002l16nsw02kd"]},
  {n:"3.14", rids:["rh.colab:amanda-de-miranda-goncalves", "ff.prest:cmub6rtw4000002l2oewso3qi"]}
];
// Despesa ou referência de evento (3.16 e 3.17): não é pessoa nem empresa. Sai da listagem de Pessoas e empresas; os registros e o histórico ficam nos módulos de origem.
var DESPESAS = ["cp.destinos:dmwmji0j8wct", "cp.destinos:dmwwfr6in6rx", "pf.fornecedores:25", "pf.fornecedores:54"];
// Nome parecido, mas a direção confirmou que são pessoas DIFERENTES (rodada 6, 17/12/2026): não viram "possível duplicidade".
var DISTINTAS = [["ff.prest:seed_prest_p10", "quadro:lucas-rocha-de-oliveira"]];
export { IDENTIDADES, DESPESAS, DISTINTAS };
