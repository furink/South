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
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/planejar-goal/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Planejar Goal (Análise de Lote e Particionamento)

Analisa um conjunto de recursos (`REC-*` ou `IDEIA-*`) selecionados para desenvolvimento, avaliando arquitetura, acoplamento, viabilidade da execução autônoma em lote (`/goal` no Antigravity; sessão única do Claude Code ou Agent do Cursor com o prompt de lote gerado), riscos de estouro de contexto e necessidade de entrevista de alinhamento (`/grill-me` no Antigravity; perguntas de múltipla escolha nas demais plataformas) prévia.

As equivalências de cada plataforma seguem a tabela de compatibilidade do `.agents/AGENTS.md`. Nesta skill, "lote" designa a execução autônoma em lote e "entrevista de alinhamento" designa o procedimento de perguntas descrito no Passo 2.

---

## Passos de Execução

Execute os passos abaixo para realizar a análise completa:

### Passo 1 — Identificar e Ler os Recursos Candidatos

1. Identificar os recursos informados pelo usuário no comando ou consultar os itens em aberto em:
   - `project_docs/checklist_master.md`
   - `project_docs/novos_recursos/rec_<xxx>_<nome_recurso>/especificacao.md` e `plano_desenvolvimento.md`
   - `project_docs/novas_ideias/` (leitura seletiva: tabela do roadmap em `registro_ideias.md` ou via `grep -rn "^### IDEIA-nnn" project_docs/novas_ideias`; nunca ler arquivos inteiros)
2. Carregar o escopo, requisitos e arquivos-alvo de cada recurso candidato.
3. Executar `npm run harness:lotes -- listar` e avisar o usuário se algum candidato já pertencer a um plano de lotes ativo ou se houver lote em execução. Nunca planejar o mesmo item em dois lotes.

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
     - Registrar as respostas e atualizar a especificação (`especificacao.md` ou `registro_ideias.md`) antes de liberar o recurso para um lote.
   - **Entrevista de alinhamento** (`/grill-me` no Antigravity; perguntas de múltipla escolha nas demais plataformas): fazer perguntas objetivas, preferencialmente de múltipla escolha, uma decisão por pergunta, até eliminar as lacunas. Em plataformas com ferramenta nativa de perguntas ao usuário, utilizá-la.
   - **Execução autônoma em lote** (`/goal` no Antigravity; sessão única do Claude Code ou Agent do Cursor com o prompt de lote gerado): no Antigravity, o prompt gerado é disparado com `/goal`. No Claude Code e no Cursor, o mesmo prompt (sem o prefixo `/goal`) é executado como tarefa única do agente.

---

### Passo 3 — Mapeamento Arquitetural e Acoplamento

Mapear as camadas do sistema impactadas por cada entrega:
- **Domínio / Backend / Serviços (`src, tests`):** regras de negócio, rotas, controladores, casos de uso e workers
- **Contratos & Interfaces:** payloads, validações, tipagens, eventos e integrações externas
- **Camada de Dados / Persistência:** modelos, repositórios, migrações e consultas ao banco de dados
- **Interface / Frontend (UI) (`src/renderer`):** telas, views, templates, componentes e estilos
- **Testes & Documentação:** suíte automatizada (`npm test`) e governança em `project_docs/` (`convencoes.md`, `checklist_master.md`, `especificacao_geral_sistema.md`, etc.)

*Regra de Acoplamento:* Recursos que alteram os mesmos arquivos ou dependem dos mesmos contratos devem preferencialmente ser agrupados no mesmo lote para evitar retrabalho ou conflitos.

---

### Passo 4 — Avaliação de Viabilidade e Particionamento em Lotes

Aplicar a matriz de decisão de viabilidade para a execução em lote:

| Classificação | Características | Recomendação |
|---|---|---|
| 🟢 **Apto para lote** | Especificação 100% definida, escopo determinístico, validação automatizada clara (`npm run lint`, `npm test`, `npm run build`). | Agrupar em lote. |
| 🟡 **Requer Alinhamento Prévio** | Falta detalhamento em 1 ou 2 pontos de UI/negócio. | Conduzir a entrevista de alinhamento primeiro; após o alinhamento, incluir em um lote. |
| 🔴 **Requer Modo Interativo** | Tarefa exploratória, refatoração estrutural ampla ou dependência externa incerta. | Desenvolver passo a passo em modo interativo padrão com aprovações. |

#### Regras de Ouro de Dimensionamento de Lotes (Context Window Safety):
- **Tamanho Máximo por Lote:** No máximo **2 a 3 recursos médios** por lote (ou 1 recurso muito grande).
- Isso garante que a execução complete dentro da janela de contexto sem exceder o limite seguro (> 30% de consumo / < 70% livre).

