# Proposta de Melhoria do Harness: Aceleração Nível 0 (Outline AST, Busca em Lote, Snapshot Dinâmico e Loop Aprimorado)

> **Criado em:** 23-12-2026
> **Última atualização:** 23-12-2026
> **Status:** Concluído — implementado na camada Core do GruppeDesktop e propagado ao South via `nexus upgrade` (23-12-2026)
> **Escopo:** Harness (`.agents/`) — melhoria interna de infraestrutura de agentes, fora do escopo funcional do sistema South (não registrar em `registro_ideias.md`, `checklist_master.md` ou `especificacao_geral_sistema.md`).

---

## 1. Contexto e Motivação

A partir da análise comparativa do plugin externo `INK-Q/agy-fast` frente ao harness atual do **South** (GruppeNexus), identificou-se que o repositório já implementa em Nível 0 boa parte das salvaguardas e verificações consolidadas que justificam esse tipo de acelerador:

- `.agents/bin/harness_loop.mjs`: executa *heal* + *blast radius* + verificações em paralelo (`Promise.all`), retornando `✅ LOOP_OK` ou diagnóstico JSON compacto.
- `.agents/bin/harness_map.mjs`: gera o mapa estrutural estático `.agents/codebase_map.md` com proteção contra leitura de arquivos sensíveis (`isArquivoSensivelMapa`).
- `.agents/bin/blast_radius.mjs` e `.agents/bin/nexus_ralph.mjs`: garantem *write jail*, proteção de branch e execução isolada com meta explícita de contexto fresco (`ralph.contextoFrescoAlvo: 5-25%` em `.agents/nexus.config.json`).

Apesar dessa base sólida, ainda existem **lacunas concretas** que elevam o número de turnos e o consumo da janela de contexto em dois cenários recorrentes:

1. **Exploração de código TypeScript/React/Electron:** sem um extrator estrutural de símbolos, o agente frequentemente precisa ler arquivos extensos em `src/main/`, `src/shared/` e `src/renderer/` ou disparar múltiplas buscas seriais apenas para localizar assinaturas, interfaces, exports e faixas de linha.
2. **Orientação inicial em sessões frias do Bounded Ralph Loop:** o mapa `.agents/codebase_map.md` é estático; no início de cada iteração do Ralph Loop, o agente ainda consome turnos iniciais para consultar branch atual, arquivos modificados, commits recentes e estado da fila.
3. **Ciclo de feedback incompleto em falhas de verificação:** `resumirErro` em `harness_loop.mjs` reporta apenas o primeiro erro encontrado por etapa, podendo forçar múltiplos ciclos de correção quando há mais de uma falha simultânea, além de não oferecer uma etapa rápida exclusiva de `typecheck` entre `lint` e `build`.

### Decisão Arquitetural

Em vez de instalar e depender de um plugin externo de terceiros, a proposta adota a implementação de **scripts CLI Nível 0 versionados em `.agents/bin/`**, pelas seguintes razões:

- **Zero novas dependências:** reutiliza exclusivamente Node.js, Git, `ripgrep` (`rg`, opcional com fallback nativo) e o compilador `typescript` já presente em `devDependencies` do projeto.
- **Compatibilidade multiplataforma:** funciona de forma idêntica no Antigravity, Claude Code, Cursor e nas execuções autônomas via `npm run nexus:ralph`.
- **Menor custo fixo de contexto:** evita o overhead permanente de carregar schemas MCP com `eager: true` em sessões curtas, sem abdicar do ganho de compressão de saída nas tarefas médias e grandes.
- **Preservação da experiência nativa de edição:** não reimplementa ferramentas de edição multi-arquivo (como `apply_edits`), mantendo o uso de `edit_file` nativo, visualizador de *diff* e checkpoints das IDEs.

---

## 2. Proposta Técnica

A proposta organiza-se em quatro pilares independentes e complementares, mais a definição explícita dos não-objetivos.

### 2.1. `harness:outline` — Extração de Símbolos via AST TypeScript

**Arquivo previsto:** `.agents/bin/harness_outline.mjs`

