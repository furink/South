---
name: ciclo-vida-recursos
description: >
  Gerencia o ciclo de vida completo de entregas, recursos e correções do projeto:
  da concepção/especificação à validação em testes, conclusão após homologação e
  registro de defeitos. Acionada ao registrar ou discutir ideias/entregas,
  iniciar desenvolvimento, mover itens para testes, concluir após aprovação
  explícita do usuário ou registrar correções.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/ciclo-vida-recursos/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Skill: Ciclo de Vida de Recursos e Entregas

Esta skill é a **fonte única** dos passos de registro de ideias, promoção, testes, conclusão e correções de defeito. Os demais documentos (`.agents/AGENTS.md`, `project_docs/convencoes.md` e demais skills) apenas apontam para cá.

- **Legenda de status:** `project_docs/convencoes.md`, seção 3.1.
- **Esteira multi-agente:** `.agents/crachas/fluxo_desenvolvimento_esteira.md` e `project_docs/convencoes.md`, seção 3.5.
- **Planejamento em pacotes** (`.alerta.yaml`, `📋 Planejada`, §8.3): skill `sincronizar-alerta-ideias`.
- **Refinamento e elevação de ROI de ideias (sob demanda):** skill `elevar-roi` (`/elevar-roi`).
- **Congelar, despromover ou abandonar:** skill `reverter-recurso` (Fase 5).

## Fluxo de Transição

```
Ideia:   💡 Nova ──▶ 📋 Planejada ──▶ 🚀 Promovida          (🔍 Em Análise é estado opcional)
Recurso: 🔄 Em Andamento ──▶ 🧪 Em Testes ──▶ ✅ Concluído   (⏸️ Pausado / ❌ Cancelado via reverter-recurso)
```

A ideia permanece `🚀 Promovida` depois que o recurso é concluído (`convencoes.md` §3.1).

## Fase 1: Ideia (novas_ideias/)

> **Persona Líder:** Helena Spec (`AGT-003`) — Levantamento de requisitos, triagem e cadastro funcional.

### Ao registrar
1. Ler apenas a tabela do roadmap em `project_docs/novas_ideias/registro_ideias.md`. Para detalhes pontuais, usar `grep -rn "^### IDEIA-nnn" project_docs/novas_ideias` — nunca ler `registro_ideias.md` inteiro nem abrir `arquivo/` integralmente.
2. Obter o próximo ID via `npm run proximo-id -- --tipo ideia` (garante unicidade com arquivo histórico).
3. Adicionar na tabela do roadmap (prioridade Alta, Média ou Baixa) e criar a entrada detalhada ao final de `registro_ideias.md` (Descrição, Motivação, Impacto Esperado, Notas da Discussão, Próximos Passos). Datas no formato `DD-MM-YYYY`.
4. Verificar `.alerta.yaml`: se constar, registrar como `📋 Planejada` (em vez de `💡 Nova`) preenchendo **Branch Planejada**.
5. Atualizar `checklist_master.md` (`Recursos — Ideias`) e `glossario.md` (novas siglas em ordem alfabética).

### Campos obrigatórios
| Campo | Descrição |
|---|---|
| ID / Nome | `IDEIA-XXX` e nome descritivo |
| Status / Prioridade / Data | Conforme `convencoes.md` §3.1.1 / Alta, Média, Baixa / `DD-MM-YYYY` |
| Descrição / Motivação / Impacto | Escopo, justificativa e benefício esperado |

## Fase 1.5: Planejamento em Pacote

> **Personas Líderes:** Helena Spec (`AGT-003`) & Marcus Arch (`AGT-004`).

Alocação de ideias em branch no `.alerta.yaml`, transição `💡 Nova ↔ 📋 Planejada` e seção 8.3 da especificação geral seguem exclusivamente a skill `sincronizar-alerta-ideias`.

## Fase 2: Recurso em Desenvolvimento (novos_recursos/)

> **Personas da Esteira:** Helena Spec (`AGT-003`) para requisitos (`especificacao.md`) e RFs; Marcus Arch (`AGT-004`) para arquitetura, dados/contratos e `plano_desenvolvimento.md`; Maya Design (`AGT-005`) para UX/UI, acessibilidade e blindagem de termos; Alex Builder (`AGT-001`) para implementação na stack ativa (`node-typescript`), testes, build e lint.

