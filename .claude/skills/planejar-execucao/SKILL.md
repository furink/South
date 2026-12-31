---
name: planejar-execucao
description: >
  Roteador estratégico unificado que analisa demandas, planos ou filas usando o
  classificador determinístico Nível 0 (harness:estrategia), compara Sessão Única,
  Ralph Loop e Multi-Agente em tokens, risco de conflito e tempo, e gera o artefato
  operacional pronto após confirmação. Acionada via /planejar-execucao.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/planejar-execucao/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Planejar Execução (Roteador Estratégico Unificado)

Ponto de entrada único para decidir deterministicamente **como executar** uma demanda complexa — **Sessão Única (Nível 1)**, **Ralph Loop Sequencial** ou **Multi-Agente Paralelo** — evitando tanto saturação de janela de contexto quanto paralelismo desnecessário com risco de conflito.

---

## Passos de Execução

### Passo 1 — Analisar a Demanda em Nível 0 (Zero Tokens)
Execute `npm run harness:estrategia` sobre a entrada disponível:
- Plano técnico: `npm run harness:estrategia -- --plano <arquivo.md> --json`
- Fila existente: `npm run harness:estrategia -- --inbox .agents/inbox.json --json`
- Demanda descrita no chat: `npm run harness:estrategia -- --texto "<resumo com escopo e arquivos>" --json`
- Informe `--plataforma <antigravity|claude|cursor>` quando necessário para mapear o comando correto da plataforma ativa.

### Passo 2 — Tratar Alinhamento Prévio (se aplicável)
Se o classificador retornar `"modo": "alinhamento_previo"`:
1. Apresente os motivos/ambiguidades apontados pelo classificador.
2. Conduza a entrevista de alinhamento (`/grill-me` no Antigravity; perguntas objetivas de múltipla escolha no Claude Code e no Cursor) até fechar critérios de aceite e escopo.
3. Re-execute `npm run harness:estrategia` após o alinhamento antes de prosseguir.

### Passo 3 — Diagnóstico Comparativo Curto
Apresente ao usuário uma tabela comparativa enxuta baseada no payload de `detalhes.comparativo` e `conflitos_write_set`:

| Estratégia | Custo de Tokens | Risco de Conflito | Tempo Estimado | Recomendação |
|---|---|---|---|---|
| **⚡ Sessão Única (Nível 1)** | ... | ... | ... | ... |
| **🔁 Ralph Loop (`nexus:ralph`)** | ... | ... | ... | ... |
| **🐝 Multi-Agente Paralelo** | ... | ... | ... | ... |

Destaque o **`modo` recomendado**, a **confiança**, os **motivos** objetivos e eventuais **alertas de `writeScope`** (`fora_write_scope`). Solicite confirmação explícita via seleção de opções nativa da plataforma (**Antigravity:** ferramenta `ask_question` com a estratégia recomendada primeiro prefixada com `(Recomendado)`; **Claude Code:** ferramenta `AskUserQuestion`; **Cursor:** lista numerada no chat):
- `(Recomendado) <estratégia recomendada>`
- Demais estratégias entre `Sessão Única`, `Ralph Loop` e `Multi-Agente Paralelo`
- `Cancelar`

### Passo 4 — Gerar Artefato Operacional Após Confirmação
Conforme a estratégia confirmada:
1. **Se `sessao_unica` (⚡ Sessão Única — Nível 1):**
   - Gere um roteiro objetivo de execução direta (máx. 3–5 passos), ative a persona adequada via `npm run agt:status` e conclua validando com `npm run harness:loop`.
2. **Se `ralph_loop` (🔁 Ralph Loop Sequencial):**
   - Delegue ao fluxo da skill `/preparar-ralph`: fatie a demanda, valide `writeScope`, grave em `.agents/inbox.json`, rode `npm run nexus:ralph -- --dry-run` e entregue o comando `npm run nexus:ralph` pronto.
3. **Se `multi_agente` (🐝 Multi-Agente Paralelo):**
   - Gere um **briefing shardeado por diretório/arquivos disjuntos** (`write-set overlap = 0`), respeitando os guardrails (`max_depth: 1`, teto de 2–3 workers paralelos, ciclo limitado `Autor ≠ Revisor` e trava de contexto `< 70%`).
   - Mapeie o disparo para a plataforma ativa:
     - **Antigravity:** `/teamwork` ou `swarm` (acionando `npm run agt:status -- --reuniao ...` na abertura e `--modo swarm` / `--liberar-id` por worker).
     - **Claude Code:** *Agent Teams* / *subagents*.
     - **Cursor:** *Background Agents*.
