# Proposta de Melhoria do Harness: Registro e Execução de Lotes do `/planejar-goal`

> **Criado em:** 22-12-2026
> **Última atualização:** 22-12-2026
> **Status:** ✅ Concluído — Etapas 1 e 2 homologadas pelo usuário em 22-12-2026
> **Escopo:** Harness (`.agents/`) — melhoria interna de infraestrutura de agentes, fora do escopo funcional do sistema South (não registrar em `registro_ideias.md`, `checklist_master.md` ou `especificacao_geral_sistema.md`).

---

## 1. Contexto e Motivação

A skill `/planejar-goal` divide um objetivo em lotes e gera o prompt de execução, mas apresenta o resultado somente no chat. Ao retomar o trabalho em outra sessão ou no dia seguinte, não há registro formal de quais lotes foram executados, o que permite repetir ou pular um lote.

A Inbox (`.agents/inbox.json`) não cobre essa lacuna: é um arquivo local não versionado, trata itens isolados e não tem o conceito de lote. O "Pacote v8 — Lote 2", por exemplo, aparece apenas como texto livre no item `INB-009`.

**Objetivos:**

1. Registrar todo plano de lotes em documento versionado.
2. Responder com segurança "o que já foi feito e o que falta", sem depender da memória do usuário ou do agente.
3. Acompanhar e disparar os lotes pelo escritório virtual, no mesmo estilo da conclusão do QA.

**Fora do escopo:** execução automática de lotes em sequência, integração com o Ralph Loop e homologação de recursos pelo painel de lotes.

---

## 2. Decisões de Desenho

| # | Decisão | Justificativa |
|---|---|---|
| D1 | O documento Markdown versionado é a fonte do plano. | Sobrevive a sessões e máquinas e fica visível no Git. |
| D2 | O status do lote é **calculado** a partir dos recursos, nunca digitado. | Evita divergência com o checklist, que segue como fonte única de status. |
| D3 | Um lote dependente é liberado quando o anterior chega a `🧪 Em Testes`. | A homologação manual não trava a fila; o painel exibe aviso de homologação pendente. |
| D4 | O disparo envia um prompt curto que aponta para o documento. | O chat da IDE aceita no máximo 4.000 caracteres (`live_chat.mjs`). |
| D5 | Com a IDE desconectada, o prompt é copiado, sem criar item na Inbox. | Evita um segundo registro de estado e o consumo indevido do lote pelo Ralph Loop. |
| D6 | Quem marca o início é o agente, pelo script, e não o botão. | Enviar ao chat não garante que a execução começou. |

---

## 3. Documento de Lotes

**Local:** `project_docs/planos/lotes/YYYY-MM-DD_<objetivo>.md`

O parser do projeto (`yaml_subset.mjs`) não aceita propriedades aninhadas. Por isso, o frontmatter guarda apenas os dados gerais, e cada lote é uma seção com campos em lista:

````markdown
---
tipo: plano_lotes
titulo: Pacote de Atualizações v9
branch: feature/pacote-atualizacoes-v9
criado: 2026-12-22
atualizado: 2026-12-22
---

# Pacote de Atualizações v9

## Lote 1 — Fundamentos do editor

- **Itens:** REC-029, IDEIA-051
- **Depende de:** —
- **Iniciado em:** —
- **Concluído em:** —

### Prompt

```text
Implementar o Lote 1 composto por...
```
````

- **Itens** aceita `REC-XXX`, `IDEIA-XXX` e `BUG-XXX` (incluído na implementação, pois o Lote 1 do pacote v8 continha correções). A ideia ainda não promovida conta como pendente; depois da promoção, o script localiza o recurso pelo campo `ideia` da especificação.
- **Iniciado em** é gravado pelo comando `iniciar`.
- **Concluído em** é usado somente em lotes sem itens (por exemplo, melhorias do harness), que não têm status de onde derivar.

### 3.1. Cálculo do status