### Validação Prévia (Restrição de Branch / `.alerta.yaml`)
Antes de promover qualquer ideia:
1. Ler `.alerta.yaml` na raiz e verificar se o ID da ideia consta em alguma chave de `branches`.
2. Comparar com `git branch --show-current`: se a branch atual diferir da branch mapeada no `.alerta.yaml`, **NÃO promova** — interrompa o fluxo e alerte o usuário para trocar para a branch correta.
3. Ideias `📋 Planejada` passam diretamente a `🚀 Promovida` ao concluir a promoção.

### Ao promover ideia

**Automação CLI (recomendada):**
```bash
npm run rec:promover -- --ideia IDEIA-XXX [--slug <slug>] [--titulo "<titulo>"] [--esforco ⚡|🧠] [--com-arq] [--com-design]
```
Executa atomicamente: valida branch vs `.alerta.yaml`, obtém REC/RF via `proximo_id.mjs`, cria `project_docs/novos_recursos/rec_<xxx>_<slug>/` (`especificacao.md` e `plano_desenvolvimento.md`), atualiza `registro_ideias.md` (`🚀 Promovida`), `checklist_master.md`, `especificacao_geral_sistema.md` (§6 e §8.2) e remove a ideia do `.alerta.yaml`. As flags `--com-arq` e `--com-design` (ou heurística automática sobre escopo/`src/renderer`) ativam `AGT-004` (`arquitetando`) e `AGT-005` (`desenhando`), com liberação automática em `rec:testar` e `rec:concluir`.

### Ativação de Personas (Arquitetura e UX/UI)
Quando houver atuação manual direta fora do CLI (ou refinamento de plano/interface após a promoção), acione e libere explicitamente:
- **Arquitetura, contratos IPC/dados e `plano_desenvolvimento.md` (`AGT-004` — Marcus Arch):**
  ```bash
  npm run agt:status -- --id AGT-004 --status arquitetando --local mesa_trabalho_4 --tarefa "REC-XXX: arquitetura e plano"
  ```
- **Interface em `src/renderer`, Design System, tokens e acessibilidade (`AGT-005` — Maya Design):**
  ```bash
  npm run agt:status -- --id AGT-005 --status desenhando --local mesa_trabalho_5 --tarefa "REC-XXX: UX/UI e Design System"
  ```
- **Liberação ao concluir a etapa (ou automática via `rec:testar` / `rec:concluir`):** `npm run agt:status -- --liberar-id AGT-004` / `npm run agt:status -- --liberar-id AGT-005`.

Passos manuais equivalentes:
1. Obter IDs via `npm run proximo-id -- --tipo rec` e `npm run proximo-id -- --tipo rf`.
2. Criar `project_docs/novos_recursos/rec_<xxx>_<nome_recurso>/` com `especificacao.md` (`ideia` preenchido, `status: em_andamento`, `criado`/`atualizado` em ISO) e `plano_desenvolvimento.md`.
3. Só após criar os arquivos: atualizar `registro_ideias.md` (roadmap + seção via `grep -rn "^### IDEIA-XXX" project_docs/novas_ideias`) para `🚀 Promovida` com `REC-XXX` nas Observações.
4. Atualizar `checklist_master.md` (`🔄` em `Recursos — Em Desenvolvimento` e linha da ideia) e rodar `npm run sync:status` (nunca editar `status` da especificação à mão).
5. Atualizar `especificacao_geral_sistema.md` (§6 e §8.2), remover a ideia do `.alerta.yaml` (removendo a branch se vazia), atualizar §8.3 se pertencia a pacote (`sincronizar-alerta-ideias` Ação 4) e conferir `glossario.md`.

### Template: especificacao.md
Frontmatter segue `project_docs/convencoes.md` §2.1: datas ISO (`YYYY-MM-DD`) no frontmatter e `DD-MM-YYYY` no corpo; `ideia` e `rf` são listas (`[]` se vazio); `tags` opcional; `status` derivado por `npm run sync:status`; campos extras ficam em bloco de citação após o título (§2.1.4).

