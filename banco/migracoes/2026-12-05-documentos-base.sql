-- Base própria dos DOCUMENTOS e VENDAS (05/12/2026, Marcus). Cópia de 2026 das notas fiscais e ORC (dmabl + itens dmabm) e das vendas (dmach + itens dmaci) da DevMaster.
-- Usada por src/server/documentos-base.js (sincronização) e por src/server/vendas-faturamento.js (leitura das telas Vendas e Notas fiscais).
-- NÃO APLICADO no banco de produção: aplicar só com a autorização do Marcus, na sequência de docs/DECISOES.md (05/12/2026, "sequência de implantação").
-- Como aplicar: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f banco/migracoes/2026-12-05-documentos-base.sql
--
-- REVISÃO (06/12/2026):
--  · Só CRIA tabelas e índices novos (dm_doc, dm_doc_item, dm_venda, dm_venda_item). Não altera, não apaga e não lê nenhuma tabela existente.
--  · Reaproveita dm_sync (trava e status) e dm_cliente (nomes), que já existem desde as migrações de 04/12/2026 das condicionais; o CREATE IF NOT EXISTS de dm_sync é só segurança.
--  · Idempotente: pode rodar duas vezes (IF NOT EXISTS em tudo; ADD COLUMN IF NOT EXISTS). Atômica: tudo ou nada (BEGIN/COMMIT + ON_ERROR_STOP).
--  · Isolada: nenhuma chave estrangeira, gatilho ou visão ligada às tabelas das condicionais ou do Admin; tabelas no schema sorelly, nomes com prefixo dm_ como as demais da DevMaster.
--  · Recuperação: nada depende destas tabelas até a ativação (scripts/ativar-documentos.mjs). Para voltar: scripts/ativar-documentos.mjs --desligar (telas voltam a ler ao vivo) e, se for preciso,
--    DROP TABLE sorelly.dm_doc_item, sorelly.dm_doc, sorelly.dm_venda_item, sorelly.dm_venda (só estas quatro) e DELETE FROM sorelly.dm_sync WHERE chave IN ('trava_docs','docs_ultima','docs_ultima_ok','docs_carga','docs_ativacao','docs_remocoes').
--  · Linhas nunca são apagadas pela sincronização: o que some da DevMaster fica com removido_em (rastreabilidade); os itens são trocados por documento, dentro de uma transação.

BEGIN;

CREATE TABLE IF NOT EXISTS sorelly.dm_doc (
  filial text NOT NULL, serie text NOT NULL, numero text NOT NULL, dm_id bigint,
  emissao text, hora text, cliente text, origem text, codorigem text, tipopag text, xformaspagtxt text,
  nfeautorizada text, ambiaut text, chavenfe text, nfeprotocolo text, nfedtproc text, nfedtcanc text, nfejustcanc text, nfemotivo text, finnfe text, tespadrao text, nfeversao text,
  valormerc numeric, valordesconto numeric, valfrete numeric, valseguro numeric, valdespesa numeric, valortotal numeric, qtdtotal numeric,
  valoricms numeric, baseicms numeric, valorpis numeric, valorcofins numeric, valoripi numeric,
  assinatura text, itens_assinatura text, itens_hash text, itens_em timestamptz, removido_em timestamptz, atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (filial, serie, numero));
ALTER TABLE sorelly.dm_doc ADD COLUMN IF NOT EXISTS itens_hash text;
CREATE INDEX IF NOT EXISTS dm_doc_emissao ON sorelly.dm_doc (emissao);
CREATE INDEX IF NOT EXISTS dm_doc_venda ON sorelly.dm_doc (codorigem) WHERE origem = 'V';
CREATE INDEX IF NOT EXISTS dm_doc_numero ON sorelly.dm_doc (filial, numero);
CREATE INDEX IF NOT EXISTS dm_doc_cliente ON sorelly.dm_doc (cliente);
CREATE INDEX IF NOT EXISTS dm_doc_dm_id ON sorelly.dm_doc (filial, dm_id);   -- maior dm_id por filial (sincronização incremental)

CREATE TABLE IF NOT EXISTS sorelly.dm_doc_item (
  filial text NOT NULL, dm_id bigint NOT NULL, serie text NOT NULL, numero text NOT NULL, item text, produto text, descricao text,
  quantidade numeric, um text, valorun numeric, valdesc numeric, valortotal numeric, tes text, cfop text, codncm text, cst text,
  baseicms numeric, aliqicms numeric, valoricms numeric, valpis numeric, valcofins numeric, itemorigem text,
  PRIMARY KEY (filial, dm_id));
CREATE INDEX IF NOT EXISTS dm_doc_item_doc ON sorelly.dm_doc_item (filial, serie, numero);

CREATE TABLE IF NOT EXISTS sorelly.dm_venda (
  codigo text PRIMARY KEY, dm_id bigint, cliente text, emissao text, datafat text, situacao text, vendedor text, tipopag text, nota text, serie text,
  valormerc numeric, valordesc numeric, valortotal numeric,
  assinatura text, itens_assinatura text, itens_hash text, itens_em timestamptz, removido_em timestamptz, atualizado_em timestamptz NOT NULL DEFAULT now());
ALTER TABLE sorelly.dm_venda ADD COLUMN IF NOT EXISTS itens_hash text;
CREATE INDEX IF NOT EXISTS dm_venda_emissao ON sorelly.dm_venda (emissao);
CREATE INDEX IF NOT EXISTS dm_venda_cliente ON sorelly.dm_venda (cliente);
CREATE INDEX IF NOT EXISTS dm_venda_dm_id ON sorelly.dm_venda (dm_id);

CREATE TABLE IF NOT EXISTS sorelly.dm_venda_item (
  dm_id bigint PRIMARY KEY, venda text NOT NULL, item text, produto text, descricao text, tes text, quantidade numeric, valortotal numeric, cancelado text, condicional text);
CREATE INDEX IF NOT EXISTS dm_venda_item_venda ON sorelly.dm_venda_item (venda);
CREATE INDEX IF NOT EXISTS dm_venda_item_cond ON sorelly.dm_venda_item (condicional) WHERE condicional <> '';

-- dm_sync (já existe): chaves novas 'trava_docs', 'docs_ultima', 'docs_ultima_ok', 'docs_carga', 'docs_ativacao', 'docs_remocoes', 'filiais'
CREATE TABLE IF NOT EXISTS sorelly.dm_sync (chave text PRIMARY KEY, valor jsonb, em timestamptz NOT NULL DEFAULT now());

COMMIT;
