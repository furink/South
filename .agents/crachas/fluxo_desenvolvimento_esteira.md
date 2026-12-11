# Esteira de Produção Multi-Agente — GruppeNexus

> **Documento Oficial de Engenharia e Governança — Ecossistema GruppeNexus (`{{projectName}}`)**  
> **Versão:** 2.0.0  
> **Status:** 🟢 Ativo  
> **Escopo:** Agnóstico de stack e compatível com perfis `lite` e `enterprise`

---

## 1. Visão Geral e Propósito

Este documento estabelece o processo operacional unificado de desenvolvimento, especificação, arquitetura, design, pesquisa e governança no ecossistema **GruppeNexus**. Ele detalha o ciclo de vida completo de uma funcionalidade — desde a concepção até a entrega homologada — articulando os papéis das 7 personas corporativas em sincronia com o **Usuário** (Product Owner / Homologador Final), adaptando os artefatos documentais ao perfil ativo (`lite` ou `enterprise`) e os comandos ao adaptador da stack configurada (`{{stack.nome}}`).

### 1.1. Os Atores do Ecossistema GruppeNexus

| Identificador | Nome do Agente | Função Corporativa | Missão Principal na Esteira |
|---|---|---|---|
| **USUÁRIO** | **Usuário (PO / Diretor)** | Product Owner & Homologador Final | Conduz a sessão, prioriza o backlog e valida exclusivamente em ambiente real de testes. |
| [AGT-001](AGT-001-alex-builder.md) | **Alex Builder** | Engenheiro Construtor Full-Stack | Implementação técnica de interface, serviços e camada de dados na stack ativa (`{{stack.nome}}`). |
| [AGT-002](AGT-002-sofia-auditore.md) | **Sofia Auditore** | Analista de Qualidade e Governança | Guardiã de testes, verificação do loop (`{{cmd:loop}}`), harness (`{{cmd:check}}`, `{{cmd:evals}}`) e auditorias do perfil ativo. |
| [AGT-003](AGT-003-helena-spec.md) | **Helena Spec** | Engenheira de Requisitos & PO | Levantamento e refinamento funcional, critérios de aceite, CTs e organização de lotes/pacotes. |
| [AGT-004](AGT-004-marcus-arch.md) | **Marcus Arch** | Arquiteto de Software & Dados | Modelagem de dados, migrações, performance, segurança (SAST) e isolamento de contratos entre camadas. |
| [AGT-005](AGT-005-maya-design.md) | **Maya Design** | Especialista em UX/UI & Acessibilidade | Design System oficial do projeto, acessibilidade WCAG AA, usabilidade e blindagem contra vazamento técnico. |
| [AGT-006](AGT-006-nora-nexus.md) | **Nora Nexus** | Consultora Executiva & Liaison | Atendimento consultivo ao usuário (dúvidas, status, pacotes e viabilidade) com celular, tablet e holograma na Sala de Reunião. |
| [AGT-007](AGT-007-dante-scout.md) | **Dante Scout** | Explorador de Fontes & Release/Git Ops | Investigação técnica de código-fonte (`research`), commits executivos, changelogs, versionamento e sincronização Git. |

---

## 2. Diagrama do Fluxo de Vida em Esteira Multi-Agente

