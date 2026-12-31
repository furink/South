---
name: planejar-pacote
description: >
  Analisa todas as ideias com status 💡 Nova em registro_ideias.md, avalia sinergias temáticas,
  dependências técnicas (locais vs. Portal Web), complexidade arquitetural e maturidade, e sugere o
  próximo pacote de atualizações (branch) a ser registrado no .alerta.yaml (comportamento análogo ao
  planejar-goal). Caso o usuário aceite a sugestão ou ajuste o pacote, registra a branch e as ideias no
  .alerta.yaml e aciona automaticamente a sincronização com a skill sincronizar-alerta-ideias.
  Acionada via comando /planejar-pacote ou quando o usuário solicita o
  planejamento do próximo pacote de atualizações.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/planejar-pacote/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Skill: Planejar Pacote de Atualizações

Esta skill automatiza a análise estratégica do backlog de ideias (`💡 Nova`), agrupando-as por sinergia temática, viabilidade técnica e dependências de arquitetura para sugerir o próximo pacote de atualizações (`feature/pacote-atualizacoes-vX`) a ser registrado no `.alerta.yaml`. Ao final, mediante aprovação do usuário, realiza a gravação no `.alerta.yaml` e dispara a sincronização bidirecional no `registro_ideias.md`.

---

## Quando Utilizar

- Quando o usuário executar o comando `/planejar-pacote`.
- Quando o usuário pedir para planejar o próximo pacote de atualizações, release ou branch de desenvolvimento.
- Ao concluir ou fechar uma branch anterior e iniciar o planejamento do próximo ciclo.

---

## Passos de Execução

Execute os passos abaixo sequencialmente:

### Passo 1 — Mapeamento do Estado Atual

1. **Ler o arquivo `.alerta.yaml`:**
   - Mapear todas as branches já registradas e quais ideias constam em planejamento ativo (ex: `feature/pacote-atualizacoes-v6`).
   - Identificar a numeração sequencial do próximo pacote (ex: se o último for `v6`, o próximo padrão será `feature/pacote-atualizacoes-v7`, ou nome temático específico).
2. **Ler a tabela do roadmap em `project_docs/novas_ideias/registro_ideias.md`:**
   - Filtrar e listar todas as ideias com status `💡 Nova`. Nunca ler o arquivo inteiro.
   - Para as ideias candidatas triadas, consultar apenas suas seções detalhadas usando `grep -rn "^### IDEIA-nnn" project_docs/novas_ideias` e leitura por faixa, extraindo prioridade, descrição, motivação, dependências e notas técnicas sem carregar o contexto desnecessariamente.

---

### Passo 2 — Matriz de Análise e Triagem Técnica

> **Personas no Escritório Virtual:** durante a triagem, acione `AGT-004` (`Marcus Arch`) para dependências, contratos e viabilidade arquitetural (`npm run agt:status -- --id AGT-004 --status arquitetando --local mesa_trabalho_4 --tarefa "Triagem arquitetural do pacote"`) e `AGT-005` (`Maya Design`) para ideias de **UI & Customização** em `src/renderer`, Design System ou temas (`npm run agt:status -- --id AGT-005 --status desenhando --local mesa_trabalho_5 --tarefa "Triagem UX/UI do pacote"`). Ao concluir a análise, libere via `npm run agt:status -- --liberar-id AGT-004` e `--liberar-id AGT-005` (ou `npm run agt:status -- --liberar`).

Avaliar cada ideia candidata segundo 4 eixos essenciais:

#### 1. Autonomia vs. Dependência Externa (Portal Web / APIs):
- 🟢 **100% Autônoma (Local Only):** Depende exclusivamente de desenvolvimento local (código local, dados, interface, estilos e contratos internos). Ideal para inclusão imediata.
- 🟡 **Dependência Simples / Endpoints Mapeados:** Depende de chamadas REST triviais ao Portal cujos contratos já existem ou são de baixa complexidade.
- 🔴 **Dependência Externa Forte / Amadurecimento Necessário:** Depende de alterações estruturais complexas no Portal Web (ex: conciliação contábil, banco vetorial, regras de rateio de OS, migrações de backend). Essas ideias devem ser postergadas ou sinalizadas como condicionais.

