---
name: planejar-goal
description: >
  Analisa uma lista ou pacote de recursos candidatos a desenvolvimento, avalia
  dependências arquiteturais, complexidade e consumo da janela de contexto,
  define a viabilidade da execução autônoma em lote (/goal no Antigravity; sessão
  única com o prompt de lote gerado no Claude Code e no Cursor), particiona o escopo
  em lotes (batches) seguros e gera prompts de lote prontos para execução. Caso
  identifique ambiguidade ou falta de informações em algum recurso, conduz a
  entrevista de alinhamento (/grill-me no Antigravity; perguntas de múltipla escolha
  nas demais plataformas) antes da implementação. Acionada
  quando o usuário usa o comando /planejar-goal ou pede para planejar/agrupar
  recursos para goal.
---

# Planejar Goal (Análise de Lote e Particionamento)

Analisa um conjunto de recursos (`REC-*` ou `IDEIA-*`) selecionados para desenvolvimento, avaliando arquitetura, acoplamento, viabilidade da execução autônoma em lote (`/goal` no Antigravity; sessão única do Claude Code ou Agent do Cursor com o prompt de lote gerado), riscos de estouro de contexto e necessidade de entrevista de alinhamento (`/grill-me` no Antigravity; perguntas de múltipla escolha nas demais plataformas) prévia.

As equivalências de cada plataforma seguem a tabela de compatibilidade do `.agents/AGENTS.md`. Nesta skill, "lote" designa a execução autônoma em lote e "entrevista de alinhamento" designa o procedimento de perguntas descrito no Passo 2.

---

## Passos de Execução

Execute os passos abaixo para realizar a análise completa:

### Passo 1 — Identificar e Ler os Recursos Candidatos

<!-- @if profile=enterprise -->
1. Identificar os recursos informados pelo usuário no comando ou consultar os itens em aberto em:
   - `{{docsDir}}/checklist_master.md`
   - `{{docsDir}}/novos_recursos/rec_<xxx>_<nome_recurso>/especificacao.md` e `plano_desenvolvimento.md`
   - `{{docsDir}}/novas_ideias/` (leitura seletiva: tabela do roadmap em `registro_ideias.md` ou via `grep -rn "^### IDEIA-nnn" {{docsDir}}/novas_ideias`; nunca ler arquivos inteiros)
2. Carregar o escopo, requisitos e arquivos-alvo de cada recurso candidato.
<!-- @else -->
1. Identificar as entregas informadas pelo usuário no comando ou consultar o índice e os arquivos em aberto em:
   - `{{lifecycle.docsDir}}/README.md`
   - `{{lifecycle.docsDir}}/<pasta_da_entrega>/README.md`
2. Carregar o escopo, critérios de aceite e arquivos-alvo de cada entrega candidata.
<!-- @endif -->

---

### Passo 2 — Diagnóstico de Informações e Entrevista de Alinhamento

Avaliar o nível de maturidade e clareza técnica de cada recurso da lista:

1. **Critérios de Suficiência:**
   - Os requisitos funcionais e critérios de aceite estão explicitamente definidos?
   - As decisões de interface/layout (UI/UX) estão claras ou são triviais?
   - Os contratos entre camadas, alterações de esquema de banco de dados ou chamadas de API/integrações estão mapeados?

2. **Diretiva de Alinhamento:**
   - ⚠️ **Se houver ambiguidade, lacuna de requisitos ou decisões em aberto:**
     - **NÃO** autorizar a inclusão imediata do recurso em um lote.
     - Propor ou iniciar a entrevista de alinhamento, questionando o usuário objetivamente sobre as decisões pendentes.
<!-- @if profile=enterprise -->
     - Registrar as respostas e atualizar a especificação (`especificacao.md` ou `registro_ideias.md`) antes de liberar o recurso para um lote.
<!-- @else -->
     - Registrar as respostas e atualizar o arquivo da entrega (`{{lifecycle.docsDir}}/<pasta>/README.md`) antes de liberar o item para um lote.
<!-- @endif -->
   - **Entrevista de alinhamento** (`/grill-me` no Antigravity; perguntas de múltipla escolha nas demais plataformas): fazer perguntas objetivas, preferencialmente de múltipla escolha, uma decisão por pergunta, até eliminar as lacunas. Em plataformas com ferramenta nativa de perguntas ao usuário, utilizá-la.
   - **Execução autônoma em lote** (`/goal` no Antigravity; sessão única do Claude Code ou Agent do Cursor com o prompt de lote gerado): no Antigravity, o prompt gerado é disparado com `/goal`. No Claude Code e no Cursor, o mesmo prompt (sem o prefixo `/goal`) é executado como tarefa única do agente.

