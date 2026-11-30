-- LIMPEZA DO BANCO (30/11/2026, docs/PERFORMANCE.md). NÃO roda sozinho: rode à noite, um bloco por vez, com a ordem do Leonardo.
-- Medido em 30/11/2026: estado_modulo_log 36 GB (11 GB só em 30/11, quase tudo do loop dos acertos), copia_navegador 316 MB,
-- estado_modulo_copia 308 MB, estado_modulo 424 MB para 68 linhas (inchaço de tanto regravar), tabelas bkp_* e módulos *_bkp*.
-- Antes de rodar: o deploy de 30/11/2026 (versão 0.21.307) precisa estar no ar, senão o histórico volta a crescer.
-- APLICADO em 30/11/2026, à noite, depois do deploy: passo 1 (20.253 linhas) e passo 2 (histórico 37 GB → 4 GB, 146 s travado; módulos 331 MB → 7,9 MB).
-- Passos 3 a 5 NÃO foram rodados (esperam a ordem do Leonardo).

-- 1) HISTÓRICO: troca o conteúdo das linhas grandes (os PDFs e fotos repetidos) por uma marca, mantendo quem, quando, módulo, versão e QUAIS chaves mudaram
--    (a leitura por diferença usa só as chaves). Rode o UPDATE várias vezes até afetar 0 linhas (lotes de 2.000 para não travar a tabela).
update sorelly.estado_modulo_log l
   set dados = (select coalesce(jsonb_object_agg(k, to_jsonb('[conteúdo grande removido na limpeza de 30/11/2026]'::text)), '{}'::jsonb)
                  from jsonb_object_keys(case when jsonb_typeof(l.dados) = 'object' then l.dados else '{}'::jsonb end) k)
 where l.id in (select id from sorelly.estado_modulo_log where modulo <> 'pf' and pg_column_size(dados) > 200000 limit 2000);
-- pf fica de fora: o link público do acerto procura códigos antigos no histórico do pf (src/server/acerto-link.js › chaveDoCodigo).
-- Medido em 30/11/2026, o que este passo toca: aci 17.023 linhas (29 GB, as mesmas cópias do loop dos acertos), lst 2.878 (2 GB), kndados 200, pag 16, nav 1, lp 1.

-- 2) Devolver o espaço ao disco (TRAVA a tabela enquanto roda; à noite). Sem isto o espaço só é reaproveitado, o tamanho não cai.
vacuum (full, analyze) sorelly.estado_modulo_log;
vacuum (full, analyze) sorelly.estado_modulo;

-- 3) Cópia do navegador (fase 1 de 17/11/2026, desligada em 30/11/2026). Antes de apagar, confirme que nada dela falta no banco.
-- drop table sorelly.copia_navegador;

-- 4) Cópias de segurança antigas guardadas como módulo e como tabela (confira a lista antes).
-- select modulo, pg_size_pretty(pg_column_size(conteudo)::bigint), atualizado_em from sorelly.estado_modulo where modulo like '%\_bkp%' or modulo like '%\_antes%' order by 3;
-- delete from sorelly.estado_modulo where (modulo like '%\_bkp%' or modulo like '%\_antes%') and atualizado_em < now() - interval '7 days';
-- select table_name from information_schema.tables where table_schema = 'sorelly' and table_name like 'bkp\_%';
-- drop table sorelly.bkp_20261106_limpeza_testes;   -- (uma linha por tabela da lista acima)

-- 5) Cópia diária: a partir de 30/11/2026 só copia o módulo que mudou. As cópias antigas dos módulos de backup podem sair:
-- delete from sorelly.estado_modulo_copia where modulo like '%\_bkp%' or modulo like '%\_antes%';
-- vacuum (full, analyze) sorelly.estado_modulo_copia;