As regras são avaliadas nesta ordem; vale a primeira que se aplicar. Recursos cancelados são desconsiderados, e um lote com todos os recursos cancelados aparece como cancelado.

| Status | Condição |
|---|---|
| ✅ Concluído | Todos os recursos em `✅` ou, em lote sem recursos, "Concluído em" preenchido |
| 🧪 Em Testes | Todos os recursos em `🧪` ou `✅` |
| ⏸ Pausado | Algum recurso pausado |
| 🔄 Em execução | "Iniciado em" preenchido ou algum recurso já em `🔄`, `🧪` ou `✅` |
| 🔒 Bloqueado | Alguma dependência ainda não chegou a `🧪` ou `✅` |
| ⬜ Pendente | Demais casos |

Um lote interrompido continua como "Em execução", com a data de início visível e a ação **Retomar**. O sistema não tenta adivinhar se a sessão anterior ainda está ativa.

---

## 4. Etapa 1 — Registro Formal

### 4.1. Script `harness:lotes`

Novos arquivos `.agents/bin/harness_lotes.mjs` (linha de comando) e `.agents/bin/lib/lotes.mjs` (leitura, cálculo de status, validação e gravação atômica, reutilizados pelo servidor na Etapa 2).

| Comando | Efeito |
|---|---|
| `listar [--json]` | Mostra planos, progresso, status e próximo lote liberado |
| `validar <arquivo>` | Confere formato, itens existentes, dependências inexistentes ou circulares e itens repetidos entre lotes ou entre planos |
| `iniciar <arquivo> --lote N` | Aplica as travas da seção 4.2 e grava "Iniciado em" |
| `concluir <arquivo> --lote N` | Permitido somente em lote sem itens e em execução |
| `arquivar <arquivo>` | Com todos os lotes concluídos ou cancelados, executa `git mv` para `historico_harness/` |

### 4.2. Travas de execução

- **Bloqueio sem exceção:** branch atual diferente da branch do plano, ou dependência não liberada.
- **Exige `--retomar`:** lote em execução ou pausado.
- **Exige `--reexecutar`, após confirmação explícita do usuário:** lote em testes ou concluído.

### 4.3. Skill `/planejar-goal`

1. Apresentar os lotes no chat, como hoje, e pedir confirmação.
2. Após a confirmação, gravar o documento e executar `validar`.
3. Incluir em cada prompt: executar `iniciar` como primeiro passo e parar se houver recusa; ao final, executar `listar` e informar o próximo lote.
4. Antes de planejar, consultar `listar` e avisar se algum item já pertence a um plano ativo.

A invariante de homologação permanece: o lote termina em `🧪 Em Testes`, e a conclusão depende da aprovação explícita do usuário.

---

## 5. Etapa 2 — Painel no Escritório Virtual

- **Módulo `lotes_painel.mjs`:** segue o padrão de `qa_homologacao.mjs`, com cache, observação de arquivos e evento `lotes_update`. Observa também o checklist, pois é ele que altera o status dos lotes.
- **Rotas:** `GET /api/lotes` e `POST /api/lotes/executar`, com a mesma validação de origem local das demais rotas.
- **Interface `lotes_painel.js`:** botão "Lotes (feitos/total)" no topo e janela com progresso por plano, status, recursos, aviso de homologação pendente e prompt expansível.
- **Ações:** **Executar**, **Retomar** ou **Reexecutar** (com confirmação), conforme o status, e **Copiar prompt**, sempre disponível.

O servidor reavalia as travas a cada clique, pois a tela pode estar desatualizada. Após o envio, o botão fica desabilitado por 2 minutos, ou até o início ser registrado, para evitar disparo duplicado.

**Texto enviado ao chat:**

```text
Execute o Lote 2 do plano project_docs/planos/lotes/<arquivo>.md.
Comece por `npm run harness:lotes -- iniciar <arquivo> --lote 2` e pare se houver recusa.
Depois, siga integralmente a seção "Prompt" desse lote.
```

