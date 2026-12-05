// Quem vê DINHEIRO na montagem (04/12/2026, Marcus: "valores restritos não podem voltar pela API para montadora"). Sem imports: roda nas rotas e no teste scripts/testar-permissoes-montagem.mjs.
// Dinheiro = valor do kit, vendas da revendedora, preço e bônus. Só a Diretoria e a supervisão da montagem. Montadora e bipadora nunca recebem valor.
// Vale pela CONTA que faz o pedido: o "Atuar como" da tela não muda quem o servidor enxerga, então a conferência com conta de montadora é feita aqui, com a identidade dela.
const SUPERVISAO_MONTAGEM = 11;
const GRUPOS_COM_VALOR = ["supervisora", "supervisao", "familia"];
export const veValoresMontagem = (eu) => eu?.perfil === "ADMIN" || (!eu?.repCod && (GRUPOS_COM_VALOR.includes(eu?.grupo) || Number(eu?.pessoaId) === SUPERVISAO_MONTAGEM));

/** Tira o valor do kit de uma lista de registros de montagem (quem não vê dinheiro recebe 0 no lugar). Devolve cópia. */
export const registrosSemValor = (lista) => (Array.isArray(lista) ? lista.map((r) => (r && typeof r === "object" ? { ...r, valorKit: 0 } : r)) : lista);
