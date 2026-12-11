---
name: commit-completo
description: >
  Fluxo completo de commit: faz stage dos arquivos, gera a descrição
  executiva para o cliente usando a skill descricao-commit, solicita
  confirmação do usuário e executa o commit. Acionada quando o usuário
  usa o comando /commit-completo ou pede para commitar com descrição
  para o cliente. Sempre que este comando for acionado, o agente deve
  operar com baixo esforço de raciocínio, quando a plataforma permitir.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/commit-completo/SKILL.md — NÃO EDITAR. Edite a fonte e execute: node .agents/bin/nexus.mjs sync -->

# Commit Completo

Executa o fluxo completo de stage → descrição → confirmação → commit.

> ⚡ **Modo de Operação:** Sempre que este comando for acionado, o agente deve operar com **baixo esforço de raciocínio** (raciocínio rápido; "modo low" no Antigravity, effort baixo ou modelo rápido no Claude Code/Cursor, quando a plataforma permitir), priorizando a execução ágil e direta dos passos operacionais.

**Pré-requisito:** Este comando utiliza a skill `descricao-commit` para gerar a descrição executiva. Leia as instruções em `.agents/skills/descricao-commit/SKILL.md` antes de executar o passo 2.

> 🔎 **Persona Líder no Escritório Virtual (`GruppeNexus`):** **Dante Scout (`AGT-007`)** — Bancada 6 (`mesa_trabalho_6`), `status: versionando`.
> - Ao iniciar o Passo 1, acione Dante Scout imediatamente:
>   `node .agents/bin/nexus.mjs status -- --id AGT-007 --status versionando --local mesa_trabalho_6 --tarefa "Commit Completo" --progresso "Preparando stage e analisando diff"`
> - Ao apresentar a mensagem no Passo 3, atualize o progresso para `"Aguardando confirmação do commit pelo usuário"` e **NÃO libere `AGT-007` para `ocioso`** enquanto aguarda o "sim" do usuário.
> - Somente após o Passo 5 (commit criado) ou cancelamento explícito pelo usuário, libere Dante via `node .agents/bin/nexus.mjs status -- --liberar-id AGT-007`.

---

Execute os passos abaixo, **em ordem, sem pular etapas**:

## Passo 1 — Stage dos arquivos

- Acione `AGT-007` (`Dante Scout`) no escritório virtual em `status: versionando` na `mesa_trabalho_6`.
- Rode `git status` para ver o que está modificado.
- Rode `git add -A` (ou, se o usuário tiver indicado arquivos específicos na mensagem, use `git add <arquivos>`).

## Passo 2 — Gerar a descrição do commit

- Siga **exatamente** as instruções da skill `descricao-commit` (arquivo `.agents/skills/descricao-commit/SKILL.md`) para gerar a descrição executiva com base no `git diff --cached` atual.
- A descrição da OS é o texto que o usuário forneceu junto com o comando.
- **Não invente informação que não esteja no diff.**

## Passo 3 — Confirmação obrigatória

- Atualize `AGT-007` para `status: versionando` com `--progresso "Aguardando confirmação do commit pelo usuário"` e **mantenha-o ativo na bancada** (não executar `--liberar` nesta pausa).
- Mostre ao usuário a mensagem de commit completa (título + corpo) gerada no passo anterior.
- Pergunte explicitamente: **"Posso commitar com essa mensagem?"**
- **NÃO execute `git commit` até receber uma confirmação clara do usuário** (ex: "sim", "pode", "confirmado").
- Se o usuário pedir ajustes na mensagem, refaça o texto e pergunte novamente antes de prosseguir.
- Se o usuário cancelar o commit, libere Dante com `node .agents/bin/nexus.mjs status -- --liberar-id AGT-007`.

## Passo 4 — Commit

- **Somente após confirmação**, rode:
```bash
git commit -m "<título gerado>" -m "<corpo gerado>"
```

## Passo 5 — Confirmação final

- Rode `git log -1 --stat` e mostre o resumo do commit criado ao usuário.
- Libere Dante Scout para a área de lazer com `node .agents/bin/nexus.mjs status -- --liberar-id AGT-007 --mensagem "Commit concluído por Dante Scout."`.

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