- Utiliza a API programática do pacote `typescript` (já instalado em `devDependencies`) para construir a árvore sintática (AST) de arquivos `.ts`, `.tsx`, `.mts`, `.mjs` e `.js`, obtendo precisão sintática real (superior a heurísticas baseadas em expressões regulares).
- Extrai os principais símbolos de cada arquivo com faixa exata de linhas (`L12-L48`) e assinatura resumida:
  - `export`s nomeados e padrão;
  - `interface`s e `type` aliases;
  - `enum`s;
  - `class`es e respectivos métodos;
  - funções e componentes React;
  - constantes exportadas.
- Interface CLI enxuta, aceitando múltiplos arquivos ou diretórios em uma única invocação:
  - `--files <a,b,c>` ou `--dir <caminho>`: alvos a inspecionar;
  - `--exported-only`: restringe a saída à API pública do módulo;
  - `--json`: saída estruturada para consumo por scripts e testes.
- Aplica limites de tamanho de saída para evitar inundação de contexto e bloqueia leitura de arquivos sensíveis (reutilizando `isArquivoSensivelMapa` de `.agents/bin/harness_map.mjs`) bem como caminhos fora da raiz do workspace.

### 2.2. `harness:search` — Busca em Lote Compacta

**Arquivo previsto:** `.agents/bin/harness_search.mjs`

- Executa múltiplas consultas textuais ou regex em uma única chamada de shell:
  - `--queries "q1" "q2" ...` ou entrada estruturada via `--json`;
  - `--regex` (opcional, quando a consulta não for literal);
  - `--scope <dir1,dir2>` (opcional, para restringir subárvores como `src/main,src/shared`).
- Utiliza `rg` (ripgrep) quando disponível no `PATH` do ambiente e realiza **fallback nativo em Node.js** quando ausente, garantindo portabilidade no Windows, Linux e macOS.
- Ignora automaticamente diretórios gerados/externos (`node_modules`, `.git`, `dist`, `dist-electron`, `release`, `coverage`) e arquivos sensíveis (`isArquivoSensivelMapa`).
- Retorna saída compacta agrupada por query e por arquivo, com deduplicação de linhas coincidentes e tetos configuráveis (`--max-per-query`, `--max-total`) para proteger a janela de contexto.

### 2.3. `harness:snapshot` — Snapshot Dinâmico de Sessão e Injeção no Ralph

**Arquivo previsto:** `.agents/bin/harness_snapshot.mjs`

- Complementa o mapa estático `.agents/codebase_map.md` com um snapshot dinâmico ultrarrápido (meta: `< 50 ms`), contendo:
  - branch atual;
  - contagem e lista resumida de arquivos modificados e *untracked* (`git status --short`);
  - últimos 3 commits (`git log -n 3 --oneline`);
  - resumo enxuto do estado de `.agents/inbox.json` e `.agents/handoff.json`, quando existentes.
- Executa exclusivamente subcomandos Git somente-leitura via `execFileSync('git', [...])` (sem `shell: true`), prevenindo injeção de argumentos ou comandos.
- Integração opcional em `montarPrompt` (`.agents/bin/lib/ralph_core.mjs`) para injetar o snapshot compacto no prompt frio de cada iteração do Bounded Ralph Loop, eliminando turnos iniciais de reconhecimento do repositório.

### 2.4. Evolução do Verify-and-Heal Loop

**Arquivo impactado:** `.agents/bin/harness_loop.mjs` (e chave opcional em `.agents/nexus.config.json`)

> **Observação:** `.agents/bin/harness_loop.mjs` já executa as verificações configuradas em paralelo via `Promise.all`.

Propõem-se duas evoluções pontuais e retrocompatíveis:

1. **Etapa rápida `--with-typecheck`:** adiciona suporte à flag `--with-typecheck` em `montarPlanoLoop`, acionando o script `npm run typecheck` (já definido no `package.json` como `tsc --noEmit && tsc -p tsconfig.electron.json --noEmit`). Permite validar tipagem dos processos *renderer* e *electron* sem o custo integral de `vite build`.
2. **Múltiplos erros resumidos em `resumirErro`:** evolui a função para extrair até `N` erros distintos resumidos (`erros: [{ erro, arquivo, linha }]`, padrão `N = 5`), **preservando os campos atuais** (`erro`, `arquivo`, `linha`) referentes ao primeiro erro para total retrocompatibilidade. Assim, o agente consegue corrigir múltiplos erros independentes em um único ciclo.

