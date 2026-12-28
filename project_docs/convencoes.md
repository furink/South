# Convenções do Projeto South

> **Criado em:** 11-12-2026
> **Última atualização:** 22-12-2026
> **Versão:** 1.0

---

## 1. Formato de Datas e Nomenclatura

- Dentro de documentos: `dd-mm-aaaa`.
- Em nomes de arquivos e propriedades de metadados de recursos: `aaaa-mm-dd`.
- Diretórios e arquivos de documentação utilizam `snake_case`.

## 2. Estrutura de Diretórios

- Raiz documental reservada aos documentos mestres (`convencoes.md`, `glossario.md`, `checklist_master.md`, `especificacao_geral_sistema.md` e `INDEX.md`).
- Planos ativos residem em `planos/` e migram para `historico_harness/` após conclusão.
- Planos de lotes do `/planejar-goal` residem em `planos/lotes/aaaa-mm-dd_<objetivo>.md`. O formato é definido no Passo 6 da skill e verificado por `npm run harness:lotes -- validar <arquivo>`. O status dos lotes é calculado e nunca registrado no documento; as datas são gravadas somente pelos comandos.
