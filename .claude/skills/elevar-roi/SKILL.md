---
name: elevar-roi
description: >
  Analisa uma ou mais ideias (IDEIA-XXX) em registro_ideias.md ou recém-discutidas
  no chat para elevar o ROI (Valor / Esforço): sugere quick wins de alto valor,
  simplificações e reaproveitamento técnico, sinergias entre múltiplas ideias e
  propostas diferenciadas no bloco obrigatório "Me Surpreenda!!". Acionada via
  /elevar-roi ou quando o usuário pede sugestões para elevar o ROI ou potencializar ideias.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/elevar-roi/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Skill: Elevar ROI de Ideias

Esta skill é o passo opcional de **refinamento estratégico sob demanda** entre o registro de uma ideia (`ciclo-vida-recursos`, Fase 1) e o seu planejamento em pacote ou promoção para recurso (`REC-XXX`). Atua nos dois lados da equação **ROI = Valor / Esforço**, evitando *scope creep* enquanto identifica diferenciais reais dentro da arquitetura do projeto.

> **Personas Líderes:** Helena Spec (`AGT-003` — valor e produto), Marcus Arch (`AGT-004` — reaproveitamento técnico e esforço), Maya Design (`AGT-005` — percepção de valor na interface) e Nora Nexus (`AGT-006` — consultoria estratégica).

---

## Observabilidade no Escritório Virtual

Ao iniciar a análise, acione a persona adequada via `npm run agt:status` (ex.: `AGT-006 --status holograma --local mesa_reuniao` para sessões de brainstorm/viabilidade e alinhamento estratégico, ou `AGT-003` / `AGT-004` durante o refinamento estruturado). Ao concluir a resposta e caso nenhum outro agente esteja atuando, libere os colaboradores para `ocioso` em `area_lazer` conforme `.agents/rules/comportamento_escritorio_virtual.md`.

---

## Modos de Entrada

A skill aceita três formatos de entrada:

1. **Uma ideia específica:** `/elevar-roi IDEIA-042`
2. **Múltiplas ideias (habilita o eixo ⚡ Sinergias):** `/elevar-roi IDEIA-041 IDEIA-042 IDEIA-043`
3. **Contexto imediato:** `/elevar-roi` sem ID — utiliza a ideia recém-discutida no chat ou, se não houver nenhuma em discussão, a última ideia registrada em `project_docs/novas_ideias/registro_ideias.md`.

---

## Passos de Execução

### Passo 1 — Leitura Enxuta (Zero Bloat)

1. **Nunca ler `project_docs/novas_ideias/registro_ideias.md` inteiro.**
   - Quando houver IDs informados, localizar apenas as seções alvo com `grep -rn "^### IDEIA-nnn" project_docs/novas_ideias` e ler estritamente a faixa correspondente de cada ideia.
   - Quando não houver ID informado e não houver ideia em discussão no chat, ler apenas o topo da tabela do roadmap para identificar a última entrada ativa.
2. **Mapear peças reais reutilizáveis:** consultar `.agents/codebase_map.md` (e, apenas quando necessário, buscar pontos específicos em `project_docs/especificacao_geral_sistema.md`) para ancorar toda sugestão na arquitetura existente (ex.: `DatabaseAdapter`, stores Zustand, tokens CSS e componentes oficiais do Design System como `SearchableSelect`/`Tooltip`, atalhos e serviços já implementados).

### Passo 2 — Análise nos 4 Eixos de ROI

Avaliar a(s) ideia(s) considerando sempre a relação **Valor / Esforço**:

1. **↑ Valor (Quick Wins):**
   - Incrementos pequenos no mesmo fluxo que geram alta percepção de valor ao usuário final (ex.: atalho de teclado, persistência de preferência, feedback visual imediato, tratamento de caso de borda relevante ou integração natural com recurso já existente).
2. **↓ Esforço (Simplificação e Reaproveitamento):**
   - Oportunidades concretas de reaproveitar abstrações, componentes, hooks ou contratos IPC já existentes no projeto.
   - Corte ou postergação de complexidade com baixo retorno, sugerindo fatiamento saudável (`v1` enxuta + `v2` opcional) para evitar *scope creep*.
3. **⚡ Sinergias (obrigatório quando houver 2+ ideias):**
   - Código, contratos, estado ou fluxo de UX compartilhados entre as ideias analisadas.
   - Ordem ótima de implementação, oportunidade de fusão ou redivisão de escopo para reduzir retrabalho.
