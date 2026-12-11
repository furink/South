---
name: sincronizar-trello
description: >
  Sincroniza o ciclo de vida e backlog de ideias ativas, planejamento de branches,
  recursos em desenvolvimento e correções entre os arquivos de documentação do projeto
  e o quadro 'Demandas Gruppe Desktop' no Trello. Acionada quando o usuário usa o comando
  /sincronizar-trello ou quando ideias/recursos mudam de fase no ciclo de vida.
  Aliases (somente Antigravity e linguagem natural): /trello.
---

# Skill: Sincronizar Trello

Esta skill realiza o espelhamento contínuo e bidirecional do backlog, status e ciclo de vida de ideias e recursos do projeto GruppeDesktop com o quadro **Demandas Gruppe Desktop** no Trello via API/MCP.

## Quando Utilizar

- **Manualmente:** Quando o usuário digitar `/sincronizar-trello` (alias `/trello`, somente Antigravity e linguagem natural) ou solicitar a sincronização/atualização do Trello.
- **Ao final de toda transição de fase do ciclo de vida:**
  - **Registro de ideia:** quando uma nova ideia for registrada em `project_docs/novas_ideias/registro_ideias.md`.
  - **Planejamento de pacotes:** quando ideias forem adicionadas, removidas ou alteradas no `.alerta.yaml`.
  - **Promoção de ideia:** quando uma ideia for promovida a recurso.
  - **Início dos testes:** quando um recurso passar para `🧪 Em Testes`.
  - **Conclusão de recurso:** quando um recurso for finalizado e registrado em `project_docs/recursos_implementados/`.
  - **Reversão:** quando um recurso for pausado, despromovido ou cancelado.
  - **Correções:** quando um defeito (`BUG-XXX`) for registrado ou corrigido.

---

## Mapeamento de Listas (Colunas)

| Lista no Trello | Origem / Status no Projeto | Descrição |
|---|---|---|
| **Backlog** | `project_docs/novas_ideias/registro_ideias.md` (`💡 Nova`) | Novas ideias aguardando análise e sem pacote/branch alocada |
| **A Fazer** | `.alerta.yaml` / `registro_ideias.md` (`📋 Planejada`) | Ideias alocadas para pacotes de atualizações (`feature/pacote-atualizacoes-vXX`) |
| **Em Andamento** | `project_docs/checklist_master.md` (`🔄 Em Andamento` em `novos_recursos/`) | Recursos formais (`REC-XXX`) com desenvolvimento de código em curso na branch |
| **Em Testes** | `project_docs/checklist_master.md` (`🧪 Em Testes` em `novos_recursos/`) | Recursos implementados no código aguardando execução de testes, ajustes e homologação do usuário (`testes.md`) |
| **Concluído** | `project_docs/recursos_implementados/` (`✅ Implementado`) | Recursos homologados nos testes e entregues |

---

## Mapeamento de Etiquetas (Labels)

| Etiqueta | Cor | Aplicação |
|---|---|---|
| `💡 Nova` | Sky | Ideias recém-registradas |
| `📋 Planejada` | Orange | Ideias com branch definida no `.alerta.yaml` |
| `⚡ Low` | Green | Raciocínio rápido / baixo esforço de agente |
| `🧠 High` | Purple | Raciocínio profundo / alto esforço de agente |
| `Pacote v12` / `v13` / `v14` | Blue / Pink / Black | Identificação visual do pacote de atualização |
| `🐛 Bug` | Red | Defeitos reportados em `project_docs/correcoes/` |
| `Ideia` | Blue | Tipo de demanda: Ideia |
| `Recurso` | Yellow | Tipo de demanda: Recurso formal (`REC-XXX`) |
| `🧪 Em Testes` | Lime | Recursos em fase de testes e homologação pelo usuário |
| `✅ Implementado` | Green | Recursos concluídos e integrados ao sistema |

---

## Execução da Sincronização

Para sincronizar o quadro, execute o script dedicado:

```bash
node scripts/sync_trello.mjs
```

O script:
1. Lê as credenciais `TRELLO_API_KEY` e `TRELLO_TOKEN` na seguinte ordem: variáveis de ambiente → arquivo `.env` na raiz do projeto (não versionado) → `~/.gemini/config/mcp_config.json` (configuração MCP do Antigravity). Funciona em qualquer plataforma (Antigravity, Claude Code, Cursor).
2. Identifica o quadro **Demandas Gruppe Desktop** (ou cria se inexistente).
3. Garante as listas e etiquetas com suas respectivas cores.
4. Mapeia e cria/atualiza os cards com os IDs oficiais (`[IDEIA-XXX]`, `[REC-XXX]`), descrições completas e etiquetas correspondentes.
5. Reporta o resultado com o link direto para o quadro.
