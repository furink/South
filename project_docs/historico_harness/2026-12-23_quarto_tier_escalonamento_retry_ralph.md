# Proposta de Melhoria do Harness: 4º Tier (`frontier`) para Escalonamento de Retry no Ralph Loop

> **Criado em:** 18-12-2026
> **Última atualização:** 23-12-2026
> **Status:** Concluído — implementado na camada Core do GruppeDesktop e propagado ao South via `nexus upgrade` (23-12-2026)
> **Escopo:** Harness (`.agents/`) — melhoria interna de infraestrutura de agentes, fora do escopo funcional do sistema South (não registrar em `registro_ideias.md`, `checklist_master.md` ou `especificacao_geral_sistema.md`).

---

## 1. Contexto e Motivação

Na configuração atual do Bounded Ralph Loop (`.agents/nexus.config.json` e `.agents/bin/lib/agent_runner.mjs`), existem três tiers semânticos (`fast`, `balanced` e `deep`) e uma política de escalonamento de retries configurada como:

- `retryEscalation: ["balanced", "deep", "deep"]`
- `ralph.maxRetries: 3`

Anteriormente, o tier `deep` do provider `antigravity` apontava para `gemini-4-carbon-high`, cujo consumo de tokens e cota é significativamente elevado. Para equilibrar custo e qualidade na execução cotidiana de tarefas complexas e primeiros retries, o tier `deep` em `.agents/nexus.config.json` foi ajustado para `gemini-4-neon-high`.

Com esse ajuste, surge uma lacuna estrutural na escada de escalonamento:

1. **Redundância na 3ª tentativa:** como `retryEscalation` repete `"deep"` na 2ª e na 3ª tentativas (`["balanced", "deep", "deep"]`), uma tarefa que falha duas vezes nos gates determinísticos (`lint`, `test`, `build`) acaba executando o mesmo modelo (`gemini-4-neon-high`) na última tentativa disponível.
2. **Ausência de último recurso para casos extremos:** falhas persistentes (como condições de corrida complexas entre processos Electron/IPC ou regressões sutis de tipagem/estado) podem se beneficiar de um modelo frontier mais robusto (`gemini-4-carbon-high`) exclusivamente quando os tiers anteriores não conseguiram resolver após feedback dos gates.

---

## 2. Proposta Técnica

Introduzir um **4º tier semântico** denominado `frontier`, posicionado acima de `deep` exclusivamente como último recurso de escalonamento em retries do Bounded Ralph Loop.

### 2.1. Hierarquia de Tiers e Mapeamento por Provider

Atualizar a ordenação de tiers em `.agents/bin/lib/agent_runner.mjs`:

- `TIERS_VALIDOS`: `['fast', 'balanced', 'deep', 'frontier']`
- `RANK_TIER`: `{ fast: 0, balanced: 1, deep: 2, frontier: 3 }`
- `DEFAULT_RETRY_ESCALATION`: `['balanced', 'deep', 'frontier']`

Mapeamento sugerido por provider em `.agents/nexus.config.json` e `DEFAULT_PROVIDERS`:

| Tier | `antigravity` | `claude` | `cursor` | Uso esperado |
|---|---|---|---|---|
| `fast` | `gemini-4-hydrogen-medium` | `haiku` | `fast` | Tarefas mecânicas ou triviais |
| `balanced` | `gemini-pro-orchestrator-neon` | `sonnet` | `balanced` | Fluxo padrão de implementação |
| `deep` | `gemini-4-neon-high` | `opus` | `deep` | Tarefas complexas e 1º retry |
| `frontier` | `gemini-4-carbon-high` | `opus` | `deep` | Último recurso em retries persistentes |

### 2.2. Gatilho Determinístico de Escalonamento

Não utilizar heurísticas textuais ou classificação subjetiva de "tipo de bug" para acionar o tier `frontier`. O próprio **falhanço comprovado nos gates determinísticos (`lint`, `test`, `build`)** funciona como gatilho objetivo por meio de `retryEscalation: ["balanced", "deep", "frontier"]`:

- **Tarefa iniciada em `fast` ou `balanced`:**
  - Tentativa 1: `fast` ou `balanced`
  - Tentativa 2 (após falha em gate): `deep` (`gemini-4-neon-high`)
  - Tentativa 3 (após 2ª falha em gate): `frontier` (`gemini-4-carbon-high`)
- **Tarefa iniciada em `deep`:**
  - Tentativa 1: `deep` (`gemini-4-neon-high`)
  - Tentativa 2: `deep` (pois `RANK_TIER['deep']` não é menor que o base; mantém `deep` sem queimar `frontier` prematuramente)
  - Tentativa 3: `frontier` (`gemini-4-carbon-high`)

Dessa forma, o consumo do modelo `frontier` fica estritamente restrito ao cenário em que tentativas anteriores com `gemini-4-neon-high` já falharam mesmo recebendo o diagnóstico dos gates.

### 2.3. Fallback Seguro Multi-Provider

Em `resolverExecucaoRunner` (`.agents/bin/lib/agent_runner.mjs`), caso um provider customizado não defina explicitamente `models.frontier`, o resolvedor deve aplicar fallback para `providerCfg.models?.deep || tier` antes de retornar o identificador bruto do tier, evitando comandos inválidos em CLIs externos.

---

## 3. Arquivos Impactados e Camadas do Harness

- `.agents/bin/lib/agent_runner.mjs` *(Camada Core do harness)*:
  - Inclusão do tier `frontier` em `TIERS_VALIDOS`, `RANK_TIER`, `DEFAULT_RETRY_ESCALATION` e `DEFAULT_PROVIDERS`.
  - Fallback de `frontier` para `deep` quando ausente em `providerCfg.models`.
- `.agents/nexus.config.json` *(Configuração do projeto)*:
  - Atualização de `agentRunner.retryEscalation` para `["balanced", "deep", "frontier"]`.
  - Adição da chave `"frontier"` em `agentRunner.providers.<provider>.models`.
- Testes unitários do runner (em `tests/` ou suíte do harness, conforme estrutura ativa no momento da implementação):
  - Cobertura de `resolverTierTentativa` e `resolverExecucaoRunner` validando escalonamento `fast/balanced/deep -> frontier` na 3ª tentativa e fallback de provider sem `frontier`.

> **Observação de governança:** como `.agents/bin/lib/agent_runner.mjs` pertence à camada Core do harness (`scripts/lib/agent_runner.mjs` no manifesto), a alteração deve ser propagada/sincronizada conforme o fluxo oficial do harness para não ser sobrescrita em futuros upgrades.

---

## 4. Critérios de Aceitação e Verificação

- [ ] `resolverTierTentativa('balanced', 3, cfg)` retorna `'frontier'` quando `retryEscalation` é `["balanced", "deep", "frontier"]`.
- [ ] `resolverTierTentativa('deep', 2, cfg)` permanece `'deep'` e `resolverTierTentativa('deep', 3, cfg)` retorna `'frontier'`.
- [ ] `resolverExecucaoRunner` resolve `'frontier'` para `'gemini-4-carbon-high'` no provider `antigravity` e faz fallback para `'deep'` se um provider omitir `models.frontier`.
- [ ] `node .agents/bin/sync_harness.mjs --check` conclui sem divergências.
- [ ] Testes unitários do runner e validações da stack passam sem regressões.
- [ ] Após implementação e validação, migrar este documento via `git mv` para `project_docs/historico_harness/YYYY-MM-DD_quarto_tier_escalonamento_retry_ralph.md` e atualizar `project_docs/INDEX.md`.
