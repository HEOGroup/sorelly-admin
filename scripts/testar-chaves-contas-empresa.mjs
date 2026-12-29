// A chave CPF de uma conta da empresa (cadastro de contas Pix) identifica a conta quando a pessoa tem PF e PJ no mesmo banco. Dados fictícios.
import assert from "node:assert";
import { opcoesConferir, reconhecerBeneficiario } from "@/apps/montagem/domain/beneficiarios-pix";
const cp = { destinos: [{ id: "d1", nome: "Itaú Fulano PJ", tipo: "CNPJ" }] };
const px = { contas: [{ id: "PIX - Itaú Fulano PJ", tipo: "empresa", chaveTipo: "CPF", chave: "111.222.333-44" }, { id: "PIX - ITAÚ PF - FULANO", tipo: "familia", tipoChave: "PHONE", chave: "41999990000" }] };
const L = (chave) => ({ nomeDest: "Fulano de Tal", bancoDest: "ITAU", bancoDestBruto: "Itaú", docDest: "***222333**", chaveDest: chave, chaveTipoDest: "", data: "2026-12-20" });
const da = (o) => o.benef.filter((b) => String(b.origem).includes("contas da empresa"));
let n = 0; const t = (f) => { f(); n++; };
t(() => { const r = reconhecerBeneficiario(opcoesConferir(cp, px).benef, L("11122233344")); assert.equal(r.benef.dono.destinoId, "d1"); assert.equal(r.forca, "chave"); });
t(() => { const r = reconhecerBeneficiario(opcoesConferir(cp, px).benef, L("***222333**")); assert.equal(r && r.forca, "chave"); });
t(() => { const r = reconhecerBeneficiario(opcoesConferir(cp, px).benef, L("41999990000")); assert.ok(!r || r.forca !== "chave"); });
t(() => { const r = reconhecerBeneficiario(opcoesConferir(cp, px).benef, L("")); assert.ok(!r || r.forca !== "chave"); });
t(() => { assert.equal(da(opcoesConferir(cp)).length, 0); });   // sem o cadastro de contas, nada muda
t(() => { const px2 = { contas: px.contas.concat([{ id: "PIX - ITAÚ PF - FULANO 2", tipo: "familia", tipoChave: "CPF", chave: "11122233344" }]) }; assert.equal(da(opcoesConferir(cp, px2)).length, 0); });   // mesma chave na conta PF: não decide
console.log("chaves das contas da empresa: " + n + " OK");