### 2.5. Escopo Explicitamente Fora desta Proposta (Não-Objetivos)

- **Não implementar `apply_edits` (motor próprio de edição multi-arquivo):** a edição nativa via `edit_file` (incluindo múltiplas substituições no mesmo arquivo com `Edits`) já atende o caso de uso sem contornar o visualizador de *diff* nem os checkpoints da IDE.
- **Não implementar servidor MCP próprio nesta fase:** um *thin wrapper* MCP local só deve ser reavaliado caso, após adoção real dos scripts CLI Nível 0, a latência de *spawn* de shell no Windows se revele um gargalo mensurável.

---

## 3. Arquitetura, Segurança e Camadas do Harness

### 3.1. Guardrails Obrigatórios

Todos os novos scripts devem obedecer integralmente a três invariantes de segurança:

- **Workspace Jail:** resolver e normalizar caminhos reais (`fs.realpathSync` quando aplicável), rejeitando qualquer acesso fora de `RAIZ` (`../`, caminhos absolutos externos ou *symlinks* que escapem do repositório).
- **Proteção de segredos:** reutilizar `isArquivoSensivelMapa` de `.agents/bin/harness_map.mjs` para nunca listar, pesquisar ou analisar conteúdo de arquivos `.env` (exceto modelos `.env.example`/`.env.sample`), chaves privadas, certificados ou bancos SQLite locais.
- **Git somente-leitura:** invocar `git` exclusivamente via `execFileSync('git', [...])` com lista estática de subcomandos de leitura (`status`, `log`, `branch`/`rev-parse`), sem interpolação em shell.

### 3.2. Arquivos Impactados e Camadas do Harness

| Arquivo | Camada / Papel | Alteração prevista |
|---|---|---|
| `.agents/bin/harness_outline.mjs` | Harness (novo script) | Extrator de símbolos via AST TypeScript com guardrails de escopo e segredos |
| `.agents/bin/harness_search.mjs` | Harness (novo script) | Busca em lote via `rg` com fallback nativo em Node.js e deduplicação compacta |
| `.agents/bin/harness_snapshot.mjs` | Harness (novo script) | Snapshot dinâmico Git read-only + resumo de `inbox.json` / `handoff.json` |
| `.agents/bin/lib/` *(opcional)* | Harness (auxiliares) | Extração de helpers compartilhados de *workspace jail* e sanitização de saída, se houver reuso entre os 3 scripts |
| `.agents/bin/nexus_cli.mjs` | Harness (CLI unificada) | Registrar `outline`, `search` e `snapshot` em `SUBCOMANDOS_OPERACIONAIS`, `DELEGADOS` e `AJUDA` |
| `.agents/bin/lib/ralph_core.mjs` | Harness (Core / Ralph) | Integração opcional do snapshot dinâmico em `montarPrompt` |
| `.agents/bin/harness_loop.mjs` | Harness (Core / Loop) | Flag `--with-typecheck` em `montarPlanoLoop` e campo `erros` (até `N = 5`) em `resumirErro` |
| `.agents/nexus.config.json` | Configuração do projeto | Chave opcional `typecheck` em `stackAdapters.node-typescript` |
| `package.json` | Scripts npm | Inclusão de `harness:outline`, `harness:search` e `harness:snapshot` |
| `.agents/AGENTS.md` *(se aplicável)* | Instruções de agente | Documentar uso recomendado dos novos comandos (seguido de `npm run sync:harness`) |
| `tests/` | Testes unitários (Vitest) | Cobertura determinística dos novos scripts e das extensões do loop |

> **Observação de governança:** alterações em arquivos pertencentes à camada Core do harness (`nexus_cli.mjs`, `ralph_core.mjs`, `harness_loop.mjs`) devem seguir o fluxo oficial de propagação/sincronização do harness para evitar sobrescrita em futuros upgrades.

