---
name: ler-inbox
description: >
  Lê e processa as demandas pendentes enfileiradas pela Central de Operações do
  Escritório Virtual em `.agents/inbox.json`, atualizando o status de cada item
  durante a execução e marcando como concluída após finalizar. Acionada quando o
  usuário usa `/ler-inbox` ou pede para verificar/executar a fila da Inbox.
---

# Ler e Processar Inbox do Escritório Virtual

Consome demandas, rascunhos de ideias e defeitos registrados na fila local `.agents/inbox.json` através da Central de Operações do Escritório Virtual (http://localhost:3333).

---

## Passos de Execução

1. **Ler a fila atual:** verifique se `.agents/inbox.json` existe; caso não exista ou `itens` esteja vazio, informe que não há demandas pendentes.
2. **Filtrar pendências:** selecione os itens com `status: "pendente"` (ou `"em_execucao"`), preservando ordem cronológica ou agrupamento informado pelo usuário.
3. **Sinalizar início na Inbox e no Escritório:**
   - Atualize `status` do item em processamento para `"em_execucao"` (via edição atômica de `.agents/inbox.json` ou `PATCH http://127.0.0.1:3333/api/inbox` quando o servidor estiver ativo).
   - Ative visualmente a persona sugerida em `personaSugerida` usando `{{cmd:status}}`.
4. **Executar cada demanda conforme seu `tipo`:**
   - `demanda`: execute a tarefa solicitada seguindo as regras padrão do repositório (pesquisa, codificação, testes, auditoria ou documentação).
<!-- @if profile=enterprise -->
   - `ideia`: conduza o registro ou refinamento via skill `/ciclo-vida-recursos` (Fase 1), respeitando todas as validações e confirmações antes de alterar `registro_ideias.md`.
   - `bug`: conduza o registro formal via skill `/ciclo-vida-recursos` (Fase 4 — `BUG-XXX`).
<!-- @else -->
   - `ideia`: conduza o registro ou refinamento da entrega em `{{lifecycle.docsDir}}/` via skill `/ciclo-vida-recursos`.
   - `bug`: conduza o registro formal da correção em `{{lifecycle.docsDir}}/` (`Tipo: correcao`) via skill `/ciclo-vida-recursos`.
<!-- @endif -->
5. **Concluir o item na Inbox:**
   - Após concluir (ou mediante aprovação quando aplicável), atualize `status` do item para `"concluida"` e registre `atualizado_em` (ISO 8601).
   - Ao finalizar todo o lote, libere os colaboradores para o estado ocioso com `{{cmd:status}} -- --liberar`.


---

## Modo Autônomo (Inbox Runner Loop — Onda 3)

Para consumir a fila em lote com **contexto sempre fresco** (5%–25%), use o orquestrador Nível 0:

```bash
{{cmd:ralph}} -- --dry-run            # lista o que seria processado
{{cmd:ralph}} -- --max-items 3        # executa até 3 itens, uma sessão limpa por item
{{cmd:ralph}} -- --runner assisted    # prepara .agents/ralph_prompt.md + handoff.json e para
```

- Ciclo por item: `Safe-Point → sessão limpa do agente (config agentRunner) → harness:loop → concluida`.
- Falha: rollback ao Safe-Point e nova tentativa (máx. 3, `--max-retries`); o histórico de falhas fica em `.agents/handoff.json` (`failed_attempts`) e é injetado no prompt seguinte.
- Circuit breaker: item com `requer_humano: true` (ou homologação `🧪 Em Testes`) vira `aguardando_humano`; esgotadas as tentativas vira `bloqueada` e o loop encerra (exit 8; pausa humana = exit 7).
- Bloqueado em `main`/`master` (Protected Branch Lock). Nunca faz push nem conclui recurso sem homologação.
- Acompanhe no widget de saúde do Escritório (`http://localhost:3333`). Janela dedicada: `{{cmd:escritorio}} -- start --app`.
