---
name: commit-completo
description: >
  Fluxo completo de commit: faz stage dos arquivos, gera a descrição
  executiva para o cliente usando a skill descricao-commit, solicita
  confirmação do usuário e executa o commit. Com `+ push`, dispensa a
  confirmação e executa commit e push direto. Acionada quando o usuário
  usa o comando /commit-completo ou pede para commitar com descrição
  para o cliente. Sempre que este comando for acionado, o agente deve
  operar com baixo esforço de raciocínio, quando a plataforma permitir.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/commit-completo/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Commit Completo

Executa o fluxo completo de stage → descrição → confirmação → commit.

> ⚡ **Modo de Operação:** Sempre que este comando for acionado, o agente deve operar com **baixo esforço de raciocínio** (raciocínio rápido; "modo low" no Antigravity, effort baixo ou modelo rápido no Claude Code/Cursor, quando a plataforma permitir), priorizando a execução ágil e direta dos passos operacionais.

**Pré-requisito:** Este comando utiliza a skill `descricao-commit` para gerar a descrição executiva. Leia as instruções em `.agents/skills/descricao-commit/SKILL.md` antes de executar o passo 2.

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — Bancada 6 (`mesa_trabalho_6`), `status: versionando`.
> - Ao iniciar o Passo 1, acione Dante Scout imediatamente:
>   `npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Commit Completo" --progresso "Preparando stage e analisando diff"`
> - No modo normal, ao apresentar a mensagem no Passo 3, atualize o progresso para `"Aguardando confirmação do commit pelo usuário"` e **NÃO libere `AGT-007` para `ocioso`** enquanto aguarda o "sim" do usuário. No modo `+ push`, não há pausa de confirmação: siga direto até o push (Passo 5) e só libere Dante na confirmação final (Passo 6) ou em caso de cancelamento/aborte.
> - Somente após o Passo 6 (commit criado — e push concluído ou falhado, no modo `+ push`) ou em caso de cancelamento/aborte, libere Dante via `npm run agt:status -- --liberar-id AGT-007`.

---

Execute os passos abaixo, **em ordem, sem pular etapas**:

**Modo `+ push`:** vale somente quando o usuário escrever `+ push` na mensagem que aciona este comando (ex.: `/commit-completo + push`). Nesse modo, a mensagem de commit gerada já está aceita: siga até o fim, com commit e push, sem pedir confirmação. Qualquer regra dura de bloqueio já existente no comando continua valendo e aborta tudo, inclusive o push. O `+ push` vale só para aquela execução e **não faz parte da descrição do commit** (descarte o modificador ao extrair a descrição da OS).

## Passo 1 — Stage dos arquivos

- **Antes** dos comandos Git, acione `AGT-007` (`Dante Scout`) no escritório virtual:
  ```bash
  npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Commit Completo" --progresso "Preparando stage e analisando diff"
  ```
- Rode `git status` para ver o que está modificado.
- Rode `git add -A` (ou, se o usuário tiver indicado arquivos específicos na mensagem, use `git add <arquivos>`).

## Passo 2 — Gerar a descrição do commit

- Siga **exatamente** as instruções da skill `descricao-commit` (arquivo `.agents/skills/descricao-commit/SKILL.md`) para gerar a descrição executiva com base no `git diff --cached` atual.
- A descrição da OS é o texto que o usuário forneceu junto com o comando (remova/ignore o modificador `+ push`, quando presente, ao extrair a descrição da OS).
- **Não invente informação que não esteja no diff.**

## Passo 3 — Confirmação obrigatória (exceto no modo `+ push`)

- **No modo `+ push`:** mostre ao usuário a mensagem de commit completa (título + corpo) gerada no passo anterior, **não pergunte nada** e siga direto para o Passo 4.
- **No modo normal (sem `+ push`):**
  - Atualize `AGT-007` para aguardar confirmação e **mantenha-o ativo na bancada** (não executar `--liberar` nesta pausa):
    ```bash
    npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Commit Completo" --progresso "Aguardando confirmação do commit pelo usuário"
    ```
  - Mostre ao usuário a mensagem de commit completa (título + corpo) gerada no passo anterior.
  - Solicite a decisão via seleção de opções nativa da plataforma (**Antigravity:** ferramenta `ask_question` com a opção recomendada primeiro prefixada com `(Recomendado)`; **Claude Code:** ferramenta `AskUserQuestion`; **Cursor:** lista numerada no chat):
    - `(Recomendado) Commitar com esta mensagem` → seguir para o Passo 4 (apenas commit local).
    - `Commitar e fazer push` → executar o Passo 4 e também o Passo 5.
    - `Ajustar mensagem` → refazer o texto conforme orientação do usuário e perguntar novamente antes de prosseguir.
    - `Cancelar` → não executar commit e liberar Dante com `npm run agt:status -- --liberar-id AGT-007`.
  - **NÃO execute `git commit` até receber uma escolha explícita do usuário.**

## Passo 4 — Commit

- **Somente após confirmação (ou direto, no modo `+ push`)**, rode:
```bash
git commit -m "<título gerado>" -m "<corpo gerado>"
```

## Passo 5 — Push (modo `+ push` ou escolha "Commitar e fazer push")

- Só execute se o commit do Passo 4 foi criado com sucesso.
- **Antes** do `git push`, atualize `AGT-007`:
  ```bash
  npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Commit Completo" --progresso "Enviando commit para o repositório remoto"
  ```
- Envie apenas a branch atual com `git push`; se ela não tiver upstream configurado, use `git push -u origin <branch atual>`.
- **Nunca** use `--force`, nem faça `pull`, `merge` ou `rebase` por conta própria.
- Se o push for rejeitado, pare imediatamente, mostre o erro do Git, avise que o commit ficou apenas no repositório local e siga para o Passo 6 apenas para liberar `AGT-007`.

## Passo 6 — Confirmação final

- Rode `git log -1 --stat` e mostre o resumo do commit criado ao usuário.
- No modo `+ push`, informe também o remoto e a branch enviados (ou que o push falhou e o commit permaneceu apenas no repositório local).
- **Obrigatório em ambos os modos (normal e `+ push`, inclusive em caso de falha no push):** libere Dante Scout para a área de lazer:
  ```bash
  npm run agt:status -- --liberar-id AGT-007 --mensagem "Commit concluído por Dante Scout."
  ```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/commit-completo Ajuste no cálculo de horas extras do módulo de ponto`

## Saída Esperada

> ```
> TÍTULO: Ajuste no cálculo de horas extras
>
> RESUMO:
> - Corrigido o cálculo que não considerava intervalos entre jornadas
> - Atualizada a regra de arredondamento para 15 minutos
>
> IMPACTO / BENEFÍCIO:
> - Relatórios de horas extras agora refletem os valores corretos
>
> OBSERVAÇÕES:
> - O ajuste vale para lançamentos a partir da data de atualização
>
> ---
> Posso commitar com essa mensagem?
> ```
