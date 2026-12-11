# Regra: Monitoramento e Alerta da Janela de Contexto

## Objetivo
Garantir que o usuário seja alertado tempestivamente sobre a saturação da janela de contexto da sessão corrente, evitando perda de qualidade de raciocínio ou truncamento inadvertido.

## Limites de Alerta
- O agente **deve emitir um alerta proativo** ao final da resposta em que estimar que o consumo acumulado da janela de contexto **cruzou** um dos limites abaixo, calculados sobre a capacidade da janela do modelo em uso:
  - **30%** de consumo (menos de 70% livre);
  - **50%** de consumo (menos de 50% livre);
  - **70%** de consumo (menos de 30% livre).
- O alerta é emitido **uma vez por limite cruzado**, e não em toda resposta. Se mais de um limite for cruzado na mesma resposta, emitir um único alerta referente ao maior limite atingido.
- Fora desses momentos, o status pode ser consultado a qualquer tempo pela skill `status-contexto`.
- A capacidade varia por plataforma e modelo (Antigravity, Claude Code, Cursor). Use a capacidade informada pela plataforma; se não for conhecida, informe a estimativa adotada.

## Composição do Alerta
**Alerta = cabeçalho ⚠️ + bloco de status da skill `status-contexto` + recomendação.**

- **Cabeçalho:** `⚠️ **Aviso de Consumo de Contexto:**`, indicando o limite cruzado (30%, 50% ou 70%).
- **Bloco de status:** o modelo de resposta obrigatório da skill `status-contexto` (fonte única do núcleo de números: consumo, tokens, capacidade e espaço livre), sem alterações.
- **Recomendação:** sugestão de iniciar uma nova sessão ou resumir o histórico.

O alerta é um bloco obrigatório: não é abreviado pelo estilo de comunicação concisa definido no `.agents/AGENTS.md`.

## Formato do Alerta
O alerta deve ser inserido no final da resposta, no formato abaixo:

```markdown
> ⚠️ **Aviso de Consumo de Contexto:** limite de [LIMITE]% de consumo cruzado.
> 
> Consumo atual estimado: ~[MIN]% a [MAX]% da janela de contexto.
> 
> Tokens utilizados: ~[TOKENS_MIN] a [TOKENS_MAX] tokens (incluindo instruções do sistema, regras, skills e histórico de leituras/edições da sessão).
> Capacidade total: [CAPACIDADE] tokens (janela de contexto do modelo em uso).
> Espaço livre restante: ~[LIVRE_MIN]% a [LIVRE_MAX]%.
> 
> *Recomendação:* Considere iniciar uma nova sessão ou resumir o histórico para manter a precisão e desempenho das respostas.
```