```mermaid
flowchart TD
    classDef user fill:#e0f2fe,stroke:#0284c7,stroke-width:2px,color:#0369a1;
    classDef helena fill:#fce7f3,stroke:#db2777,stroke-width:2px,color:#9d174d;
    classDef marcus fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#5b21b6;
    classDef alex fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#15803d;
    classDef maya fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#b45309;
    classDef sofia fill:#fee2e2,stroke:#dc2626,stroke-width:2px,color:#b91c1c;

    U1["Usuário: Necessidade / Demanda"]:::user --> F1["Fase 1: Levantamento & Backlog"]
    F1 --> H1["Helena: Triagem, Escopo e Registro"]:::helena

    H1 --> F2["Fase 2: Concepção Técnica & Especificação"]
    F2 --> H2["Helena: Especificação Funcional e CTs"]:::helena
    H2 --> M2["Marcus: Plano Técnico, Dados e Contratos"]:::marcus
    M2 --> MY2["Maya: Diretrizes de UI e Blindagem"]:::maya

    MY2 --> F2_COD["Fase 2: Construção na Stack Ativa"]
    F2_COD --> A2["Alex: Codificação, Lint, Testes e Build"]:::alex

    A2 --> F25["Fase 2.5: Pré-Homologação e Testes"]
    F25 --> S25["Sofia: Verificações do Perfil e Roteiro de Testes"]:::sofia
    S25 --> U25["Usuário: Homologação e Testes em Ambiente Real"]:::user

    U25 -- "Ajustes Solicitados" --> A2
    U25 -- "Aprovação Explícita" --> F3["Fase 3: Conclusão & Documentação Final"]

    F3 --> S3["Sofia: Registro Final e Integrações Ativas"]:::sofia
    S3 --> END["Entrega Concluída com Sucesso"]:::user
```

---

## 3. Matriz de Responsabilidades da Esteira (RACI)

Na matriz abaixo, os papéis são divididos em:
- **R (Responsável / Responsible):** Quem executa a tarefa diretamente.
- **A (Aprovador / Accountable):** Quem valida e possui autoridade final sobre o resultado.
- **C (Consultado / Consulted):** Quem fornece insumos técnicos ou funcionais indispensáveis.
- **I (Informado / Informed):** Quem deve ser notificado do progresso e do estado final.

| Etapa da Esteira | Usuário | Helena (Requisitos) | Marcus (Arquitetura) | Alex (Builder) | Maya (Design/UX) | Sofia (Governança) |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| **1. Concepção e Registro de Demanda/Ideia** | **A** | **R** | I | I | C | I |
| **2. Planejamento de Pacotes / Lotes e Branches** | **A** | **R** | **C** | I | I | C |
| **3. Especificação Funcional e Critérios de Aceite** | I | **R** | C | I | C | C |
| **4. Arquitetura de Dados, Migrações e Contratos** | I | C | **R** | C | I | I |
| **5. Design System, Usabilidade e Blindagem de UI** | C | C | I | C | **R** | I |
| **6. Implementação de Código e Compilação** | I | I | C | **R** | C | I |
| **7. Auditoria de Guardrails** (`{{cmd:loop}}`, `{{cmd:check}}`, `{{cmd:evals}}`) | I | I | I | I | I | **R** |
| **8. Execução do Roteiro de Testes e Homologação** | **A** | C | I | C | C | **R** |
| **9. Conclusão Formal da Entrega** | **A** | I | I | I | I | **R** |
| **10. Registro e Resolução de Defeitos** | **A** | C | C | **R** | C | **R** |

---

## 4. Detalhamento Operacional Passo a Passo

> Os diretórios e ritos de documentação variam conforme o perfil ativo em `.agents/nexus.config.json`: no perfil `enterprise`, a governança completa utiliza `{{docsDir}}/` e integrações habilitadas; no perfil `lite`, utiliza o diretório enxuto de funcionalidades (`{{lifecycle.docsDir}}/`). Diretrizes específicas da stack e do domínio ficam em `.agents/AGENTS.project.md`.

### 4.1. Fase 1: Ideação e Registro no Backlog
- **Responsável Principal:** Helena Spec (`AGT-003`)
- **Aprovador:** Usuário
- **Artefatos Gerados/Alterados:**
  - Registro de ideias ou backlog documentado do perfil ativo (`{{docsDir}}/` no `enterprise` ou `{{lifecycle.docsDir}}/` no `lite`).
  - Integrações externas configuradas (quando habilitadas em `.agents/nexus.config.json`).
