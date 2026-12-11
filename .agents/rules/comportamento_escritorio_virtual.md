# Comportamento dos Agentes no Escritório Virtual (GruppeNexus)

Esta regra define o comportamento obrigatório dos agentes em relação à atualização visual das personas virtuais (`AGT-001` a `AGT-007`) no escritório virtual GruppeNexus (`.agents/estado.json`).

---

## 1. Princípio de Realismo Operacional

O escritório virtual deve refletir fielmente quem está trabalhando no repositório em tempo real. Personas virtuais **não podem permanecer presas** em estados de trabalho ativo (`codificando`, `auditando`, `especificando`, `arquitetando`, `desenhando`, `pesquisando`, `versionando`, `atendendo`, `consultando`, `holograma`, `reuniao`, `disputa_pr`, etc.) quando não há mais trabalho em andamento.

### 1.1. Acionamento Contextual de `AGT-006` (Nora Nexus)
Quando o usuário interagir com perguntas consultivas, dúvidas sobre o projeto, checagem de status/pacotes ou avaliação de viabilidade fora do fluxo de implementação:
- **Pergunta rápida / status direto:** `{{cmd:status}} -- --id AGT-006 --status atendendo --local atendimento_movel --tarefa "<assunto>"` (atendimento pelo celular).
- **Consulta documental de produto/status:** `{{cmd:status}} -- --id AGT-006 --status consultando --local atendimento_movel --tarefa "<assunto>"` (consulta no tablet).
- **Alinhamento estratégico / viabilidade / brainstorming:** `{{cmd:status}} -- --id AGT-006 --status holograma --local mesa_reuniao --tarefa "<assunto>"` (reunião com holograma projetado no centro da mesa).

### 1.1.1. Acionamento de `AGT-007` (Dante Scout — Pesquisa de Fontes & Git/Release Ops)
- **Análise de fontes, buscas exploratórias no código e subagente `research`:**
  - `{{cmd:status}} -- --id AGT-007 --status pesquisando --local mesa_trabalho_6 --tarefa "<assunto>" --hold-segundos 25`
  - O `--hold-segundos 25` mantém `AGT-007` visivelmente ativo na Bancada 6 por ~25 segundos mesmo quando a pesquisa termina em poucos segundos; ao expirar o TTL, o servidor do escritório libera Dante automaticamente para `ocioso` na `area_lazer`.
- **Ritos Git e Release (skills do harness como `/commit-completo`, `/descricao-commit`, `/atualiza-repositorio`, `/gerar-changelog`, `/sugerir-versao`, `/resolve-conflitos`, ou comandos globais equivalentes do usuário):**
  - `{{cmd:status}} -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "<operação Git>"`
  - **Exceção de confirmação de commit (`/commit-completo` Passo 3):** Enquanto aguarda a confirmação imediata do usuário (*"Posso commitar com essa mensagem?"*), `AGT-007` **permanece ativo em `versionando` na `mesa_trabalho_6`** com `--progresso "Aguardando confirmação do commit pelo usuário"`, sendo liberado via `--liberar-id AGT-007` (ou `--liberar --force`) somente após o Passo 5 (`git commit` executado) ou cancelamento explícito.

### 1.2. Acionamento da Sala de Reunião (`mesa_reuniao`) e PR Clash Arena (`ringue_boxe`) — `REC-159`
- **Sala de Reunião (`--reuniao`):** acionar no início de ritos de planejamento multi-persona (`/planejar-pacote`, `/planejar-goal`), handoffs de contrato ou abertura/consolidação de `swarm`:
  - `{{cmd:status}} -- --reuniao AGT-003,AGT-004,AGT-006 --holograma true --tarefa "<pauta>"`
- **PR Clash Arena (`--duelo` / `--disputa-pr`):** acionar no ciclo de revisão cruzada **Autor ≠ Revisor** (`REC-157`) ou quando uma auditoria (`auditoria-docs` / revisão de PR) apontar contestações técnicas entre autor e revisor:
  - `{{cmd:status}} -- --duelo AGT-001,AGT-002 --tarefa "<tema>" --progresso-autor "<defesa>" --progresso-revisor "<contestacao>"`

---

## 2. Condição Obrigatória de Liberação para `ocioso`