```markdown
---
tipo: especificacao
rec: REC-XXX
titulo: [Nome do Recurso]
ideia:
  - IDEIA-XXX
rf:
  - RF-XXX
status: em_andamento
criado: YYYY-MM-DD
atualizado: YYYY-MM-DD
---
# Especificação: [Nome do Recurso]

## Visão Geral
[Descrição do recurso]

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-001 | ... | ... |

## Requisitos Técnicos
[Detalhes técnicos de implementação]

## Interface / UX
[Descrição da interface, se aplicável]

## Critérios de Aceite
- [ ] Critério 1
- [ ] Critério 2

## Dependências
[Outros recursos ou componentes necessários]
```

### Template: plano_desenvolvimento.md
```markdown
---
tipo: plano
rec: REC-XXX
titulo: [Nome do Recurso]
criado: YYYY-MM-DD
atualizado: YYYY-MM-DD
---
# Plano de Desenvolvimento: [Nome do Recurso]

## Etapas
| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | ... | ... | ⬜ | ... |

## Dependências Técnicas
[Libs, APIs, ferramentas necessárias]

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| ... | ... | ... |

## Notas de Implementação
[Anotações relevantes durante o desenvolvimento]
```

## Fase 2.5: Recurso em Testes e Homologação (`novos_recursos/` — `🧪 Em Testes`)

> **Personas da Esteira:** Sofia Auditore (`AGT-002`) para `testes.md`, `audit:docs` e governança; Usuário (PO) para homologação; Alex Builder (`AGT-001`) e Maya Design (`AGT-005`) para ajustes.

> **Regra de Ouro:** Ao terminar código e validação técnica (`npm run lint`, `npm test`, `npm run build`), o recurso **NUNCA** vai direto para `recursos_implementados/` nem é marcado como `✅ Concluído`. Ele entra obrigatoriamente em `🧪 Em Testes`.

### Ao concluir a codificação e liberar para testes

**Automação CLI (recomendada):**
```bash
npm run rec:testar -- --rec REC-XXX
```
Cria `project_docs/novos_recursos/rec_<xxx>_<nome_recurso>/testes.md` (`status_homologacao: em_testes`), altera checklist para `🧪`, atualiza `status: em_testes` em `especificacao.md` e `Em Testes` na `especificacao_geral_sistema.md` (§6 e §8.2).

Passos manuais equivalentes:
1. Criar `project_docs/novos_recursos/rec_<xxx>_<nome_recurso>/testes.md` com o template abaixo.
2. Atualizar `checklist_master.md` (`🔄` → `🧪`), rodar `npm run sync:status` e atualizar `atualizado` na `especificacao.md`.
3. Atualizar `especificacao_geral_sistema.md` (§6 e §8.2 para `Em Testes`).

### Durante os testes pelo usuário
1. Registrar apontamentos e cenários na tabela de `testes.md`.
2. Aplicar ajustes no código, validar `npm run lint`/`npm test`/`npm run build` e registrar causa e solução em `testes.md`.

### Template: `testes.md`
```markdown
---
tipo: testes
rec: REC-XXX
titulo: [Nome do Recurso]
ideia:
  - IDEIA-XXX
rf:
  - RF-XXX
status_homologacao: em_testes
inicio_testes: YYYY-MM-DD
atualizado: YYYY-MM-DD
---
# Plano e Registro de Testes: [Nome do Recurso]

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática / Lint (`npm run lint`)
- [x] Suíte de Testes (`npm test`)
- [x] Build / Compilação (`npm run build`)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|:---:|
| CT-01 | ... | ... | ⬜ Pendente |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|---|
| — | *Aguardando execução da bateria de testes pelo usuário* | — | — |
```

## Fase 3: Recurso Implementado (`recursos_implementados/` — `✅ Concluído`)

> **Personas da Esteira:** Sofia Auditore (`AGT-002`) para fechamento (`rec:concluir`) e governança; Usuário (PO) para aprovação explícita mandatória.

### Ao finalizar (SOMENTE após validação e aprovação explícita dos testes pelo usuário)

**Automação CLI (recomendada):**
```bash
npm run rec:concluir -- --rec REC-XXX [--data YYYY-MM-DD] [--versao vX.Y.Z]
```
Executa atomicamente: marca `testes.md` como `homologado` (`conclusao_testes`), cria `project_docs/recursos_implementados/rec_<xxx>_<nome_recurso>.md` (`tipo: implementado`), move o recurso no checklist para `Implementados` (`✅`), atualiza `especificacao.md` (`concluido`), `especificacao_geral_sistema.md` (§6, §8.2 → §8.1), `registro_ideias.md` e a linha de ideias do checklist.

