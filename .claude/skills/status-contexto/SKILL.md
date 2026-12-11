---
name: status-contexto
description: >
  Retorna o status atual estimado do consumo da janela de contexto do agente.
  Acionada quando o usuário usa o comando /status-contexto ou pergunta
  sobre o consumo, tokens utilizados ou percentual restante da janela de contexto.
  Aliases (somente Antigravity e linguagem natural): /contexto.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/status-contexto/SKILL.md — NÃO EDITAR. Edite a fonte e execute: node .agents/bin/nexus.mjs sync -->

# Skill: Status da Janela de Contexto

Esta skill fornece ao usuário o status do consumo da janela de contexto da sessão corrente em um formato padronizado e objetivo.

## Quando Utilizar
- Quando o usuário executar o comando `/status-contexto` (alias `/contexto`, somente Antigravity e linguagem natural).
- Quando o usuário perguntar pelo percentual ou volume de tokens utilizados na sessão.
- Quando o agente for alertar proativamente sobre o consumo de contexto conforme a regra `.agents/rules/alerta_janela_contexto.md`.

## Relação com o Alerta Proativo

O bloco definido em "Modelo de Resposta Obrigatório" é o **núcleo** do status de contexto e a fonte única do formato dos números. Quando chamada pelo usuário, a skill responde apenas com esse bloco. O **alerta proativo** o envolve com o cabeçalho ⚠️ e a recomendação, nos momentos definidos pela regra `.agents/rules/alerta_janela_contexto.md` (ao cruzar 30%, 50% e 70% de consumo).

## Modelo de Resposta Obrigatório

A resposta **deve seguir estritamente o formato abaixo**, calculando/estimando os valores reais da sessão:

```markdown
Consumo atual estimado: ~[MIN]% a [MAX]% da janela de contexto.

Tokens utilizados: ~[TOKENS_MIN] a [TOKENS_MAX] tokens (incluindo instruções do sistema, regras, skills e histórico de leituras/edições da sessão).
Capacidade total: [CAPACIDADE] tokens (janela de contexto do modelo em uso).
Espaço livre restante: ~[LIVRE_MIN]% a [LIVRE_MAX]%.
```

## Diretrizes de Estimativa
- **Capacidade Total (`[CAPACIDADE]`):** tamanho da janela de contexto do modelo em uso na plataforma corrente (Antigravity, Claude Code ou Cursor). Use o valor informado pela plataforma ou pelo modelo; se não for conhecido, declare a capacidade estimada adotada.
- **Medição nativa:** quando a plataforma oferecer medição real (ex.: comando `/context` no Claude Code), prefira os valores medidos às estimativas.
- **Base Inicial:** ~25.000 a 35.000 tokens (System prompt, declarações de ferramentas, regras e skills carregadas).
- **Histórico e Execução:** Acrescentar o volume correspondente às mensagens de usuário, respostas, arquivos lidos/escritos e outputs de comandos executados na sessão.

---

## Exemplo de Uso

> **Comando do Usuário:**
> `/status-contexto` — ou — "quanto da janela de contexto já foi consumido?"

## Saída Esperada

> ```
> Consumo atual estimado: ~12% a 15% da janela de contexto.
>
> Tokens utilizados: ~125.000 a 157.000 tokens (incluindo instruções do sistema, regras, skills e histórico de leituras/edições da sessão).
> Capacidade total: 1.048.576 tokens (janela de contexto do modelo em uso).
> Espaço livre restante: ~85% a 88%.
> ```