---

### Passo 3 — Mapeamento Arquitetural e Acoplamento

Mapear as camadas do sistema impactadas por cada entrega:
- **Domínio / Backend / Serviços (`{{codeDirs}}`):** regras de negócio, rotas, controladores, casos de uso e workers
- **Contratos & Interfaces:** payloads, validações, tipagens, eventos e integrações externas
- **Camada de Dados / Persistência:** modelos, repositórios, migrações e consultas ao banco de dados
- **Interface / Frontend (UI) (`{{uiDir}}`):** telas, views, templates, componentes e estilos
<!-- @if profile=enterprise -->
- **Testes & Documentação:** suíte automatizada (`{{cmd:test}}`) e governança em `{{docsDir}}/` (`convencoes.md`, `checklist_master.md`, `especificacao_geral_sistema.md`, etc.)
<!-- @else -->
- **Testes & Documentação:** suíte automatizada (`{{cmd:test}}`) e registro da entrega em `{{lifecycle.docsDir}}/` (`README.md`)
<!-- @endif -->

*Regra de Acoplamento:* Recursos que alteram os mesmos arquivos ou dependem dos mesmos contratos devem preferencialmente ser agrupados no mesmo lote para evitar retrabalho ou conflitos.

---

### Passo 4 — Avaliação de Viabilidade e Particionamento em Lotes

Aplicar a matriz de decisão de viabilidade para a execução em lote:

| Classificação | Características | Recomendação |
|---|---|---|
| 🟢 **Apto para lote** | Especificação 100% definida, escopo determinístico, validação automatizada clara (`{{cmd:lint}}`, `{{cmd:test}}`, `{{cmd:build}}`). | Agrupar em lote. |
| 🟡 **Requer Alinhamento Prévio** | Falta detalhamento em 1 ou 2 pontos de UI/negócio. | Conduzir a entrevista de alinhamento primeiro; após o alinhamento, incluir em um lote. |
| 🔴 **Requer Modo Interativo** | Tarefa exploratória, refatoração estrutural ampla ou dependência externa incerta. | Desenvolver passo a passo em modo interativo padrão com aprovações. |

#### Regras de Ouro de Dimensionamento de Lotes (Context Window Safety):
- **Tamanho Máximo por Lote:** No máximo **2 a 3 recursos médios** por lote (ou 1 recurso muito grande).
- Isso garante que a execução complete dentro da janela de contexto sem exceder o limite seguro (> 30% de consumo / < 70% livre).

---

### Passo 5 — Apresentar o Plano Estruturado e Prompts Prontos

<!-- @if profile=enterprise -->
> **Invariante de homologação (obrigatória em todo prompt de lote):** a execução em lote termina com os recursos em `🧪 Em Testes` (Fase 2.5 da skill `ciclo-vida-recursos`). O prompt gerado **nunca** pode mandar marcar recurso como `✅ Concluído`, criar arquivo em `{{docsDir}}/recursos_implementados/`, mover a entrada da especificação geral para a seção 8.1<!-- @if integrations.trello --> nem mover o card do Trello para **Concluído**<!-- @endif -->. A conclusão (Fase 3) só acontece depois da aprovação explícita dos testes pelo usuário, registrada em `testes.md`. A ideia de origem permanece `🚀 Promovida` (não existe status "implementada" para ideias).
<!-- @else -->
> **Invariante de homologação (obrigatória em todo prompt de lote):** a execução em lote termina com as entregas em status `testes` na skill `ciclo-vida-recursos`. O prompt gerado **nunca** pode marcar uma entrega como `concluido` antes da aprovação explícita dos testes pelo usuário, registrada com data no `README.md` da entrega em `{{lifecycle.docsDir}}/`.
<!-- @endif -->

Formatar a resposta no padrão executivo abaixo:

