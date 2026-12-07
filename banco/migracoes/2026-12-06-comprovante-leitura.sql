-- Cache da leitura dos comprovantes (Pagamentos 2.0, 06/12/2026). O código também cria a tabela se não existir (uma vez por processo).
create table if not exists sorelly.comprovante_leitura (
  arquivo text primary key, versao int not null, leitura jsonb not null, modelo text, entrada int, saida int, criado_em timestamptz not null default now());