---

## 4. Fases de Implementação Sugeridas

1. **Fase 1 — `harness:outline`:** implementar `.agents/bin/harness_outline.mjs`, registrar `outline` em `nexus_cli.mjs` e `harness:outline` em `package.json`, e adicionar testes unitários cobrindo arquivos `.ts`/`.tsx` e bloqueios de segurança.
2. **Fase 2 — `harness:search`:** implementar `.agents/bin/harness_search.mjs` (com caminho `rg` e fallback Node.js), registrar `search` em `nexus_cli.mjs` e `harness:search` em `package.json`, e cobrir ambos os caminhos com testes unitários.
3. **Fase 3 — `harness:snapshot` e integração no Ralph Loop:** implementar `.agents/bin/harness_snapshot.mjs`, registrar `snapshot` em `nexus_cli.mjs` e `harness:snapshot` em `package.json`, e integrar de forma opcional no `montarPrompt` de `.agents/bin/lib/ralph_core.mjs`.
4. **Fase 4 — Evolução do `harness_loop.mjs` e documentação:** adicionar `--with-typecheck` e múltiplos erros resumidos em `resumirErro` (mantendo retrocompatibilidade), atualizar instruções em `.agents/AGENTS.md` se necessário e executar `npm run sync:harness`.

---

## 5. Critérios de Aceitação e Verificação

### 5.1. Testes Unitários (Vitest em `tests/`)

- **Outline AST:** extração correta de `export`s, `interface`s, `type`s, `enum`s, `class`es/métodos e funções/componentes React com números de linha exatos em fixtures `.ts` e `.tsx`; filtro `--exported-only`; rejeição de *path traversal* (`../`, caminho absoluto externo, *symlink* escapando de `RAIZ`) e de arquivos sensíveis.
- **Busca em lote:** agrupamento por query/arquivo, deduplicação, respeito a `--max-per-query` e `--max-total`, exclusão de diretórios ignorados/arquivos sensíveis e paridade de saída entre caminho com `rg` e fallback nativo Node.js.
- **Snapshot dinâmico:** saída compacta contendo branch, status resumido e últimos commits usando apenas subcomandos Git somente-leitura; resiliência quando `.agents/inbox.json` ou `.agents/handoff.json` não existirem; tempo de execução compatível com uso em sessão fria.
- **Loop aprimorado:** retrocompatibilidade de `resumirErro` (campos `erro`, `arquivo`, `linha` preservados + lista `erros` limitada a `N`) e inclusão condicional de `typecheck` em `montarPlanoLoop` apenas quando solicitado via `--with-typecheck`.

### 5.2. Gates Oficiais do Projeto

Ao final de cada fase aplicável e no fechamento da implementação, todos os comandos abaixo devem concluir sem erro:

- `npm run lint`
- `npm test`
- `npm run build`
- `npm run audit:harness`
- `npm run audit:docs`

### 5.3. Medição de Retorno (ROI)

Para validar o ganho efetivo no fluxo de trabalho do South, comparar antes e depois da adoção em tarefas reais equivalentes (ex.: execuções no Bounded Ralph Loop e demandas médias de implementação):

- número médio de turnos de LLM por tarefa;
- consumo estimado da janela de contexto (comparado à meta `ralph.contextoFrescoAlvo: 5-25%`);
- quantidade de ciclos de *retry* necessários até `✅ LOOP_OK`.

---

## 6. Ciclo de Vida deste Documento

Este documento permanece ativo em `project_docs/planos/aceleracao_harness_nivel_zero.md` enquanto a proposta estiver aberta ou em execução. Ao término da implementação e validação de todas as fases, deve ser migrado via:

```bash
git mv project_docs/planos/aceleracao_harness_nivel_zero.md project_docs/historico_harness/YYYY-MM-DD_aceleracao_harness_nivel_zero.md
```

Em seguida, atualizar a tabela correspondente em [INDEX.md](../INDEX.md), preservando a raiz de `project_docs/` restrita aos documentos mestres canônicos.