4. **✨ Me Surpreenda!! (Bloco obrigatório):**
   - Propor **1 a 2 ideias fora da caixa (máximo 2)** que o usuário provavelmente não considerou.
   - **Trava de realidade ("uau realizável"):** cada proposta deve ser 100% executável na stack e nos limites arquiteturais atuais do projeto (sem inventar dependências externas mirabolantes nem comprometer leveza, segurança ou isolamento de processos), entregando diferencial claro frente a ferramentas tradicionais de mercado (ex.: DBeaver, DataGrip, TablePlus).
   - Sempre apresentada em bloco visual separado dos Quick Wins para decisão independente do usuário.

> **Blindagem de interface:** ao sugerir rótulos, mensagens ou comportamentos visíveis ao usuário final, respeitar a regra de blindagem técnica (linguagem clara, funcional e sem vazamento de termos de código).

### Passo 3 — Apresentação Estruturada

Apresentar a análise exatamente na estrutura abaixo, ranqueando a tabela principal pelo maior ROI esperado:

```markdown
### 🎯 Análise de Elevação de ROI — <IDEIA-XXX[, IDEIA-YYY]>

#### Tabela de Sugestões (Ranqueada por ROI)

| # | Ideia | Tipo | Sugestão | Esforço | Impacto |
|---|---|---|---|---|---|
| 1 | IDEIA-XXX | ↑ Valor | <Descrição objetiva e acionável> | Baixo | Alto |
| 2 | IDEIA-XXX | ↓ Esforço | <Reaproveitamento/simplificação concreta> | Baixo | Médio |
| 3 | IDEIA-XXX + YYY | ⚡ Sinergia | <Ponto compartilhado / ordem recomendada> | Baixo | Alto |

---

### ✨ Me Surpreenda!!

1. **<Título curto e marcante>** *(Alvo: IDEIA-XXX | Diferencial vs. concorrentes)*
   - **A sacada:** <Descrição clara da proposta e do ganho de experiência>
   - **Como cabe no projeto:** <Ancoragem técnica real nas peças/stack existentes>
   - **Esforço estimado:** <Baixo / Médio> | **Rota sugerida:** <Incorporar na IDEIA-XXX ou desdobrar em nova ideia>

2. *(Opcional — máximo 2 propostas)*
```

Encerrar perguntando de forma direta:
- Quais itens da tabela (por número `#`) o usuário deseja incorporar;
- Para qualquer proposta de **✨ Me Surpreenda!!** aprovada, se prefere **incorporar** na ideia original ou **desdobrar** em uma nova `IDEIA-YYY`.

### Passo 4 — Persistência Mediante Confirmação Explícita

**Regra estrita:** nunca editar `project_docs/novas_ideias/registro_ideias.md` (nem outros documentos) antes de receber a confirmação explícita do usuário com os itens escolhidos.

Após a confirmação:

1. **Itens aprovados da tabela (`↑ Valor`, `↓ Esforço`, `⚡ Sinergias`):**
   - Atualizar a(s) seção(ões) correspondente(s) em `project_docs/novas_ideias/registro_ideias.md` (`Descrição`, `Impacto Esperado` e/ou `Notas da Discussão`), registrando a data no formato `DD-MM-YYYY`.
   - Conferir se alguma nova sigla foi introduzida e, em caso afirmativo, atualizar `project_docs/glossario.md` em ordem alfabética.
2. **Propostas aprovadas do bloco `✨ Me Surpreenda!!`:**
   - **Se o usuário escolher "Incorporar":** integrar na própria seção da `IDEIA-XXX` em `project_docs/novas_ideias/registro_ideias.md` (com data `DD-MM-YYYY`).
   - **Se o usuário escolher "Desdobrar":** criar uma nova `IDEIA-YYY` ligada à original seguindo integralmente a **Fase 1** da skill `ciclo-vida-recursos` (`npm run proximo-id -- --tipo ideia`, tabela do roadmap + entrada detalhada em `registro_ideias.md`, atualização de `checklist_master.md` e `glossario.md` se houver novas siglas).
3. **Se houver ideia recém-discutida ainda não registrada:** registrar seguindo a Fase 1 de `ciclo-vida-recursos` já incorporando os itens aprovados.