#### 2. Sinergia Temática & Camada Arquitetural:
Agrupar ideias que compartilham o mesmo contexto funcional ou arquitetural para maximizar o foco e reaproveitamento de código:
- **UI & Customização:** Layout, temas, wallpapers, Menu Radial, barras de rolagem, dashboards.
- **Produtividade & Apontamentos:** Time tracking, atalhos, anotações locais, exportações (PDF/XLSX), templates, intervalos.
- **Integrações & Serviços:** Conexões com Outlook, Spotify, APIs externas, previsão do tempo.
- **Colaboração & Portal:** Base de conhecimento, transferência de Pré-OS, aniversariantes da equipe, notificações.

#### 3. Dimensionamento e Balanceamento do Pacote:
- **Tamanho Recomendado:** Um pacote de atualização ideal contém entre **4 e 8 ideias** bem balanceadas.
- **Composição Saudável:** Mesclar melhorias rápidas de alta percepção visual (quick wins), recursos de produtividade do dia a dia e 1 ou 2 funcionalidades mais estruturais.

#### 4. Maturidade Funcional e Entrevista de Alinhamento:
- Avaliar se a ideia possui requisitos claros ou se requer alinhamento conceitual prévio com o usuário via entrevista de alinhamento (`/grill-me` no Antigravity; perguntas de múltipla escolha nas demais plataformas), conforme o procedimento definido na skill `planejar-goal`, Passo 2: perguntas objetivas de múltipla escolha, uma decisão por pergunta.

---

### Passo 3 — Apresentar a Proposta de Pacote Estruturada

Apresentar ao usuário o relatório de proposta no seguinte formato:

```markdown
### 📦 Proposta de Planejamento de Atualizações

#### 🏷️ Branch Sugerida: \`<nome_branch>\` (ex: \`feature/pacote-atualizacoes-v7\`)
**Tema Principal:** <Resumo do objetivo do pacote, ex: Customização de Interface, Produtividade no Apontamento e Experiência do Usuário>

---

#### 📋 Ideias Selecionadas para o Pacote:

| ID | Nome da Ideia | Prioridade | Escopo / Foco Técnico | Dependência |
|---|---|---|---|---|
| **IDEIA-XXX** | <Nome> | <Alta/Média> | <Resumo da implementação> | 🟢 100% Desktop |
| **IDEIA-YYY** | <Nome> | <Média> | <Resumo da implementação> | 🟢 100% Desktop |
| **IDEIA-ZZZ** | <Nome> | <Alta/Média> | <Resumo da implementação> | 🟡 Portal (Endpoint simples) |

**Justificativa do Agrupamento:**
- <Explicar por que essas ideias combinam entre si e trazem valor coeso para a versão.>

---

#### ⏸️ Ideias Mantidas para Pacotes Futuros:
- **IDEIA-AAA (<Nome>):** Mantida para ciclo posterior devido a dependência estrutural do Portal Web.
- **IDEIA-BBB (<Nome>):** Mantida para pacote temático de inteligência artificial / integrações.

---

#### ❓ Questões para Alinhamento Prévio (se aplicável):
*(Se alguma ideia selecionada tiver decisões de layout ou regras em aberto, listar perguntas objetivas de múltipla escolha ou sugerir a entrevista de alinhamento).*

---

Deseja **aprovar este pacote**, ajustar a lista de ideias ou alterar o nome da branch?
```

---

### Passo 4 — Validação e Confirmação com o Usuário

