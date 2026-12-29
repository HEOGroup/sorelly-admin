// A troca automática leva o arquivo de uma parte para outra; a trava não pode pôr o arquivo de uma parte por cima do da outra. Dados fictícios.
import assert from "node:assert";
import { protegerComprovanteRecebido } from "@/apps/montagem/domain/comprovantes-direcao";
const f = (x) => ({ url: "/api/arquivo/ar_" + x, nome: x + ".jpg" });
const lf = (a, b, extraB) => ({ "lf_LFR_PX": { linhas: [{ tipo: "pagamento", forma: "pix", valor: 30, pid: "p1", partes: [{ valor: 10, comprovante: a }, Object.assign({ valor: 20, comprovante: b }, extraB || {})] }] } });
const copia = (o) => JSON.parse(JSON.stringify(o));
const troca = { compTrocas: [{ de: f("um"), para: f("dois") }] };   // "um" saiu da parte de 20 e hoje é da parte de 10
let n = 0; const t = (fn) => { fn(); n++; };
t(() => { const g = lf(f("um"), f("dois"), troca), novo = copia(g); assert.equal(protegerComprovanteRecebido(g, novo, false), 0); assert.deepEqual(novo, g); });
t(() => { const g = lf(f("um"), f("dois"), troca), novo = lf(f("um"), f("um")); protegerComprovanteRecebido(g, novo, false); const ps = novo.lf_LFR_PX.linhas[0].partes; assert.equal(ps[0].comprovante.nome, "um.jpg"); assert.equal(ps[1].comprovante.nome, "dois.jpg"); });   // tela antiga na própria parte: volta o novo
t(() => { const g = lf(f("tres"), f("dois"), troca), novo = lf(f("tres"), f("um")); protegerComprovanteRecebido(g, novo, false); assert.equal(novo.lf_LFR_PX.linhas[0].partes[1].comprovante.nome, "dois.jpg"); });
console.log("comprovante trocado entre partes: " + n + " OK");
