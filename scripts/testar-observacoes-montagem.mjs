// Teste do organizador de observações da revendedora (domain/observacoes-kit.js). Roda sem servidor: node scripts/testar-observacoes-montagem.mjs
import { organizarObservacoes } from "../src/apps/montagem/domain/observacoes-kit.js";
let falhas = 0, total = 0;
const ok = (c, msg) => { total++; if(!c){ falhas++; console.log("FALHOU:", msg); } };
const igual = (a, b, msg) => ok(JSON.stringify(a)===JSON.stringify(b), msg+"\n   obtido:  "+JSON.stringify(a)+"\n   esperado: "+JSON.stringify(b));
const textos = (r, cat) => (r.porCategoria.find((g) => g.categoriaId===cat) || {itens:[]}).itens.map((i) => i.textoOrganizado);

// 1) exemplo real da Vanessa
const vanessa = "Colar 2 meninos( ATENÇÃO - igual da foto abaixo)\nBrincos de argola Duo prata e ouro\nGostaria de PINGENTE Masculino apenas do crucifixo liso no OURO\nTrio de brincos no ouro e no prata";
const r = organizarObservacoes(vanessa, {fotos:{colares:["https://x/1.jpg"]}});
igual(textos(r, "colares"), ["Colar de 2 meninos, igual ao modelo da foto enviada."], "colar de 2 meninos com a foto");
igual(textos(r, "brincos"), ["Argolas duo em ouro e prata."], "argolas duo em ouro e prata");
igual(textos(r, "masculino"), ["Pingente de crucifixo liso, somente em ouro."], "apenas vira somente e o metal fica");
igual(textos(r, "trios"), ["Separar modelos em ouro e prata."], "trio de brincos em ouro e prata");
ok(r.original===vanessa, "texto original preservado");
ok(r.itens.length===4, "quatro itens");
igual(r.itens[0].referenciaFotoId, "colares", "o colar aponta para a foto dos colares");
igual(r.itens[2].restricoes, ["somente em ouro"], "a restrição de metal fica registrada");
igual(r.itens[2].metal, ["ouro"], "metal do pingente só ouro");

// 2) sem foto cadastrada: não inventa referência
const semFoto = organizarObservacoes("Colar 2 meninos (igual da foto abaixo)", {fotos:{}});
igual(semFoto.itens[0].referenciaFotoId, null, "sem foto no cadastro, sem vínculo");
igual(textos(semFoto, "colares"), ["Colar de 2 meninos, igual à foto citada."], "texto honesto quando a foto não existe");

// 3) negação nunca vira pedido
const neg = organizarObservacoes("Não quero prata nos brincos", {});
ok(!/^prata/i.test(neg.itens[0].textoOrganizado) && neg.itens[0].metal.length===0, "negação não é recomposta como metal");
igual(neg.itens[0].confianca, "baixa", "negação = confiança baixa");

// 4) frase sem categoria fica com o texto dela, em Outras (null), confiança baixa
const amb = organizarObservacoes("Quero coisas bonitas e variadas", {});
igual([amb.itens[0].categoriaId, amb.itens[0].confianca, amb.itens[0].produto], [null, "baixa", null], "ambígua: sem categoria, sem produto inventado");
ok(/bonitas e variadas/i.test(amb.itens[0].textoOrganizado), "ambígua: o texto dela continua legível");

// 5) restrição sem metal não some
const tam = organizarObservacoes("Anel apenas tamanho 16", {});
ok(/somente tamanho 16/.test(tam.itens[0].textoOrganizado), "apenas tamanho 16 vira somente tamanho 16");
igual(tam.itens[0].categoriaId, "aneis", "anel reconhecido");

// 6) duas categorias na mesma linha se separam; metal não se espalha
const duas = organizarObservacoes("colar de letras e brinco argola ouro", {});
igual(duas.itens.map((i) => i.categoriaId), ["colares", "brincos"], "duas categorias separadas");
igual(duas.itens[0].metal, [], "o ouro não vai para o colar sem ela dizer");
igual(duas.itens[1].metal, ["ouro"], "o ouro fica no brinco");

// 7) abreviação, MAIÚSCULA e pontuação solta
const sujo = organizarObservacoes("- QUERO  pulseira c/ cristal ,em prata", {});
igual(sujo.itens[0].categoriaId, "pulseiras", "pulseira reconhecida");
ok(/com cristal/.test(sujo.itens[0].textoOrganizado) && /em prata/.test(sujo.itens[0].textoOrganizado), "abreviação c/ expandida e metal mantido");

// 8) vazio, limite e hífen no meio da frase
igual(organizarObservacoes("", {}).itens, [], "texto vazio: nenhum item");
igual(organizarObservacoes("   \n  \n", {}).porCategoria, [], "só espaços: nenhum grupo");
ok(organizarObservacoes("brinco ouro\n".repeat(80), {}).itens.length<=30, "no máximo 30 itens");
ok(organizarObservacoes("a".repeat(5000), {}).original.length===2000, "texto limitado a 2.000 caracteres");
igual(organizarObservacoes("Brinco argola - ouro", {}).itens.length, 1, "hífen no meio não quebra a frase");

console.log(falhas ? "\n"+falhas+" de "+total+" verificações falharam" : "\nTODAS as "+total+" verificações passaram");
process.exit(falhas ? 1 : 0);
