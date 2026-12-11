---
name: preparar-ralph
description: >
  Assistente interativo de fatiamento e pré-voo para o Bounded Ralph Loop. Aceita
  planos técnicos, recursos (REC-XXX) ou demandas livres no chat, conduz alinhamento
  rápido, pré-valida writeScope contra .agents/nexus.config.json, apresenta prévia
  tabular para aprovação, grava a fila em .agents/inbox.json e valida via
  nexus:ralph --dry-run e harness:estrategia. Acionada via /preparar-ralph.
---

# Preparar Ralph (Fatiamento Interativo & Pré-Voo)

Transforma planos técnicos, recursos ou demandas em uma fila estruturada e segura em `.agents/inbox.json`, pronta para execução autônoma via `{{cmd:ralph}}` com contexto fresco (5%–25%) por iteração.

---

## Passos de Execução

### Passo 1 — Coletar Entrada Flexível
Aceite qualquer uma das origens abaixo:
<!-- @if profile=enterprise -->
1. **Plano técnico:** caminho em Markdown (ex.: `{{docsDir}}/planos/<plano>.md`).
2. **Recurso(s) existente(s):** identificadores `REC-XXX` (consultando `especificacao.md` e `plano_desenvolvimento.md` em `{{docsDir}}/novos_recursos/`).
<!-- @else -->
1. **Plano técnico:** caminho em Markdown (ex.: `{{lifecycle.docsDir}}/<entrega>/README.md` ou arquivo de plano local).
2. **Entrega(s) existente(s):** consultar `{{lifecycle.docsDir}}/README.md` e o `README.md` da respectiva entrega.
<!-- @endif -->
3. **Demanda livre:** instrução descrita diretamente no chat.

### Passo 2 — Alinhamento & Triagem de Guardrails
1. Se houver ambiguidades de requisito, UX, critérios de aceite ou arquitetura, faça **perguntas objetivas curtas** (preferencialmente de múltipla escolha, uma decisão por pergunta) antes de fatiar.
2. Identifique pontos que exigem aprovação ou ação humana explícita (homologação `🧪 Em Testes`, push remoto, alterações em `.env`, segredos ou instalação de pacotes) e marque a fatia correspondente com `"requer_humano": true`.
3. **Pré-checagem de `writeScope` (Write Jail):** compare todos os arquivos/diretórios que cada fatia precisará editar com `blastRadius.writeScope` (ou `codeDirs` / `docsDir` / `uiSourceDir`) de `.agents/nexus.config.json`.
   - Se alguma fatia precisar escrever fora do escopo padrão (ex.: `bin/`, arquivos de configuração na raiz ou diretórios adicionais), declare explicitamente o campo `"writeScope": ["..."]` no item da Inbox ou alerte o usuário antes da gravação.

### Passo 3 — Fatiamento e Prévia Tabular
Divida o trabalho em fatias pequenas e verificáveis (1 objetivo coeso por item; prefira 3–6 fatias independentes ou sequenciais) e apresente a prévia tabular para confirmação:

| Ordem | ID | Persona | Tier | Critérios de Aceite (Resumo) | `writeScope` Extra | `requer_humano` |
|---|---|---|---|---|---|---|
| 1 | `INB-XXX` | `AGT-004` | `balanced` | ... | — | `false` |
| 2 | `INB-YYY` | `AGT-001` | `balanced` | ... | `bin/` | `false` |

> **Regras de preenchimento:**
> - `personaSugerida`: `AGT-001` (código/UI), `AGT-002` (auditoria/QA), `AGT-003` (especificação/requisitos), `AGT-004` (arquitetura/dados/CLI), `AGT-005` (UX/design), `AGT-006` (consultoria), `AGT-007` (pesquisa/Git).
> - `tier`: `fast` (ajustes triviais/docs), `balanced` (padrão de implementação), `deep` (arquitetura complexa/refatoração crítica).
> - `criterios_aceite`: lista objetiva e testável (obrigatória em toda fatia).
> - **Aguardar confirmação explícita do usuário** antes de gravar em `.agents/inbox.json`.

### Passo 4 — Gravação Atômica e Validação Pré-Voo
Após confirmação do usuário:
1. **Preservar histórico:** leia `.agents/inbox.json` (se não existir, inicialize `{ "ultima_atualizacao": "...", "itens": [] }`), mantendo itens concluídos e demais registros existentes.
2. **Atenção à ordem no `ralph_core.mjs`:** o orquestrador processa os itens pendentes do mais antigo para o mais novo invertendo o array (`inbox.itens.filter(...).reverse()`). Portanto, ao inserir um novo lote no topo do array `itens`, coloque a **última** fatia da ordem de execução no índice `0` e a **primeira** fatia após ela, ou valide a ordem exata no `--dry-run`.
3. **Executar validação pré-voo (Nível 0):**
   ```bash
   {{cmd:ralph}} -- --dry-run
   {{cmd:estrategia}} -- --inbox .agents/inbox.json --json
   ```
4. **Alerta inteligente de ROI:**
   - Se o `harness:estrategia` retornar `modo: "multi_agente"` (fatias disjuntas `🧠 High` sem conflito de escrita) ou `modo: "sessao_unica"` (apenas 1 fatia pequena), alerte o usuário mostrando a alternativa de maior ROI antes de disparar o loop.
   - Se o `harness:estrategia` confirmar `ralph_loop` e o `--dry-run` listar a fila na ordem esperada, informe o comando pronto: `{{cmd:ralph}}`.