Passos manuais equivalentes:
1. Em `testes.md`: marcar cenários como `✅`, preencher `status_homologacao: homologado`, `conclusao_testes` e `atualizado`.
2. Criar `project_docs/recursos_implementados/rec_<xxx>_<nome_recurso>.md` (template abaixo).
3. Atualizar `checklist_master.md` (`✅` em `Recursos — Implementados`, **Concluído em**) e rodar `npm run sync:status` + atualizar `atualizado` na `especificacao.md`.
4. Atualizar `especificacao_geral_sistema.md` (§6 `Concluído` e mover de §8.2 para §8.1).
5. Em `registro_ideias.md` e checklist de ideias: manter `🚀 Promovida`, referenciar o arquivo implementado e rodar `npm run sync:ideias -- --write`.
6. Atualizar pacote na §8.3 se aplicável (`sincronizar-alerta-ideias` Ação 4) e conferir `glossario.md`.

> **Nota:** `project_docs/novos_recursos/rec_<xxx>_<nome_recurso>/` **não** é movido nem removido na conclusão (`convencoes.md` §2).

### Template: registro de implementação
```markdown
---
tipo: implementado
rec: REC-XXX
titulo: [Nome do Recurso]
ideia:
  - IDEIA-XXX
rf:
  - RF-XXX
inicio: YYYY-MM-DD
conclusao: YYYY-MM-DD
---
# Recurso Implementado: [Nome do Recurso]

## O que foi desenvolvido
[Descrição do que foi implementado]

## Decisões Técnicas
[Escolhas feitas e justificativas]

## Resultado Final
[Estado final e funcionamento]

## Arquivos Principais
[Arquivos de código relevantes]

## Testes
[Resumo do `testes.md` e ajustes da homologação]
```

## Fase 4: Gestão de Correções de Defeito (correcoes/)

> **Personas da Esteira:** Helena Spec (`AGT-003`) ou Sofia Auditore (`AGT-002`) para triagem; Marcus Arch (`AGT-004`) para causa raiz; Alex Builder (`AGT-001`) para correção; Sofia Auditore (`AGT-002`) e Usuário para homologação.

Defeitos em recursos existentes **nunca** viram ideias. Registrar em `project_docs/correcoes/registro_correcoes.md`:

### Ao registrar o defeito
1. Atribuir `BUG-XXX` sequencial, vincular ao `REC-XXX` afetado e definir severidade (Crítica, Alta, Média, Baixa).
2. Preencher descrição, reprodução e causa raiz técnica.
3. Adicionar no `checklist_master.md` (`Correções de Defeitos`) com status `🐛 Aberto` ou `🔄 Em Correção`.

### Após a correção
1. Aplicar correção e validar com `npm run lint`, `npm test` e `npm run build`.
2. Em `registro_correcoes.md`: registrar solução, data e arquivos; alterar status para `✅ Corrigido`.
3. Atualizar `checklist_master.md` (`✅` e **Concluído em**) e garantir inclusão no changelog (`convencoes.md` §8.4).

## Fase 5: Reversão / Congelamento / Abandono

Seguir exclusivamente a skill `reverter-recurso` (`.agents/skills/reverter-recurso/SKILL.md`).

## Validação de Consistência

Após qualquer transição, conferir:
1. ✅ Origem e destino (`registro_ideias.md` / `registro_correcoes.md` / `novos_recursos/` / `recursos_implementados/`)
2. ✅ `checklist_master.md` e `especificacao_geral_sistema.md` (§6, §8.1, §8.2 e §8.3)
3. ✅ `glossario.md` e `.alerta.yaml` (se promoção/reversão)
4. ✅ `npm run sync:status -- --check` e `npm run audit:frontmatter` sem erros

## Saída Esperada (Promoção)
> ```
> ### 🚀 Ideia Promovida: [Nome] (IDEIA-045 → REC-087)
> - ✅ `project_docs/novos_recursos/rec_087_<slug>/especificacao.md` e `plano_desenvolvimento.md`
> - ✅ `registro_ideias.md`, `checklist_master.md`, `especificacao_geral_sistema.md`, `.alerta.yaml`
> ```