```markdown
### 🎯 Planejamento de Lotes de Execução

#### 📊 Diagnóstico dos Recursos Analisados:
- **[REC-XXX] <Nome do Recurso>:** 🟢 Apto para lote (Escopo bem definido em <arquivos>).
- **[REC-YYY] <Nome do Recurso>:** 🟡 Requer Alinhamento (Decisão de <tema/layout> em aberto — conduzir a entrevista de alinhamento).
- **[REC-ZZZ] <Nome do Recurso>:** 🟢 Apto para lote (Acoplado ao REC-XXX).

---

<!-- Se houver itens com alinhamento pendente -->
#### ❓ Questões em Aberto para a Entrevista de Alinhamento:
*(Apresentar perguntas objetivas de múltipla escolha ou diretivas para resolver as lacunas dos recursos marcados com 🟡).*

---

#### 📦 Particionamento em Lotes Recomendado:

##### 🔹 Lote 1 (Recomendado para a próxima execução):
- **Recursos:** `REC-XXX` e `REC-ZZZ`
- **Foco Técnico:** <Resumo do que será implementado>
- **Arquivos-chave:** `<camada-backend>/...`, `<camada-ui>/...`

##### 🔹 Lote 2 (Execução subsequente):
- **Recursos:** `REC-YYY` (após alinhamento)
- **Foco Técnico:** <Resumo>

---

#### 🚀 Prompt Pronto para Disparo do Lote 1:
*(No Antigravity, disparar com o prefixo `/goal`; no Claude Code e no Cursor, usar o mesmo texto sem o prefixo, como tarefa única do agente.)*

<!-- @if profile=enterprise -->
```text
/goal Implementar o Lote 1 composto por REC-XXX (<Nome>) e REC-ZZZ (<Nome>):
1. Implementar as alterações nas camadas de backend, contratos, dados e interface conforme as especificações em {{docsDir}}/novos_recursos/.
2. Validar a compilação/build com `{{cmd:build}}` (e testes com `{{cmd:test}}`).
3. Executar o linter com `{{cmd:lint}}` e garantir 0 erros.
4. Levar cada recurso para a fase de testes (🧪 Em Testes), seguindo a Fase 2.5 da skill ciclo-vida-recursos:
   - Criar `{{docsDir}}/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Atualizar `{{docsDir}}/checklist_master.md` (recurso permanece em `Recursos — Em Desenvolvimento`, status 🧪) e executar a sincronização de status (`sync:status`), que grava `status: em_testes` no frontmatter da `especificacao.md` (derivado do checklist; nunca editar o campo à mão); atualizar também o campo `atualizado` (ISO).
   - Atualizar `{{docsDir}}/especificacao_geral_sistema.md` (RF e entrada da seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `{{docsDir}}/glossario.md` se novos termos técnicos forem introduzidos.
<!-- @if integrations.trello -->
   - Sincronizar o Trello (`node scripts/sync_trello.mjs`), movendo os cards para **Em Testes**.
<!-- @endif -->
5. NÃO marcar nenhum recurso como ✅ Concluído, NÃO criar arquivos em `{{docsDir}}/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem 🚀 Promovida). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
```
<!-- @else -->
```text
/goal Implementar o Lote 1 composto pelas entregas <ENTREGA-1> (<Nome>) e <ENTREGA-2> (<Nome>):
1. Implementar as alterações nas camadas de código e interface da stack `{{stack.nome}}` conforme os documentos em `{{lifecycle.docsDir}}/`.
2. Validar com os comandos configurados da stack: `{{cmd:lint}}`, `{{cmd:test}}` e `{{cmd:build}}` (e `{{cmd:loop}}` quando aplicável).
3. Levar cada entrega para o status `testes` seguindo a skill `ciclo-vida-recursos`:
   - Registrar as validações técnicas executadas e o roteiro de testes funcionais no `{{lifecycle.docsDir}}/<pasta>/README.md`.
   - Atualizar o status da entrega para `testes` no `README.md` individual e no índice `{{lifecycle.docsDir}}/README.md`.
4. NÃO marcar nenhuma entrega como `concluido`. Encerrar apresentando o roteiro de testes de cada entrega e aguardar a aprovação explícita do usuário.
```
<!-- @endif -->
```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/planejar-goal REC-055, REC-056, REC-057`

## Saída Esperada

> ```
> ### 🎯 Planejamento de Lotes de Execução
>
> #### 📊 Diagnóstico dos Recursos Analisados:
> - **[REC-055] Widget de Timer:** 🟢 Apto para lote (Escopo bem definido)
> - **[REC-056] Integração Outlook:** 🟡 Requer Alinhamento (Formato de sincronização em aberto)
> - **[REC-057] Filtro de OS por Técnico:** 🟢 Apto para lote (Acoplado ao REC-055)
>
> #### 📦 Particionamento em Lotes Recomendado:
>
> ##### 🔹 Lote 1:
> - **Recursos:** REC-055 e REC-057
> - **Foco:** Widget de Timer + Filtro de OS
>
> ##### 🔹 Lote 2 (após alinhamento):
> - **Recursos:** REC-056
>
> #### 🚀 Prompt Pronto para Disparo do Lote 1 (prefixo `/goal` somente no Antigravity):
> /goal Implementar REC-055 (Widget de Timer) e REC-057 (Filtro de OS por Técnico)...
> ```