- **Procedimento Operacional:**
  1. O usuário propõe uma funcionalidade ou melhoria de produto.
  2. Helena aciona a persona `[AGT-003 Helena Spec]` e atualiza seu status no GruppeNexus (`especificando` na `mesa_trabalho_3`).
  3. Estrutura a demanda com Descrição, Motivação, Impacto Esperado e Casos de Uso funcionais.
  4. Registra a entrada nos documentos do perfil ativo e sincroniza integrações habilitadas.

### 4.2. Fase 2: Concepção Técnica, Arquitetura e Especificação
- **Responsáveis:** Helena Spec (`AGT-003`), Marcus Arch (`AGT-004`) e Maya Design (`AGT-005`)
- **Artefatos Gerados/Alterados:**
  - Especificação funcional, plano técnico e roteiro da entrega conforme o layout do perfil ativo.
- **Procedimento Operacional:**
  1. Quando houver trava de branch configurada no projeto (ex.: pacote planejado no perfil `enterprise`), validar a branch Git antes de promover.
  2. **Helena Spec** detalha a especificação funcional, definindo escopo, Requisitos Funcionais (`RF-XXX`), Critérios de Aceite e Casos de Teste (`CT-01`, `CT-02`).
  3. **Marcus Arch** assume (`arquitetando` na `mesa_trabalho_4`) e elabora o plano técnico, mapeando modelos de banco de dados, migrações, contratos entre camadas/APIs, segurança e impactos de desempenho conforme `.agents/AGENTS.project.md`.
  4. **Maya Design** assume (`desenhando` na `mesa_trabalho_5`) e valida a proposta de interface em `{{uiDir}}`: tokens do Design System, contrastes acessíveis (WCAG AA), posicionamento de componentes e blindagem terminológica na tela.

### 4.3. Fase 2 (Execução Técnica): Construção na Stack Ativa
- **Responsável Principal:** Alex Builder (`AGT-001`)
- **Apoiadores:** Marcus Arch (`AGT-004`) e Maya Design (`AGT-005`)
- **Artefatos Alterados:**
  - Código-fonte da aplicação nos diretórios configurados (`{{codeDirs}}` e `{{uiDir}}`).
- **Procedimento Operacional:**
  1. Alex ativa a persona `[AGT-001 Alex Builder]` e atualiza o GruppeNexus (`codificando` na `mesa_trabalho_1`).
  2. Implementa modelos de dados, migrações, regras de negócio, APIs/serviços e componentes de interface alinhados às decisões de Marcus e Maya e às regras de `.agents/AGENTS.project.md`.
  3. Valida rigorosamente a qualidade e compilação usando os comandos do adaptador da stack ativa:
     - `{{cmd:lint}}`
     - `{{cmd:test}}`
     - `{{cmd:build}}`
  4. Assegura que nenhum erro ou aviso bloqueante permaneça na saída das ferramentas.

### 4.4. Fase 2.5: Homologação, Roteiro de Testes e Auditoria
- **Responsáveis:** Sofia Auditore (`AGT-002`) e Usuário (Homologador)
- **Procedimento Operacional:**
  1. Ao término da codificação, a entrega transita para o status de testes (`🧪 Em Testes` no `enterprise` ou `testes` no `lite`).
  2. Sofia assume a persona `[AGT-002 Sofia Auditore]` (`auditando` na `mesa_trabalho_2`).
  3. Sofia estrutura o roteiro de testes com validações técnicas automatizadas e cenários funcionais numerados para o usuário (`CT-01`, `CT-02`...).
  4. Sofia executa as checagens de governança e qualidade do perfil ativo (`{{cmd:loop}}`, `{{cmd:check}}`, `{{cmd:evals}}` e auditorias configuradas no `nexus.config.json`).
  5. **Maya Design** realiza a checagem final de blindagem da interface: certifica-se de que nenhum nome de campo do banco, identificador interno ou jargão técnico vaze para telas, modais ou toasts.
  6. **O Usuário executa os testes na aplicação:**
     - Caso reporte inconformidades ou ajustes: Alex e Maya corrigem o código, registram o ajuste e o usuário retesta.
     - Quando o usuário homologar integralmente, fornece sua aprovação explícita.

