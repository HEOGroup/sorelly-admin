// Teste isolado da regra Getnet (Pontual) + Pix abaixo de R$ 1.000 (02/11/2026 → 02/12/2026). Dados inventados; não toca em banco nem em tela.
// Uso: node scripts/testar-getnet-pontual.mjs
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/apps/montagem/domain/getnet-pontual.js", import.meta.url), "utf8").replace(/^export \{[^}]*\};?\s*$/m, "");
const { destinoGetnetInterno } = new Function(src + "\nreturn {destinoGetnetInterno};")();

const PONT = {nome:"Pontual 01/12 à 10/12", total:19556.73, dMin:"2026-12-10", destinoId:"D_PONTUAL"};
const MICH = {nome:"Michele Brito", total:700, dMin:"2026-12-01", destinoId:"D_MICHELE"};
const OUTRO = {nome:"Fornecedor X", total:700, dMin:"2026-12-05", destinoId:"D_X"};
const base = {origem:"interno", cartaoGetnet:true, hoje:"2026-12-02"};
let falhas = 0;
const t = (nome, ok, det) => { console.log((ok ? "OK    " : "FALHA ")+nome+(det ? " — "+det : "")); if(!ok) falhas++; };

let r = destinoGetnetInterno({...base, valor:700, pixAcerto:700, fornAbertos:[PONT]});
t("R$ 300 cartão Getnet + R$ 700 Pix, só a Pontual com dívida: sugere a Pontual", r.aplica && r.rows.length===1 && r.rows[0].destinoId==="D_PONTUAL" && r.rows[0].valor===700, JSON.stringify(r.rows[0]));

r = destinoGetnetInterno({...base, valor:700, pixAcerto:700, fornAbertos:[PONT, MICH]});
t("Pontual e fornecedor vencido de R$ 700: duas opções, sem escolha automática", r.aplica && r.rows.length===0 && /Financeiro escolhe/.test(r.nota), r.nota);

r = destinoGetnetInterno({...base, valor:700, pixAcerto:700, fornAbertos:[PONT, MICH, OUTRO]});
t("Três opções: o Financeiro escolhe", r.rows.length===0 && r.nota.length>0, r.nota);

r = destinoGetnetInterno({...base, valor:700, pixAcerto:700, fornAbertos:[MICH]});
t("Só um fornecedor com dívida de R$ 700 vencida: sugere ele", r.rows.length===1 && r.rows[0].destinoId==="D_MICHELE");

r = destinoGetnetInterno({...base, valor:1000, pixAcerto:1000, fornAbertos:[PONT, MICH]});
t("R$ 1.000 exatos: não aplica (regra vigente)", r.aplica===false && r.rows.length===0);

r = destinoGetnetInterno({...base, valor:1200, pixAcerto:1200, fornAbertos:[PONT]});
t("R$ 1.200: não aplica", r.aplica===false);

r = destinoGetnetInterno({...base, valor:600, pixAcerto:1100, fornAbertos:[PONT]});
t("Dois Pix no acerto (R$ 600 + R$ 500 = R$ 1.100): soma vale, não aplica", r.aplica===false);

r = destinoGetnetInterno({...base, cartaoGetnet:false, valor:700, pixAcerto:700, fornAbertos:[PONT]});
t("Sem cartão na Getnet: não aplica", r.aplica===false);

r = destinoGetnetInterno({...base, origem:"rep", valor:700, pixAcerto:700, fornAbertos:[PONT]});
t("Acerto de representante: não aplica", r.aplica===false);

r = destinoGetnetInterno({...base, valor:300, pixAcerto:300, fornAbertos:[PONT]});
t("Pix de R$ 300 e Pontual com dívida grande: Pontual não serve; sem outra opção, nada sugerido", r.aplica && r.rows.length===0 && r.nota==="");

r = destinoGetnetInterno({...base, valor:300, pixAcerto:300, fornAbertos:[{...PONT, total:650}]});
t("Pix de R$ 300 e Pontual na reta final (saldo R$ 650): sugere a Pontual", r.rows.length===1 && r.rows[0].destinoId==="D_PONTUAL");

console.log(falhas ? "\n"+falhas+" teste(s) falharam" : "\nTodos os testes passaram");
process.exit(falhas ? 1 : 0);