- Solicitar aprovação via seleção de opções nativa da plataforma (**Antigravity:** ferramenta `ask_question` com `(Recomendado)` primeiro; **Claude Code:** ferramenta `AskUserQuestion`; **Cursor:** lista numerada no chat):
  - `(Recomendado) Aprovar pacote e gravar no .alerta.yaml`
  - `Ajustar lista de ideias ou nome da branch`
  - `Cancelar`
- Se o usuário solicitar alterações (adicionar ideia, remover ideia, alterar nome da branch), ajustar a proposta e revalidar antes de gravar.

---

### Passo 5 — Registro no `.alerta.yaml` e Sincronização Automática

Após a aprovação explícita do usuário:

1. **Atualizar `.alerta.yaml`:**
   - Adicionar a nova branch e a lista de IDs de ideias sob a chave `branches`:
   ```yaml
   branches:
     feature/pacote-atualizacoes-v6:
       - IDEIA-100
       - ...
     feature/pacote-atualizacoes-v7:
       - IDEIA-115
       - IDEIA-116
       - IDEIA-123
       - ...
   ```
2. **Executar a sincronização (skill `sincronizar-alerta-ideias`, Ação 1) para cada ideia incluída na nova branch:** atualização do roadmap e da seção detalhada do `registro_ideias.md` para `📋 Planejada` com a coluna **Branch Planejada**, da seção `Recursos — Ideias` do `checklist_master.md`, da seção 8.3 da `especificacao_geral_sistema.md` (nova linha do pacote com o foco principal definido na proposta) e dos cabeçalhos dos documentos. Os passos detalhados ficam exclusivamente naquela skill.
3. **Emitir Relatório Final de Conclusão:**
   - Exibir confirmação com links para o `.alerta.yaml` e `registro_ideias.md`.

---

## Regras e Diretrizes

1. **Integridade de Status:** Ideias já promovidas (`🚀 Promovida`) ou já planejadas (`📋 Planejada`) em outra branch não devem ser realocadas sem autorização explícita.
2. **Nomenclatura Padrão de Branches:** Seguir o padrão Git Flow do projeto: `feature/pacote-atualizacoes-vX` ou `feature/<nome-tematico>`.
3. **Sincronização Obrigatória:** Nunca alterar o `.alerta.yaml` sem atualizar correspondente e imediatamente o `registro_ideias.md`.
4. **Sem Jargões Desnecessários:** Manter justificativas claras, diretas e alinhadas aos objetivos de produtividade do consultor.

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/planejar-pacote` — ou — "planejar próximo pacote de atualizações a partir das ideias novas"

## Saída Esperada

> ```markdown
> ### 📦 Proposta de Planejamento de Atualizações
> 
> #### 🏷️ Branch Sugerida: `feature/pacote-atualizacoes-v7`
> **Tema Principal:** Customização de Layout, Navegação Rápida e Produtividade
> 
> #### 📋 Ideias Selecionadas para o Pacote:
> | ID | Nome da Ideia | Prioridade | Escopo / Foco Técnico | Dependência |
> |---|---|---|---|---|
> | **IDEIA-115** | Wallpaper de Background por Tema | Média | Customização visual Clean/Dark com presets | 🟢 100% Desktop |
> | **IDEIA-116** | Seleção de Alinhamento de Layout | Média | Layout centralizado vs. alinhado à esquerda | 🟢 100% Desktop |
> | **IDEIA-123** | Customização do Menu Radial | Média | Configuração de slots e atalhos do menu radial | 🟢 100% Desktop |
> | **IDEIA-095** | Exportação de Pré-OS em TXT/XLSX/PDF | Média | Exportação tabular e relatórios de atividades | 🟢 100% Desktop |
> | **IDEIA-118** | Configuração de Data Permissiva | Alta | Configuração de trava permissiva/restritiva na OS | 🟢 100% Desktop |
> 
> Deseja aprovar este pacote para gravação em `.alerta.yaml`?
> ```