### 4.5. Fase 3: Conclusão Formal e Arquivamento
- **Responsável Principal:** Sofia Auditore (`AGT-002`)
- **Aprovador Final:** Usuário
- **Procedimento Operacional:**
  1. *(Invariante 2: Executado exclusivamente após a declaração explícita de aprovação pelo usuário).*
  2. Sofia conclui a entrega seguindo o rito do perfil ativo (`enterprise` ou `lite`), sintetizando decisões técnicas tomadas, arquivos alterados e resumo da homologação.
  3. Atualiza índices/checklists e integrações habilitadas do projeto.
  4. Executa a verificação final (`{{cmd:loop}}`).

---

## 5. Fluxo Paralelo: Gestão de Defeitos (Ciclo de Correções / Bugs)

> **Invariante 3:** Defeitos, regressões ou falhas em recursos existentes **nunca** são registrados como novas ideias de produto. O ciclo de bugs possui rastreamento independente e prioritário conforme o perfil ativo.

```mermaid
flowchart LR
    classDef user fill:#e0f2fe,stroke:#0284c7,stroke-width:2px,color:#0369a1;
    classDef helena fill:#fce7f3,stroke:#db2777,stroke-width:2px,color:#9d174d;
    classDef marcus fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#5b21b6;
    classDef alex fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#15803d;
    classDef sofia fill:#fee2e2,stroke:#dc2626,stroke-width:2px,color:#b91c1c;

    B_IN["Defeito Identificado"]:::user --> B_REG["Registro da Correção no Perfil Ativo"]
    B_REG --> B_HELENA["Helena / Sofia: Triagem e Severidade"]:::helena

    B_HELENA --> B_MARCUS["Marcus: Causa Raiz e Diagnóstico"]:::marcus
    B_MARCUS --> B_ALEX["Alex: Implementação da Correção"]:::alex

    B_ALEX --> B_SOFIA["Sofia: Validação e Teste de Regressão"]:::sofia
    B_SOFIA --> B_USER["Usuário: Homologação da Correção"]:::user
    B_USER --> B_CONCL["Status: Corrigido"]:::sofia
```

- **Severidades Homologadas:** Crítica, Alta, Média ou Baixa.

---

## 6. Observabilidade Visual no GruppeNexus

A esteira de agentes reflete visualmente a movimentação e atividade das personas no painel do **GruppeNexus** (iniciado via `{{cmd:escritorio}}` na porta configurada em `officePort`).

### 6.1. Zonas de Atuação por Persona

| Agente | Posto de Trabalho Primário | Posto Secundário / Alinhamento | Área de Descanso |
|---|---|---|---|
| **Alex Builder (`AGT-001`)** | `mesa_trabalho_1` | `laboratorio` | `area_lazer` |
| **Sofia Auditore (`AGT-002`)** | `mesa_trabalho_2` | `mesa_reuniao` | `area_lazer` |
| **Helena Spec (`AGT-003`)** | `mesa_trabalho_3` | `mesa_reuniao` | `area_lazer` |
| **Marcus Arch (`AGT-004`)** | `mesa_trabalho_4` | `mesa_reuniao` | `area_lazer` |
| **Maya Design (`AGT-005`)** | `mesa_trabalho_5` | `mesa_reuniao` | `area_lazer` |
| **Nora Nexus (`AGT-006`)** | `atendimento_movel` (sem mesa fixa) | `mesa_reuniao` (holograma) | `area_lazer` |
| **Dante Scout (`AGT-007`)** | `mesa_trabalho_6` | `mesa_reuniao` | `area_lazer` |

### 6.1.1. Regra de Liberação Automática para `ocioso`

