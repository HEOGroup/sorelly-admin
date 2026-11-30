// Teste do "Status comprador" (Nickolas, 30/11/2026): cadastro de status (nome e cor livres), escolha no material, exclusão só sem uso, desativação
// e independência dos controles do estoque (não mexe em saldo, mínimo, situação, compras, movimentos nem avisos).
// Roda as regras de verdade, sem navegador e sem banco. Uso: node scripts/testar-status-comprador.mjs   (saída 1 = alguma verificação falhou)
import { createJiti } from "jiti";
import path from "node:path";
const raiz = process.argv[2] || process.cwd();
globalThis.localStorage = { getItem(){ return null; }, setItem(){}, removeItem(){} };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener(){}, location:{ search:"" } };
const jiti = createJiti(path.join(raiz, "x.js"), { alias: { "@": path.join(raiz, "src") }, interopDefault: true });
const D = await jiti.import("@/apps/montagem/domain/compras-estoque");

let ok = 0, falha = 0;
const t = (nome, cond, extra) => { if(cond){ ok++; console.log("  OK   "+nome); } else { falha++; console.log("  FALHA "+nome+(extra ? " -> "+extra : "")); } };
let s = { ce: D.ceDemo() };
const run = (op, dados) => { const r = D.ceReduz(s, Object.assign({ type:"CE", op, por:"Teste", porId:29 }, dados)); if(r.patch && r.patch.ce) s = { ce:r.patch.ce }; return r; };
const passou = (r) => !!(r.patch && r.patch.ce);

console.log("1. Começo vazio");
t("nenhum status cadastrado sozinho", (s.ce.statusComprador||[]).length===0);
const antigo = D.ceMigrar(Object.assign({}, D.ceDemo(), { statusComprador:undefined }));
t("estado antigo (sem a lista) ganha a lista vazia", Array.isArray(antigo.statusComprador) && antigo.statusComprador.length===0);


console.log("2. Cadastro");
t("sem nome é recusado", !passou(run("stc_add", { cor:"#22C55E" })));
t("cor inválida é recusada", !passou(run("stc_add", { nome:"Cotando", cor:"verde" })));
let r = run("stc_add", { nome:"Cotando", cor:"#22C55E" });
const st = () => s.ce.statusComprador.find((x) => x.nome==="Negociando" || x.nome==="Cotando");
t("cria com nome e cor escolhidos", passou(r) && st() && st().cor==="#22C55E" && st().ativo===true, r.msg);
t("nome repetido é recusado", !passou(run("stc_add", { nome:"cotando", cor:"#000000" })));
r = run("stc_set", { id:st().id, nome:"Negociando", cor:"#F97316" });
t("edita nome e cor", passou(r) && st().nome==="Negociando" && st().cor==="#F97316", r.msg);
run("stc_add", { nome:"Sem uso", cor:"#94A3B8" }); const semUso = s.ce.statusComprador.find((x) => x.nome==="Sem uso");
t("exclui status sem uso", passou(run("stc_del", { id:semUso.id })) && !s.ce.statusComprador.some((x) => x.nome==="Sem uso"));

console.log("3. No material");
run("mcat_add", { tipoId:"materiais_embalagens", nome:"Teste status" }); const catT = s.ce.matCategorias.find((c) => c.nome==="Teste status");
run("mat_add", { material:"MATERIAL A", unidade:"UN", estoqueMinimo:10, categoriaId:catT.id }); run("mat_add", { material:"MATERIAL B", unidade:"UN", estoqueMinimo:10, categoriaId:catT.id });
const m0 = s.ce.materiais[0], mat = () => s.ce.materiais.find((m) => m.id===m0.id);
const antes = JSON.stringify({ saldo:m0.estoqueAtual, min:m0.estoqueMinimo, cat:m0.categoriaId, peds:s.ce.pedidos.length, movs:s.ce.movimentos.length, sols:s.ce.solicitacoes.length, log:(s.ce.logMateriais||[]).length });
r = run("mat_stc", { id:m0.id, statusId:st().id });
t("escolhe o status no material", passou(r) && String(mat().statusCompradorId)===String(st().id), r.msg);
const depois = JSON.stringify({ saldo:mat().estoqueAtual, min:mat().estoqueMinimo, cat:mat().categoriaId, peds:s.ce.pedidos.length, movs:s.ce.movimentos.length, sols:s.ce.solicitacoes.length, log:(s.ce.logMateriais||[]).length });
t("não mexe em saldo, mínimo, categoria, compras, movimentos, solicitações nem histórico", antes===depois, antes+" vs "+depois);
t("situação do estoque igual", D.statusMaterial(mat())===D.statusMaterial(m0));
t("status em uso NÃO é excluído (pede para desativar)", !passou(r = run("stc_del", { id:st().id })) && /desative/.test(r.msg||""), r.msg);
r = run("stc_set", { id:st().id, ativo:false });
t("desativa o status em uso: continua no material", passou(r) && st().ativo===false && String(mat().statusCompradorId)===String(st().id));
t("desativado não pode ser escolhido de novo", !passou(run("mat_stc", { id:s.ce.materiais[1].id, statusId:st().id })));
r = run("mat_stc", { id:m0.id, statusId:null });
t("remove a seleção (Sem status)", passou(r) && mat().statusCompradorId==null, r.msg);
const salvo = JSON.parse(JSON.stringify(s.ce)), volta = D.ceMigrar(salvo);
run("stc_set", { id:st().id, ativo:true }); run("mat_stc", { id:m0.id, statusId:st().id });
const recarregado = D.ceMigrar(JSON.parse(JSON.stringify(s.ce)));
t("materiais começam Sem status", s.ce.materiais.filter((m) => m.id!==m0.id).every((m) => m.statusCompradorId==null));
t("persiste após recarregar (estado salvo → migrado)", String(recarregado.materiais.find((m) => m.id===m0.id).statusCompradorId)===String(st().id) && !!volta);

console.log("\n"+ok+" OK, "+falha+" falha(s)");
process.exit(falha ? 1 : 0);
