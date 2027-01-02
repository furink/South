---
tipo: plano
rec: REC-054
titulo: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)
criado: 2026-12-30
atualizado: 2026-12-30
---
# Plano de Desenvolvimento: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação funcional, requisitos e critérios de aceite | AGT-003 (Helena Spec) | ✅ | — |
| 2 | Criação do utilitário puro (`src/renderer/utils/connectionDetails.ts`) para normalização do grupo, conexões irmãs e valores copiáveis, com testes unitários em `tests/` | AGT-001 (Alex Builder) | ⬜ | Baixa |
| 3 | Implementação visual em `src/renderer/App.tsx` (selo do grupo, selo de ambiente, sessão ativa, seletor de conexões irmãs, cópia em 1 clique em `.south-detail-grid` e botão **Testar**) e estilos Clean/Dark em `src/renderer/styles/global.css` | AGT-001 / AGT-005 | ⬜ | Baixa |
| 4 | Validação técnica (`npm run lint`, `npm test`, `npm run build`), auditoria de regras estritas (`Tooltip`, tokens CSS, blindagem de UI) e transição para `🧪 Em Testes` | AGT-002 (Sofia Auditore) | ⬜ | Baixa |
| 5 | Execução do roteiro de testes e homologação pelo usuário | Usuário / Agente | ⬜ | — |

## Dependências Técnicas
- `useConnectionsStore` (`selectConnection`, `testConnection`, `connections`).
- `Tooltip` (`src/renderer/components/Tooltip.tsx`).
- Ícones `lucide-react` (`Folder`, `Copy`, `Check`, `Activity` ou `Wifi`).
- Clipboard API (`navigator.clipboard.writeText`) com fallback defensivo em ambientes sem permissão.
- Tokens CSS semânticos de `src/renderer/styles/` (incluindo tokens de ambiente de `REC-024`).

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Overflow horizontal em nomes extensos de grupo na tela principal ou na barra da sessão ativa | Médio | Aplicar `min-width: 0`, `max-width`, `text-overflow: ellipsis` e exibir o nome completo via componente oficial `Tooltip` |
| Quebra da simetria do grid de 4 cards em `.south-detail-grid` | Baixo | Posicionar o selo do grupo exclusivamente no cabeçalho `.south-detail-title` e na `.south-session-bar`, preservando os 4 cards originais |
| Falha no teste de conexão por falta de senha salva, VPN desconectada ou timeout | Médio | Reutilizar tratamento de erro existente e exibir mensagem inline clara em linguagem corporativa sem expor detalhes internos |
| Dificuldade de navegação por teclado no seletor de conexões irmãs e nos cards copiáveis | Médio | Usar `<button type="button">` semântico com foco visível, suporte a `Enter`/`Espaço` e fechamento por `Escape` |
| Falha silenciosa ao copiar metadado para a área de transferência | Baixo | Tratar rejeição da Clipboard API com fallback seguro e exibir feedback `Copiado` apenas em caso de sucesso confirmado |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-073` no **Lote 8** do pacote v3 ([2026-12-29_pacote_atualizacoes_v3.md](../../historico_harness/2026-12-29_pacote_atualizacoes_v3.md)).
- Possui sinergia direta com `IDEIA-074` (`REC-055`): ao alternar para uma conexão irmã via `selectConnection`, o menu lateral deverá expandir automaticamente o grupo caso esteja recolhido.
- **Restrições obrigatórias para a etapa de implementação:** sem `title=` nativo, sem `<select>` nativo, sem cores hardcoded e sem alterações em `src/main/`, `src/preload/` ou contratos IPC.

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_054_exibir_grupo_conexao_tela_principal.md](../../recursos_implementados/rec_054_exibir_grupo_conexao_tela_principal.md)
- **Ideia de Origem:** [IDEIA-073: Exibir o Grupo da Conexão na Tela Principal (Resumo da Conexão)](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-073)
- **Requisito Funcional:** [RF-059](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