Ao término de todas as tarefas e quando nenhum agente real do LLM (coordenador, subagente ou worker de swarm) estiver atuando, todos os colaboradores devem ser liberados para `status: "ocioso"` em `area_lazer` (ver `.agents/rules/comportamento_escritorio_virtual.md`):

```bash
{{cmd:status}} -- --liberar
```

### 6.2. Sincronização de Estado via CLI

Sempre que um agente entra em uma nova fase, deve sinalizar ao ecossistema executando:
```bash
{{cmd:status}} -- --id <AGT-XXX> --status <status> --local <zona> --tarefa "<descricao_curta>"
```

**Atalhos Atômicos Multi-Agente:**
```bash
# Convocar Sala de Reunião (planejamentos ou abertura de swarm):
{{cmd:status}} -- --reuniao AGT-003,AGT-004,AGT-006 --holograma true --tarefa "Planejamento Técnico"

# Convocar PR Clash Arena (ciclo de revisão cruzada Autor ≠ Revisor / contestação técnica):
{{cmd:status}} -- --duelo AGT-001,AGT-002 --tarefa "Revisão Cruzada" --progresso-autor "Defendendo implementação" --progresso-revisor "Contestando critérios"
```

**Exemplo de Transição da Esteira:**
```bash
# Helena iniciando especificação:
{{cmd:status}} -- --id AGT-003 --status especificando --local mesa_trabalho_3 --tarefa "Elaborando especificacao e RFs"

# Alex assumindo a codificação:
{{cmd:status}} -- --id AGT-001 --status codificando --local mesa_trabalho_1 --tarefa "Implementando camada de dados e UI"

# Sofia realizando auditoria de governança:
{{cmd:status}} -- --id AGT-002 --status auditando --local mesa_trabalho_2 --tarefa "Executando verificacoes e roteiro de testes"
```

---

## 7. Guardrails e Invariantes Inegociáveis

1. **Invariante 1 — Travamento de Branch Planejada:** Quando o projeto utilizar planejamento de branches por pacote (perfil `enterprise` com mapa ativo), nenhuma ideia pode ser promovida fora da sua branch de destino.
2. **Invariante 2 — Homologação Explícita:** Nenhuma entrega pode ser marcada como concluída sem que o usuário tenha executado o roteiro de testes e declarado sua aprovação explícita na sessão.
3. **Invariante 3 — Segregação de Defeitos:** Defeitos e regressões nunca são convertidos em novas ideias de produto; devem tramitar pelo fluxo de correções do perfil ativo.
4. **Invariante 4 — Blindagem Terminológica:** Termos de código, schemas, rotas HTTP, `camelCase`/`snake_case` e jargões internos são proibidos na camada de apresentação (UI). Todas as telas devem usar linguagem corporativa amigável.
5. **Invariante 5 — Integridade Contínua:** Nenhuma entrega é finalizada sem que `{{cmd:loop}}` e as verificações do perfil ativo (`{{cmd:check}}`, `{{cmd:evals}}`) retornem aprovação sem inconsistências.

---

## 8. Orquestração Híbrida em Três Níveis e Guardrails de Subagentes

As personas definidas em `.agents/crachas/` operam sob um modelo híbrido em três níveis, garantindo equilíbrio entre qualidade independente e consumo de cota LLM:

### 8.1. Matriz de Decisão (Nível 0 / Nível 1 / Nível 2)

| Nível | Modo de Execução | Quando Utilizar | Custo de Cota |
|---|---|---|---|
| **Nível 0 — Determinístico Local** | Scripts/CLI do harness e comandos da stack | `{{cmd:loop}}`, `{{cmd:check}}`, `{{cmd:evals}}`, `{{cmd:lint}}`, `{{cmd:test}}`, `{{cmd:build}}`, `{{cmd:map}}`, `{{cmd:guard}}` | Zero LLM |
| **Nível 1 — Coordenador Único** | Sessão única alternando personas via `{{cmd:status}}` | Demandas `⚡ Low`, dúvidas consultivas (`AGT-006`), ajustes pontuais e edições acopladas de até 3 arquivos sem risco crítico | Mínimo (1 contexto) |
| **Nível 2 — Subagentes Reais / `swarm`** | Subagentes reais isolados (`.agents/subagentes/*.md`) | Demandas `🧠 High`: revisão independente (`Autor ≠ Revisor`), ≥ 2 frentes paralelas com arquivos disjuntos ou pesquisa ampla | Controlado por guardrails |

