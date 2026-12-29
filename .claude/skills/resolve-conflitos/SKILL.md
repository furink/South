---
name: resolve-conflitos
description: >
  Auxilia na resolução passo a passo de conflitos de merge no Git de forma segura e controlada,
  dividida em levantamento, resolução arquivo a arquivo com confirmação e encerramento.
  Acionada quando o usuário usa o comando /resolve-conflitos ou pede ajuda para resolver conflitos de merge/Git.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/resolve-conflitos/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Resolução de Conflitos de Merge

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — ao iniciar, acione `npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Resolução de conflitos de merge Git"`; libere via `npm run agt:status -- --liberar-id AGT-007` ao finalizar a Fase 3.

Ajude o usuário a resolver conflitos de merge seguindo um processo em etapas. Não pule etapas nem tente resolver tudo de uma vez. Toda confirmação mencionada abaixo é a confirmação explícita do usuário, conforme definida no `.agents/AGENTS.md`.

## Fase 1 — Levantamento

0. **Antes** dos comandos Git, acione `AGT-007` (`Dante Scout`) no escritório virtual:
   ```bash
   npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Resolução de conflitos de merge Git" --progresso "Levantando arquivos em conflito"
   ```
1. Rode `git status` e `git diff --name-only --diff-filter=U` para identificar todos os arquivos em conflito.
2. Para cada arquivo, abra e liste:
   - O trecho em conflito (marcadores `<<<<<<<`, `=======`, `>>>>>>>`)
   - Uma explicação do que cada lado (branch atual vs. branch de origem do merge) está tentando fazer
   - Por que o conflito ocorreu (ex: mesma linha alterada, lógica divergente, refatoração x feature nova)
3. Apresente essa lista completa e **pare**. Não inicie a resolução ainda — aguarde a confirmação do usuário para prosseguir.

## Fase 2 — Resolução arquivo a arquivo

Depois da confirmação do usuário, processe os arquivos em conflito **um de cada vez**, nesta ordem:

Para cada arquivo:
1. **Por que o conflito aconteceu** — explicação objetiva do motivo técnico.
2. **Ação de resolução proposta** — o que você pretende manter, remover ou mesclar, e por quê. Se houver mais de uma abordagem razoável, apresente as opções antes de aplicar.
3. Aplique a resolução no arquivo (remova os marcadores de conflito).
4. Rode um `git diff` do arquivo resolvido para o usuário revisar.
5. Aguarde a confirmação explícita do usuário de que a resolução deste arquivo está correta.
6. Após a confirmação do usuário, execute `git add <arquivo>` para stagear apenas este arquivo.
7. Confirme o stage com `git status` (o arquivo deve aparecer em "Changes to be committed") e só então avance para o próximo arquivo.

## Regras gerais
- Nunca resolva mais de um arquivo por vez sem confirmação.
- Só execute `git add` de um arquivo **depois** que o usuário confirmar que a resolução dele está correta. Nunca faça o stage antes da confirmação do usuário, e nunca faça o stage de mais de um arquivo por vez.
- Se um conflito envolver lógica de negócio ambígua (não só formatação/import), sinalize isso claramente e peça a decisão do usuário em vez de escolher sozinho.
- **NUNCA execute `git commit` por conta própria, em nenhuma etapa.** O commit só acontece se o usuário autorizar explicitamente ao final do processo.

## Fase 3 — Encerramento

Após todos os arquivos em conflito terem sido resolvidos e stageados:

1. Rode `git diff --check` para confirmar que não sobrou nenhum marcador de conflito (`<<<<<<<`, `=======`, `>>>>>>>`) em nenhum arquivo.
2. Rode `git status` e mostre ao usuário o resumo de todos os arquivos já stageados.
3. Apresente um resumo geral do merge: quais arquivos foram alterados e a lógica de resolução aplicada em cada um.
4. **Pergunte explicitamente ao usuário se ele quer que o commit seja feito agora.** Não assuma uma resposta positiva nem prossiga automaticamente.
5. Se o usuário confirmar, pergunte também se ele prefere informar a mensagem de commit ou se o agente deve sugerir uma — só então execute `git commit`.
6. Se o usuário não quiser commitar agora, encerre o fluxo e deixe as mudanças apenas stageadas, aguardando a ação manual do usuário.
7. **Obrigatório ao concluir (com ou sem commit, ou em caso de cancelamento/erro):** libere `AGT-007` (`Dante Scout`) para a área de lazer:
   ```bash
   npm run agt:status -- --liberar-id AGT-007 --mensagem "Resolução de conflitos concluída por Dante Scout."
   ```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/resolve-conflitos` — ou — "me ajude a resolver os conflitos desse merge"

## Saída Esperada (Fase 1)

> ```
> ### 📋 Conflitos Identificados (3 arquivos)
>
> **1. modules/dashboard/view (template/componente de tela)**
> - Trecho: linhas 45-52
> - Branch atual (`develop`): Adicionou bloco de filtro
> - Branch de origem (`feature/widget-timer`): Alterou layout do cabeçalho
> - Motivo: Mesma região do template/componente modificada por ambas as branches
>
> **2. services/persistence/queries (camada de dados)**
> - Trecho: linhas 120-128
> - Branch atual: Nova consulta para filtro
> - Branch de origem: Nova estrutura de persistência para timer
> - Motivo: Ambas adicionaram código no mesmo bloco de inicialização
>
> **3. assets/styles/dashboard (folha de estilos)**
> - Trecho: linhas 33-38
> - Motivo: Conflito de formatação/estilos na mesma classe
>
> Posso iniciar a resolução arquivo a arquivo?
> ```