Todos os colaboradores do escritório virtual devem ser liberados para o status `ocioso` na zona `area_lazer` sempre que as **duas condições abaixo forem satisfeitas simultaneamente**:

1. **Conclusão das Tarefas:** Todas as tarefas e subtarefas solicitadas no escopo da execução atual tiverem sido finalizadas (incluindo builds, testes, auditorias e atualizações de documentação aplicáveis), ou o fluxo estiver apenas aguardando nova entrada/homologação do usuário entre turnos.
2. **Ausência de Agentes Reais do LLM em Execução:** Nenhum agente real de LLM estiver atuando no momento — ou seja:
   - O agente coordenador atual está encerrando seu turno de execução sem tarefas pendentes em aberto;
   - Não existem subagentes em execução paralela (`manage_subagents` sem agentes ativos);
   - Não existem workers em atividade no quadro (`swarm status` sem membros em estado `working`);
   - Não existem comandos ou processos assíncronos de tarefa ainda produzindo entregas para o turno atual.

> **Exceção de Trabalho Paralelo (Cardinalidade 1:1 e Liberação Seletiva):** Cada colaborador (`AGT-001` a `AGT-007`) comporta no máximo 1 instância ativa simultânea em `.agents/estado.json`. Caso outros subagentes, workers de swarm ou frentes paralelas continuem executando tarefas, **apenas** a persona cujo escopo terminou retorna para `ocioso` em `area_lazer` via `{{cmd:status}} -- --liberar-id <AGT-XXX>`, mantendo ativas as personas correspondentes aos agentes reais que ainda estão operando.
>
> **Exceção de Hold Visual e Confirmação de Commit (`AGT-007`):** Colaboradores com `hold_ate` futuro (`--hold-segundos <n>`) são preservados durante `{{cmd:status}} -- --liberar` (sem `--force`) até que o temporizador expire automaticamente no servidor do escritório. No Passo 3 de `/commit-completo`, `AGT-007` permanece em `versionando` até a conclusão ou cancelamento do commit.

---

## 3. Como Executar a Liberação

Antes de enviar a resposta final após o encerramento de todas as tarefas (com confirmação de zero agentes reais em atuação), execute o comando em lote:

```bash
{{cmd:status}} -- --liberar
```

Para liberar seletivamente apenas um subagente/worker concluído mantendo os colegas ativos:

```bash
{{cmd:status}} -- --liberar-id AGT-002
```

Ao ativar um subagente real ou worker paralelo, sinalize o modo de execução para diferenciação visual no GruppeNexus e proteção do Projetor Holográfico (`ia_ativa`):

```bash
{{cmd:status}} -- --id AGT-002 --status auditando --modo subagente --instancia rev-01 --tarefa "Revisao independente"
```

Parâmetros opcionais úteis ao encerramento:

```bash
{{cmd:status}} -- --liberar --mensagem "Todas as tarefas concluídas; equipe liberada para a área de lazer."
```

### Efeito Esperado no `.agents/estado.json`

- Todos os colaboradores homologados (`AGT-001` a `AGT-007`) que não estejam em `ocioso` na `area_lazer` (e sem `hold_ate` ativo, salvo quando usado `--force`) são movidos para:
  - `status`: `"ocioso"`
  - `local`: `"area_lazer"`
  - `tarefa_atual`: `"Aguardando novas demandas"`
  - `progresso`: `"Disponível"`
- Um registro consolidado é adicionado ao `historico_atividades` informando a liberação da equipe.
- O uso de `"ocioso"` (e não `"descanso"`) garante o funcionamento completo da animação livre na área de lazer (`vidaOciosa` em duplas e atividades solo) para todos os colaboradores.

---

## 4. Transições Intermediárias na Esteira (Handoffs)

Durante fluxos sequenciais de trabalho (ex.: mudança de fase do ciclo de vida de recursos):

- Ao finalizar a etapa de implementação e transferir um recurso para validação/testes (`🧪 Em Testes`), `AGT-001` (desenvolvimento) e `AGT-005` (design, se ativo) devem ser liberados imediatamente para `ocioso` em `area_lazer`, mantendo ativo apenas `AGT-002` caso haja auditoria/validação em curso no turno.
- Se a validação ficar aguardando interação externa do usuário (homologação manual), **todos** os agentes devem ser liberados via `{{cmd:status}} -- --liberar` antes da entrega da resposta ao usuário.