### 8.2. Guardrails Anti-Explosão e Orçamento de Tokens

1. **Gate de Entrada:** proibido instanciar subagentes ou `swarm` para rotinas de Nível 0 ou demandas `⚡ Low`. Para mudanças concentradas em até 3 arquivos, o paralelismo de escrita (`swarm`) é proibido, mantendo-se liberada apenas a revisão independente pontual (`Autor ≠ Revisor`) em alterações críticas (fronteiras de API, banco de dados, segurança ou regras centrais de negócio).
2. **Profundidade Máxima (`max_depth: 1`):** somente o coordenador principal pode delegar; subagentes nunca invocam outros subagentes.
3. **Teto de Paralelismo e Confirmação:** padrão de no máximo **2** instâncias paralelas ativas (limite absoluto de **3**), exigindo confirmação prévia do usuário para disparar `swarm` ou múltiplos autores simultâneos (≥ 2 instâncias).
4. **Ciclo `Autor ≠ Revisor` Limitado:** máximo de **1 revisão independente + 1 ajuste pontual + 1 re-checagem curta restrita ao diff alterado**; persistindo divergência, interromper novas delegações e escalar ao usuário.
5. **Roteamento Econômico de Modelo:** perfis leves (`fast` / `flash`) ficam restritos exclusivamente à **localização e coleta objetiva de fatos**; qualquer julgamento técnico, análise arquitetural, revisão de segurança ou implementação complexa exige modelo principal (`high` / `inherit`).
6. **Briefing Enxuto e Trava de Contexto:** passar apenas objetivo, caminhos exatos, intervalos de linha e formato esperado (nunca repassar histórico completo). Se a janela do coordenador já cruzou **70%**, é proibido iniciar `swarm` pesado na mesma sessão.
7. **Zero Polling e Kill Switch:** aguardar notificação reativa de término; encerrar workers logo após consolidação; após 2 falhas sem avanço útil ou pedido de parada, abortar delegações e retomar em sessão única.

### 8.3. Isolamento de Escrita e Rastreabilidade no GruppeNexus

- **Cardinalidade 1:1 por Persona:** cada `AGT-XXX` comporta no máximo 1 instância ativa simultânea em `.agents/estado.json`; frentes paralelas usam personas distintas.
- **Leitores vs. Autores:** revisores (`AGT-002`, `AGT-004`, `AGT-005`) operam em modo somente leitura (`workspace: inherit`); autores paralelos (`AGT-001`) operam em escopo disjunto de arquivos ou workspace isolado (`share` / `branch` / worktree).
- **Registro e Liberação Seletiva:**
  - Para atividades de bancada, omitir `--local` (deixando `inferirLocalPorStatus` resolver `mesa_trabalho_1..6`) ou informar apenas zonas homologadas em `ZONAS_VALIDAS`.
  - Perfis somente leitura sem acesso a terminal (`AGT-003`, `AGT-004`, `AGT-005`) têm seu crachá acionado (`--modo subagente`) e liberado seletivamente (`--liberar-id`) pelo **coordenador principal** no início e no recebimento do retorno.
  ```bash
  # Iniciar subagente ou worker paralelo (local inferido automaticamente pela persona/status)
  {{cmd:status}} -- --id AGT-002 --status auditando --modo subagente --instancia rev-01 --tarefa "Revisao independente"

  # Liberar apenas o subagente concluído (preservando demais colegas ativos)
  {{cmd:status}} -- --liberar-id AGT-002
  ```