---

### Passo 5 — Apresentar o Plano Estruturado e Prompts Prontos

> **Invariante de homologação (obrigatória em todo prompt de lote):** a execução em lote termina com os recursos em `🧪 Em Testes` (Fase 2.5 da skill `ciclo-vida-recursos`). O prompt gerado **nunca** pode mandar marcar recurso como `✅ Concluído`, criar arquivo em `project_docs/recursos_implementados/`, mover a entrada da especificação geral para a seção 8.1. A conclusão (Fase 3) só acontece depois da aprovação explícita dos testes pelo usuário, registrada em `testes.md`. A ideia de origem permanece `🚀 Promovida` (não existe status "implementada" para ideias).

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

```text
/goal Implementar o Lote 1 composto por REC-XXX (<Nome>) e REC-ZZZ (<Nome>):
0. Executar `npm run harness:lotes -- iniciar <arquivo_do_plano> --lote 1`. Se o comando recusar, parar e informar o motivo ao usuário; nunca usar `--retomar` ou `--reexecutar` sem pedido ou confirmação explícita dele.
1. Implementar as alterações nas camadas de backend, contratos, dados e interface conforme as especificações em project_docs/novos_recursos/.
2. Validar a compilação/build com `npm run build` (e testes com `npm test`).
3. Executar o linter com `npm run lint` e garantir 0 erros.
4. Levar cada recurso para a fase de testes (🧪 Em Testes), seguindo a Fase 2.5 da skill ciclo-vida-recursos:
   - Criar `project_docs/novos_recursos/<recurso>/testes.md` com o roteiro de testes.
   - Atualizar `project_docs/checklist_master.md` (recurso permanece em `Recursos — Em Desenvolvimento`, status 🧪) e executar a sincronização de status (`sync:status`), que grava `status: em_testes` no frontmatter da `especificacao.md` (derivado do checklist; nunca editar o campo à mão); atualizar também o campo `atualizado` (ISO).
   - Atualizar `project_docs/especificacao_geral_sistema.md` (RF e entrada da seção 8.2 para `Em Testes`; histórico de versão).
   - Atualizar `project_docs/glossario.md` se novos termos técnicos forem introduzidos.
5. NÃO marcar nenhum recurso como ✅ Concluído, NÃO criar arquivos em `project_docs/recursos_implementados/` e NÃO alterar o status das ideias de origem (permanecem 🚀 Promovida). Encerrar apresentando o roteiro de testes de cada recurso e aguardar a homologação do usuário.
6. Executar `npm run harness:lotes -- listar` e informar o progresso do plano e o próximo lote liberado.
```
```

---

### Passo 6 — Registrar o Plano de Lotes

O plano apresentado no chat só tem valor de controle depois de gravado. Este passo vale também para planos de um único lote.

1. **Pedir confirmação** do particionamento ao usuário. Não gravar antes da resposta afirmativa.
2. **Escolher o arquivo:** se já houver plano ativo para a mesma branch, acrescentar os novos lotes a ele, continuando a numeração e sem alterar os existentes. Caso contrário, criar `project_docs/planos/lotes/AAAA-MM-DD_<objetivo>.md` (`snake_case`).
3. **Gravar todos os lotes, cada um com o próprio prompt completo**, no formato:

````markdown
---
tipo: plano_lotes
titulo: <Objetivo>
branch: <branch planejada>
criado: AAAA-MM-DD
atualizado: AAAA-MM-DD
---

# <Objetivo>

## Lote 1 — <Foco técnico>

- **Itens:** REC-XXX, IDEIA-YYY, BUG-ZZZ
- **Depende de:** —
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
<prompt completo do lote, sem o prefixo /goal>
```

## Lote 2 — <Foco técnico>

- **Itens:** REC-WWW
- **Depende de:** Lote 1
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
<prompt completo do lote>
```
````

4. **Validar** com `npm run harness:lotes -- validar <arquivo>` e corrigir até a aprovação.
5. Informar ao usuário o caminho do plano e o próximo lote.

**Regras:**
- O status **nunca é digitado**: `npm run harness:lotes -- listar` o calcula a partir do checklist, das ideias e das correções. As datas são gravadas somente pelos comandos.
- Um lote dependente é liberado quando o anterior chega a `🧪 Em Testes`.
- Lote sem itens (ex.: melhoria do harness) usa `—` em "Itens" e é encerrado com `npm run harness:lotes -- concluir <arquivo> --lote N`, após a aprovação explícita do usuário.
- Ao retomar o trabalho em outra sessão, consultar `npm run harness:lotes -- listar` antes de executar qualquer lote.
- Com todos os lotes encerrados e nenhum novo previsto, propor `npm run harness:lotes -- arquivar <arquivo>`.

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
