# Cérebro do Financeiro (pasta organizada, 18/11/2026)

Tudo que o Marcus decidiu sobre como o dinheiro anda e como o sistema orienta, por assunto. Leia o índice, depois o arquivo do assunto. Atualize ao decidir algo novo.
**Esta pasta vai para o GitHub (repositório público): sem saldos, sem limites, sem número de conta e sem os valores do dia.**

Documento de memória. Reúne o desenho do setor (CNPJs, contas bancárias, contas dos sócios, Pix direto) e as REGRAS que o Marcus ditou em 18/11/2026 para o sistema orientar sozinho, todo dia, para onde vai o dinheiro. Leia antes de mexer no Direcionar, nos Saldos das contas ou em Contas a pagar. Atualize ao decidir algo novo.

| Arquivo | O que tem |
|---|---|
| [01-desenho-e-fontes.md](01-desenho-e-fontes.md) | Desenho do setor (CNPJs, contas, Pix direto) e as fontes de dados |
| [02-regras-de-orientacao.md](02-regras-de-orientacao.md) | As regras do cérebro, o formato da orientação e o que falta construir |
| [03-contas-caixas-e-bancos.md](03-contas-caixas-e-bancos.md) | Caixas físicos, contas dos sócios, Itaú, empréstimos, transferências |
| [04-pessoas-prestadores-e-quem-faz.md](04-pessoas-prestadores-e-quem-faz.md) | Prestadores e fornecedores no cérebro; quem faz o quê |
| [05-dados-e-qualidade.md](05-dados-e-qualidade.md) | Erros achados na DevMaster, estornos, extrato |
| [06-perguntas-e-respostas.md](06-perguntas-e-respostas.md) | As 12 perguntas da vistoria com as respostas do Marcus e o que ainda está aberto |
| [07-como-funciona-a-devmaster.md](07-como-funciona-a-devmaster.md) | Título real x PREVISÃO, cartão Itaú, "CCI" (prefixo x numerário), Pix de revendedora, diarista e lançamento em dobro |
| [08-mapa-financeiro-devmaster.md](08-mapa-financeiro-devmaster.md) | Mapa de 10/12/2026: banco/caixa, numerário, natureza, título, baixa, estorno e conciliação; função dos caixas de passagem; comparação com o Admin |
| [09-cadastros-rodada-1.md](09-cadastros-rodada-1.md) | Rodada de 11/12/2026: a conta escolhida define a chave; dono de cada dado; códigos ligados, mantidos e desativados; arquivo local da 3110; pendências |

Outros documentos do assunto: `../CAIXA-FINANCEIRO.md`, `../FLUXO-DE-PAGAMENTOS.md`, `../REGRAS-DE-PIX.md`, `../RESULTADO-DO-MES.md`, `../../setores/financeiro/chaves-pix/LEIA-ME.md`.

## Resumo
- Hoje a sócia que cuida do caixa (mãe do Marcus) escreve a orientação à mão, por CNPJ, todo dia: o que vence até uma data, o saldo, e se precisa mandar Pix. O sistema vai fazer esse trabalho: o **cérebro** do Financeiro.
- A orientação é **por CNPJ**. Quem escolhe a conta dentro do CNPJ é o Lucas, no Direcionar.
- A conta a pagar só precisa ser paga **no CNPJ certo**. O banco que a DevMaster marca como "previsto" não importa.
- **Cheque especial conta como dinheiro.** A meta é **nenhuma conta ficar negativa**.
- A avaliação é **refeita todo dia**, com o que foi efetivamente recebido, e olha as contas a pagar **dia a dia no mês**, não só o dia seguinte. O começo do mês (a partir do dia 26) é o ponto crítico: muitas contas e pouco recebimento.

**Princípio do caixa único (Marcus, 18/11/2026):** o dinheiro vem de UM lugar só, os acertos das revendedoras. Por isso o cérebro enxerga tudo junto: CNPJs, contas bancárias, fornecedores, prestadores (da empresa e pessoais) e contas dos sócios. Não existe bloco separado da família na decisão.
