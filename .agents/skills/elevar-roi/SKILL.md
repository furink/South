---
name: elevar-roi
description: >
  Analisa uma ou mais ideias (IDEIA-XXX) em registro_ideias.md ou recém-discutidas
  no chat para elevar o ROI (Valor / Esforço) antes do planejamento ou promoção.
  Identifica Quick Wins, simplificações/reaproveitamento técnico, sinergias entre
  múltiplas ideias e propostas fora da caixa no bloco obrigatório "✨ Me Surpreenda!!".
  Acionada via /elevar-roi ou por pedidos naturais para refinar ou potencializar ideias.
---

# Skill: Elevação de ROI de Ideias (`/elevar-roi`)

Esta skill conduz uma análise crítica e estruturada sobre ideias candidatas do projeto **{{projectName}}**, buscando maximizar a relação **Valor / Esforço** (`ROI`) antes que o item seja alocado em pacote ou promovido a recurso em desenvolvimento.

- **Fonte do ciclo de vida:** skill `ciclo-vida-recursos` (Fase 1 para cadastro de novas ideias desdobradas).
- **Legenda de status e formatos:** `{{docsDir}}/convencoes.md`.
- **Trava de segurança:** esta skill **nunca** edita `{{docsDir}}/novas_ideias/registro_ideias.md` sem confirmação explícita do usuário.

---

## Personas e Observabilidade

A análise combina quatro perspectivas complementares do escritório virtual:

- **`AGT-003 Helena Spec`:** proposta de valor, impacto no produto, aderência aos fluxos de negócio e prevenção de *scope creep*.
- **`AGT-004 Marcus Arch`:** reaproveitamento de serviços, contratos, esquema de dados e redução do esforço técnico na stack ativa (`{{stack.nome}}`).
- **`AGT-005 Maya Design`:** percepção de valor na interface do usuário (`UI`), ergonomia, feedback visual e blindagem de termos técnicos.
- **`AGT-006 Nora Nexus`:** condução consultiva da sessão na Sala de Reunião com projeção holográfica.

**Observabilidade obrigatória:**
- Ao iniciar a análise, acione a `AGT-006 Nora Nexus`:
  ```bash
  {{cmd:status}} -- --id AGT-006 --status holograma --local mesa_reuniao --tarefa "Elevação de ROI"
  ```
- Ao finalizar a apresentação e/ou a persistência confirmada, libere os agentes imediatamente para `ocioso`:
  ```bash
  {{cmd:status}} -- --liberar
  ```

---

## Modos de Entrada

A skill opera em três modos:

1. **Ideia única:** `/elevar-roi IDEIA-XXX`
2. **Múltiplas ideias (análise combinada e sinergias):** `/elevar-roi IDEIA-XXX IDEIA-YYY [...]`
3. **Contexto imediato:** `/elevar-roi` sem identificador explícito (ou pedido em linguagem natural) — utiliza a ideia recém-discutida no chat ou, caso não haja discussão ativa, consulta a última ideia registrada na tabela do roadmap.

---

## Passo 1 — Leitura Enxuta (Zero Bloat)

Para preservar a janela de contexto e garantir ancoragem em peças reais do repositório:

1. **Nunca** leia `{{docsDir}}/novas_ideias/registro_ideias.md` ou os arquivos de `{{docsDir}}/novas_ideias/arquivo/` por inteiro.
2. Localize a seção exata de cada ideia solicitada por busca direcionada:
   ```bash
   grep -rn "^### IDEIA-nnn" {{docsDir}}/novas_ideias
   ```
   Leia apenas o intervalo de linhas correspondente a cada ideia encontrada. Caso o usuário não tenha informado ID e não exista rascunho ativo no chat, leia somente as últimas linhas da tabela do roadmap para identificar a ideia mais recente.
3. Consulte `.agents/codebase_map.md` (ou trechos pontuais de `src/` quando necessário) para ancorar todas as recomendações em módulos, componentes, serviços e contratos realmente existentes na stack `{{stack.nome}}`.

---

## Passo 2 — Análise nos 4 Eixos de ROI (`Valor / Esforço`)

Avalie cada ideia (e o conjunto, quando houver 2 ou mais) sob quatro eixos obrigatórios:

### 1. ↑ Valor (Quick Wins)
Incrementos pequenos dentro do mesmo fluxo que entregam alta percepção de valor com baixo custo adicional:
- Atalhos de teclado, filtros rápidos ou pré-preenchimentos inteligentes.
- Persistência de preferências/estado local para evitar retrabalho repetitivo.
- Feedback visual imediato, microinterações úteis e tratamento elegante de estados vazios ou de erro.
- Cobertura de casos de borda críticos que evitam frustração no uso diário.
- Integração natural com recursos já implementados no projeto.