Na retomada ou reexecução, o comando inclui a opção correspondente.

---

## 6. Arquivos Impactados

| Arquivo | Etapa | Alteração |
|---|---|---|
| `.agents/bin/harness_lotes.mjs`, `.agents/bin/lib/lotes.mjs` | 1 | Novos |
| `.agents/bin/sync_harness.mjs`, `.agents/bin/nexus_cli.mjs` | 1 | Registro do comando `lotes` |
| `.agents/skills/planejar-goal/SKILL.md` | 1 | Gravação do plano e novos passos do prompt |
| `.agents/harness.manifest.json` | 1 | Inclusão dos novos caminhos, se necessário |
| `package.json` | 1 | Script `harness:lotes` (fora do `writeScope`; requer autorização) |
| `project_docs/convencoes.md`, `project_docs/INDEX.md` | 1 | Diretório `planos/lotes/` e formato do documento |
| `tests/harnessLotes.test.ts`, `tests/harnessLotesPainel.test.ts` | 1 e 2 | Novos |
| `.agents/bin/escritorio/lotes_painel.mjs`, `public/lotes_painel.js` | 2 | Novos |
| `.agents/bin/escritorio/server.mjs`, `public/index.html`, `public/style.css`, `public/engine.js`, `public/nexus_ui.js` | 2 | Rotas, evento, botão, janela e atalho `L` |

Os arquivos gerados (`CLAUDE.md`, `.claude/skills/` e demais) são atualizados somente por `npm run sync:harness`.

---

## 7. Riscos e Mitigações

| Risco | Mitigação |
|---|---|
| Upgrade do harness sobrescrever `.agents/bin/` e `.agents/skills/` (camada Core) | Levar a mudança ao repositório de origem do GruppeNexus antes do próximo upgrade |
| Agente ignorar o comando `iniciar` | O status ainda avança pelos recursos; perde-se apenas a data de início |
| Edição manual quebrar o documento | `validar` aponta o erro, e o painel exibe o plano como inválido, sem ocultá-lo |
| Perfil `lite` não ter `REC` nem checklist | Primeira versão restrita ao perfil `enterprise`, como o QA; no `lite`, a skill mantém o comportamento atual |

---

## 8. Critérios de Aceitação e Verificação

### Etapa 1

- [x] `/planejar-goal` grava o documento somente após confirmação, e `validar` o aprova.
- [x] Em uma sessão nova, `listar` informa corretamente os lotes feitos, os que faltam e o próximo liberado.
- [x] Alterar o status de um recurso no checklist muda o status do lote sem editar o plano.
- [x] `iniciar` recusa branch incorreta, dependência pendente e lote já executado.
- [x] Testes cobrem cada regra de status, ideia promovida e não promovida, dependência circular e documento malformado.
- [x] Piloto: registrar os lotes do pacote v8 e comparar o resultado com o checklist.

### Etapa 2

- [x] O painel é atualizado sem recarregar a página quando o plano ou o checklist muda.
- [x] **Executar** envia o prompt à IDE conectada; sem conexão, copia o prompt e avisa o usuário.
- [x] As travas são aplicadas pelo servidor mesmo com a tela desatualizada, e o clique duplo não gera dois disparos.

### Encerramento

- [x] `npm run lint`, `npm test`, `npm run build`, `npm run audit:harness` e `npm run audit:docs` sem novas falhas.
- [x] Após a aprovação do usuário, migrar este documento via `git mv` para `project_docs/historico_harness/YYYY-MM-DD_registro_execucao_lotes.md` e atualizar `project_docs/INDEX.md`.

---

## 9. Pontos para Revisão do Usuário

1. **Autorização para alterar `package.json`**, que está fora do `writeScope`, apenas para incluir o script `harness:lotes`.
2. **Repositório de origem do GruppeNexus:** definir se a mudança será levada a ele logo após a Etapa 1 ou somente ao final da Etapa 2.
