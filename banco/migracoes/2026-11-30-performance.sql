-- Desempenho (30/11/2026). Índices das consultas revistas nesta data. NÃO roda sozinho: quem aplica é o responsável técnico.
-- Como aplicar: psql "$DATABASE_URL" -f banco/migracoes/2026-11-30-performance.sql (cada linha em autocommit).
-- CREATE INDEX CONCURRENTLY não pode rodar dentro de BEGIN/COMMIT (nem em editor que junta tudo numa transação). Não trava gravações; se falhar no meio,
-- fica um índice INVALID: apague com DROP INDEX CONCURRENTLY <nome> e rode a linha de novo.
-- Conferido no banco em 30/11/2026 (pg_indexes): nenhum destes índices existia. Já existiam e não entram aqui: estado_modulo_log (modulo, em),
-- estado_item (modulo, seq), chat_msg (conv, t), venda_composicao (cliente).
-- APLICADO no banco de produção em 30/11/2026: todos os índices abaixo existem e estão válidos (os 2 do estado_modulo_log depois da limpeza da noite).

-- Tabela das linhas pequenas do servidor (src/server/cache-servidor.js). Já existe no banco de produção; o "create" saiu do código do servidor (regra P8), fica aqui para banco novo.
CREATE TABLE IF NOT EXISTS sorelly.cache_servidor (chave text PRIMARY KEY, valor jsonb NOT NULL, em timestamptz NOT NULL DEFAULT now());

-- leitura por diferença dos módulos: diferencaModulo (src/server/estado-modulo.js) "where l.modulo = $1 and l.versao > $2 and l.versao <= $3"
CREATE INDEX CONCURRENTLY IF NOT EXISTS estado_modulo_log_modulo_versao ON sorelly.estado_modulo_log (modulo, versao);

-- consulta/limpeza do histórico só por data, sem módulo (ex.: delete from sorelly.estado_modulo_log where em < now() - interval '45 days'); a limpeza por módulo do gravarModulo usa o (modulo, em) que já existe
CREATE INDEX CONCURRENTLY IF NOT EXISTS estado_modulo_log_em ON sorelly.estado_modulo_log (em);

-- leitura parcial dos módulos por item, parte "mudou no último minuto": lerItens (src/server/estado-itens.js) e respostaItensRep (src/server/rep-filtro.js) "modulo = $1 and seq <= $2 and atualizado_em > now() - interval '1 minute'"
CREATE INDEX CONCURRENTLY IF NOT EXISTS estado_item_modulo_atualizado_em ON sorelly.estado_item (modulo, atualizado_em);

-- filtro da conta de representante: respostaItensRep (src/server/rep-filtro.js) "modulo = $4 and valor->>'repCod' = any($1::text[])" (chaves pa_/pr_/pd_/km_/gv_ e listas de l_/k_/a_ dela)
CREATE INDEX CONCURRENTLY IF NOT EXISTS estado_item_modulo_repcod ON sorelly.estado_item (modulo, (valor ->> 'repCod'));

-- conversas de uma pessoa no chat: app/api/chat/sync e app/api/chat/midia/[key] "membros @> array[$1::text]" (o GIN só serve para @>; "$1 = any(membros)" não usa índice)
CREATE INDEX CONCURRENTLY IF NOT EXISTS chat_conv_membros_gin ON sorelly.chat_conv USING gin (membros);

-- arquivo do chat pela chave: app/api/chat/midia/[key] "where m.dados->'midia'->>'key' = $1" (só mensagens com arquivo entram no índice)
CREATE INDEX CONCURRENTLY IF NOT EXISTS chat_msg_midia_key ON sorelly.chat_msg ((dados -> 'midia' ->> 'key')) WHERE (dados -> 'midia' ->> 'key') IS NOT NULL;

-- dia da venda: ranking das encomendas (src/server/encomendas-ranking.js, vendasPorDia) "coalesce(faturada, emissao) between $1 and $2", resumoVendas(dia) e a limpeza de sincronizarBrindes (src/server/vendas-brinde.js)
CREATE INDEX CONCURRENTLY IF NOT EXISTS venda_composicao_dia ON sorelly.venda_composicao ((coalesce(faturada, emissao)));

-- contato do chat de uma pessoa: cidsDasPessoas (src/server/compras-chat.js) "pessoa_id = any($1::int[]) and status = 'ativo'"
CREATE INDEX CONCURRENTLY IF NOT EXISTS conta_pessoa_id ON sorelly.conta (pessoa_id);