### 2. ↓ Esforço (Simplificação e Reaproveitamento)
Reduções objetivas de custo de implementação e manutenção:
- Reuso de componentes de `UI`, serviços, hooks, utilitários ou contratos já existentes (citando os caminhos reais do mapa de código).
- Eliminação de abstrações prematuras ou dependências desnecessárias.
- Fatiamento estratégico em entrega mínima viável (`v1` enxuta de alto retorno) e evoluções opcionais (`v2`), prevenindo *scope creep*.

### 3. ⚡ Sinergias (obrigatório quando houver 2+ ideias)
Quando duas ou mais ideias forem analisadas em conjunto, identifique explicitamente:
- Componentes, contratos, migrações ou padrões de `UX` compartilhados.
- Ordem ótima de implementação (qual ideia destrava ou barateia a seguinte).
- Oportunidades de fusão ou redivisão de escopo para evitar retrabalho.

### 4. ✨ Me Surpreenda!! (Bloco obrigatório)
Proposta fora da caixa com potencial de diferenciar significativamente a experiência do usuário:
- Apresentar **1 a 2 propostas (máximo de 2)** que o usuário provavelmente não considerou.
- **Trava de realidade ("uau realizável"):** cada proposta deve ser 100% executável dentro da stack (`{{stack.nome}}`) e da arquitetura reais do projeto, sem dependências externas mirabolantes nem reescritas estruturais desproporcionais.
- Manter este bloco visualmente separado da tabela de Quick Wins e simplificações para permitir decisão independente por parte do usuário.

---

## Passo 3 — Apresentação Estruturada

Apresente o resultado de forma objetiva, respeitando a estrutura abaixo:

### Tabela Ranqueada por ROI

Ordene os itens do maior para o menor ROI estimado (`Valor / Esforço`):

| # | Ideia | Tipo | Sugestão | Esforço | Impacto |
|---|---|---|---|---|---|
| 1 | `IDEIA-XXX` | `↑ Valor` / `↓ Esforço` / `⚡ Sinergia` | Descrição objetiva ancorada em peça real do projeto | Baixo / Médio / Alto | Alto / Médio / Baixo |

### ✨ Me Surpreenda!!

Para cada proposta (1 ou 2, no máximo):
- **Título curto e claro** (`IDEIA-XXX` de origem)
- **O que é:** conceito objetivo e benefício concreto na experiência do usuário.
- **Por que é realizável agora:** peças reais da arquitetura (`{{stack.nome}}`) reutilizadas e estimativa honesta de esforço.
- **Caminho sugerido:** incorporar na própria `IDEIA-XXX` ou desdobrar em nova `IDEIA-YYY`.

### Encerramento com Decisão Explícita

Finalize sempre com uma pergunta direta ao usuário indicando:
1. Quais itens da tabela (`#1`, `#2`, ...) deseja aprovar para incorporar nas respectivas ideias.
2. Para cada item do bloco **✨ Me Surpreenda!!**, se deseja **descartar**, **incorporar** na própria `IDEIA-XXX` ou **desdobrar** em uma nova `IDEIA-YYY` vinculada à original.

---

## Passo 4 — Persistência (Somente Após Confirmação Explícita)

É estritamente proibido alterar arquivos de documentação antes de uma resposta afirmativa explícita do usuário na mesma sessão.

Após a confirmação:

1. **Itens aprovados da tabela:**
   - Localize a seção detalhada da `IDEIA-XXX` correspondente em `{{docsDir}}/novas_ideias/registro_ideias.md`.
   - Incorpore as melhorias aprovadas (ex.: em **Notas da Discussão** ou subseção de refinamento), registrando a data no formato `DD-MM-YYYY`.
   - Caso alguma melhoria introduza sigla ou termo técnico novo, atualize `{{docsDir}}/glossario.md` em ordem alfabética.
2. **Propostas aprovadas de ✨ Me Surpreenda!!:**
   - **Se o usuário escolher incorporar:** adicione a proposta à seção da própria `IDEIA-XXX` com a data `DD-MM-YYYY` e registre o ajuste de escopo/impacto.
   - **Se o usuário escolher desdobrar em nova ideia:** siga integralmente a **Fase 1** da skill `ciclo-vida-recursos` para registrar uma nova `IDEIA-YYY` com referência explícita à `IDEIA-XXX` original (incluindo obtenção de ID sequencial, inclusão no roadmap, atualização de `{{docsDir}}/checklist_master.md` e `{{docsDir}}/glossario.md` se aplicável).
<!-- @if integrations.trello -->
3. **Sincronização com o Trello:**
   - Sempre que houver nova `IDEIA-YYY` desdobrada ou alteração relevante de escopo em ideia já publicada, acione a skill `sincronizar-trello` ao final da persistência.
<!-- @endif -->
4. **Liberação de observabilidade:**
   - Execute `{{cmd:status}} -- --liberar` para retornar os agentes ao estado `ocioso`.
