---
name: atualiza-repositorio
description: >
  Identifica e realiza o push de todas as branches locais com commits pendentes (ahead)
  e envia todas as tags locais para o repositório remoto. Acionada quando o usuário
  usa o comando /atualiza-repositorio ou pede para atualizar o repositório remoto / fazer push de tudo.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/atualiza-repositorio/SKILL.md — NÃO EDITAR. Edite a fonte e execute: npm run sync:harness -->

# Atualiza Repositório (Push de Branches e Tags)

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — ao iniciar, acione `npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Sincronização de branches e tags (push)"`; ao concluir, libere via `npm run agt:status -- --liberar-id AGT-007`.

Automatiza a verificação e o envio de todas as branches locais que possuam commits à frente do remoto (`ahead`), além de publicar todas as tags locais no repositório remoto (`origin`).

---

## Passos de Execução

Execute os passos abaixo, **em ordem, sem pular etapas**:

### Passo 1 — Identificar a Branch Atual e Estado de Trabalho

0. **Antes** dos comandos Git, acione `AGT-007` (`Dante Scout`) no escritório virtual:
   ```bash
   npm run agt:status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Sincronização de branches e tags (push)" --progresso "Verificando branch atual e estado de trabalho"
   ```
1. Guarde o nome da branch atualmente ativa:
   ```bash
   git rev-parse --abbrev-ref HEAD
   ```
2. Verifique se o working tree está limpo:
   ```bash
   git status --short
   ```
   *Caso haja alterações não commitadas ou em conflito, alerte o usuário antes de prosseguir.*

### Passo 2 — Atualizar Metadados Remotos (Fetch)

Execute um fetch com prune para garantir que as referências remotas estejam sincronizadas:
```bash
git fetch --prune
```

### Passo 3 — Mapear Branches com Pendências de Push

Identifique todas as branches locais e filtre aquelas que estão com commits pendentes de envio para o `origin` (ou que ainda não possuem upstream configurado no remoto):

```bash
git for-each-ref --format="%(refname:short) %(upstream:track)" refs/heads/
```

- Separe as branches encontradas em duas listas:
  1. **Branches com upstream configurado e commits pendentes (`[ahead`)**;
  2. **Branches locais sem rastreamento remoto (`upstream`)** — **nunca** publique nem execute `git push -u` automaticamente nessas branches sem confirmação explícita do usuário.
- Caso nenhuma branch local possua commits pendentes, registre que as branches estão atualizadas.

### Passo 4 — Executar o Push das Branches com Pendências

1. **Para branches que já possuem upstream configurado (`[ahead`):**
   ```bash
   git push origin <nome-da-branch>
   ```
2. **Para branches locais sem upstream configurado:**
   - **Apenas liste** as branches sem rastreamento remoto ao usuário e pergunte via seleção de opções nativa da plataforma (**Antigravity:** ferramenta `ask_question`; **Claude Code:** ferramenta `AskUserQuestion`; **Cursor:** lista numerada no chat):
     - `(Recomendado) Não publicar branches sem upstream`
     - `Publicar todas as branches sem upstream`
     - `Escolher quais branches publicar`
   - Só execute `git push -u origin <nome-da-branch>` após escolha explícita e afirmativa do usuário na sessão.

### Passo 5 — Enviar Tags Locais

Envie todas as tags locais para o repositório remoto:
```bash
git push origin --tags
```

### Passo 6 — Garantir Restauração da Branch Original

Caso tenha ocorrido qualquer alternância de branch durante a verificação, garanta que o checkout esteja na branch inicial obtida no Passo 1:
```bash
git checkout <branch-original>
```

### Passo 7 — Exibir Resumo Executivo

Apresente um resumo claro e conciso contendo:
- **Branches enviadas:** Lista das branches que foram sincronizadas com o remoto e quantidade de commits/hashes.
- **Tags sincronizadas:** Status do envio das tags locais (`git push origin --tags`).
- **Branch ativa:** Confirmação da branch atual.

**Obrigatório ao concluir (inclusive em caso de erro ou cancelamento):** libere `AGT-007` (`Dante Scout`) para a área de lazer:
```bash
npm run agt:status -- --liberar-id AGT-007 --mensagem "Sincronização de branches e tags concluída por Dante Scout."
```

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/atualiza-repositorio` — ou — "faça o push de todas as branches e tags"

## Saída Esperada

> ```markdown
> ### Repositório Remoto Atualizado com Sucesso 🚀
> 
> - **Branches Sincronizadas:**
>   - `dev` -> `origin/dev` (3 commits enviados)
>   - `main` -> `origin/main` (atualizada com merge)
> - **Tags:** Todas as tags locais sincronizadas com `origin` (`git push origin --tags`).
> - **Branch Ativa:** `dev`
> ```
