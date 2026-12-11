---
name: onboarding-projeto
description: >
  Onboarding unificado do projeto (Brownfield e Greenfield) para perfis lite e
  enterprise. Detecta automaticamente se o repositório possui código-fonte via
  codebase_map.md ou é um projeto novo, conduz validação/entrevista estruturada
  e gera os artefatos iniciais da camada Project preservados em upgrade.
  Acionada via /onboarding-projeto.
---

# Onboarding de Projeto (Brownfield & Greenfield)

Skill unificada para inicializar o contexto arquitetural, funcional e visual do projeto **{{projectName}}** (`{{stack.nome}}`), gravando artefatos exclusivamente na camada `Project` (preservados em atualizações do harness).

---

## Passo 1 — Detecção Automática (Nível 0)

Execute o mapeamento determinístico sem consumir tokens de análise bruta:

```bash
{{cmd:map}}
```

Inspecione `.agents/codebase_map.md` (seções `## Perfil Técnico (Scanner Nível 0)` e `## Estrutura`) e os diretórios configurados em `{{codeDirs}}`:
- **Modo Brownfield:** há código-fonte, manifestos de dependências ou estrutura pré-existente relevante em `{{codeDirs}}` / `{{uiDir}}`. Siga para o **Passo 2A**.
- **Modo Greenfield:** repositório novo ou vazio (sem código-fonte de aplicação em `{{codeDirs}}`). Siga para o **Passo 2B**.

---

## Passo 2A — Fluxo Brownfield (Projeto Existente)

1. **Observabilidade:** acione as personas de análise e especificação:
   ```bash
   {{cmd:status}} -- --id AGT-004 --status arquitetando --local mesa_trabalho_4 --tarefa "Onboarding Brownfield ({{projectName}})"
   ```
2. **Leitura direcionada:** parta exclusivamente do `.agents/codebase_map.md` e leia apenas os arquivos centrais dos módulos (rotas, controladores, modelos, entrada principal, estilos/tokens e configuração de build/testes).
   - **Blindagem de segredos:** nunca leia `.env`, chaves privadas (`*.pem`, `*.key`) ou credenciais reais; utilize apenas `.env.example` (somente nomes de variáveis).
3. **Gerar rascunhos na camada `Project`** (marcando qualquer inferência não comprovada com `[VALIDAR]`):
   - **Visão / Especificação do Sistema:**
<!-- @if profile=enterprise -->
     - Criar ou atualizar `{{docsDir}}/especificacao_geral_sistema.md` com objetivos, módulos identificados, requisitos iniciais, arquitetura e comandos `{{cmd:lint}}`, `{{cmd:test}}`, `{{cmd:build}}`.
<!-- @else -->
     - Criar ou atualizar `.agents/memory/visao_sistema.md` com propósito do sistema, módulos principais, fluxo de dados, infraestrutura e comandos `{{cmd:lint}}`, `{{cmd:test}}`, `{{cmd:build}}`.
<!-- @endif -->
   - **Guia de Design System & UI:** criar `.agents/memory/design_system.md` com tokens visuais, paleta, tipografia, componentes base e padrões de interface encontrados em `{{uiDir}}` (ou registrar explicitamente `N/A — projeto sem camada de interface visual` para APIs/CLIs).
   - **Diretrizes do Projeto:** criar `.agents/AGENTS.project.md` consolidando convenções de código, arquitetura, regras de negócio críticas, ambiente (ex.: container/runner) e restrições do time.
4. **Validação humana enxuta:** apresente ao usuário um resumo dos rascunhos gerados e faça **3 a 5 perguntas curtas e objetivas** focadas nos itens marcados com `[VALIDAR]`.
5. Após as respostas do usuário, consolide os 3 arquivos removendo as marcações `[VALIDAR]` confirmadas.

---

## Passo 2B — Fluxo Greenfield (Projeto Novo)

1. **Observabilidade:** abra a reunião multidisciplinar na sala de reunião:
   ```bash
   {{cmd:status}} -- --reuniao AGT-003,AGT-004,AGT-005 --holograma true --tarefa "Onboarding Greenfield ({{projectName}})"
   ```
2. **Entrevista estruturada em 4 blocos objetivos** (conduza de forma direta, confirmando respostas curtas):
   - **Bloco 1 — Produto & MVP (`AGT-003 Helena Spec`):** objetivo central do sistema, público-alvo, funcionalidades essenciais do MVP e restrições de negócio.
   - **Bloco 2 — Stack, Infraestrutura & Container (`AGT-004 Marcus Arch`):** stack (`{{stack.nome}}`), banco de dados, necessidade de container/Docker (`runner`), e comandos de `lint`, `test` e `build`.
   - **Bloco 3 — Design System & UX (`AGT-005 Maya Design`):** existência de UI (`{{uiDir}}`), tema/identidade visual, acessibilidade, responsividade e biblioteca de estilos/componentes.
   - **Bloco 4 — Governança & Modo Local:** perfil (`lite` vs. `enterprise`), modo de instalação (`local` via `.git/info/exclude` vs. `versioned`), `writeScope`, provedor de agente e porta do escritório virtual (`officePort`).
3. **Gerar artefatos da camada `Project`:**
   - **Visão / Especificação:**
<!-- @if profile=enterprise -->
     - Gerar `{{docsDir}}/especificacao_geral_sistema.md` com o escopo do MVP, requisitos iniciais e arquitetura definida.
<!-- @else -->
     - Gerar `.agents/memory/visao_sistema.md` com o escopo do MVP, módulos planejados e arquitetura definida.
<!-- @endif -->
   - **Guia de Design System & UI:** gerar `.agents/memory/design_system.md` com as diretrizes visuais acordadas (ou `N/A` se sem UI).
   - **Diretrizes do Projeto:** gerar `.agents/AGENTS.project.md` com padrões arquiteturais, convenções e regras específicas.
   - **Configuração:** ajustar `.agents/nexus.config.json` caso algum parâmetro de stack, `runner`, `codeDirs`, `uiSourceDir`, `blastRadius.writeScope` ou `installMode` tenha sido refinado na entrevista.

---

## Passo 3 — Sincronização, Auditoria e Encerramento

1. Recompile o harness e atualize o mapa do projeto:
   ```bash
   {{cmd:sync}}
   {{cmd:map}}
   {{cmd:check}}
   ```
2. Confirme que os novos artefatos estão na camada `Project` (preservada por `upgrade`).
3. Libere a equipe no escritório virtual:
   ```bash
   {{cmd:status}} -- --liberar
   ```
