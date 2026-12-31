---
tipo: especificacao
rec: REC-057
titulo: Configuração do Estilo Padrão de Cópia na Grade de Resultados
ideia:
  - IDEIA-067
rf:
  - RF-062
status: concluido
criado: 2026-12-31
atualizado: 2026-12-31
---
# Especificação: Configuração do Estilo Padrão de Cópia na Grade de Resultados

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-067`  
> **Requisito Funcional:** `RF-062`

## Visão Geral
Permitir ao usuário escolher, na Página de Configurações ou diretamente no menu de contexto da Grade de Resultados, qual dos formatos já suportados por `gridCopy.ts` será aplicado ao pressionar `Ctrl+C`, com prévia em tempo real, opção de copiar célula única sempre em texto puro, atalho complementar `Ctrl+Shift+C` (com cabeçalho) e compatibilidade com backup/restauração de preferências (`REC-009`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-062 | Configuração do estilo padrão de cópia (`Ctrl+C`) na Grade de Resultados, com catálogo único, prévia ao vivo, toggle de célula única em texto puro, atalho `Ctrl+Shift+C` e promoção rápida no menu de contexto | Média |

## Requisitos Técnicos
- Catálogo único `GRID_COPY_FORMAT_OPTIONS` em `src/renderer/utils/gridCopy.ts` cobrindo `table`, `table-headers`, `in`, `csv`, `json`, `markdown`, `insert` e `tsv`, além de constantes de exemplo (2 linhas × 2 colunas) e função de prévia ao vivo `buildGridCopyPreview`.
- Persistência em `src/renderer/stores/useSettingsStore.ts` (`editor.defaultCopyFormat`, padrão `'table'`, e `editor.copySingleCellPlainText`, padrão `true`) com inclusão automática no backup/restauração (`REC-009`).
- Controles em `src/renderer/components/SettingsModal.tsx` usando exclusivamente `SearchableSelect`, `Tooltip` e mini-prévia monoespaçada em tempo real (2 linhas × 2 colunas), registrados em `src/renderer/utils/settingsSearch.ts`.
- Em `src/renderer/components/ResultsGrid.tsx`:
  - `Ctrl+C` aplica o formato padrão (preservando cópia nativa quando houver seleção livre de texto dentro de uma célula no modo Padrão).
  - `Ctrl+Shift+C` copia com cabeçalho (`table-headers`).
  - Fallback seguro com aviso discreto no toast quando `in` for acionado sobre múltiplas colunas.
  - Toast de confirmação informa o formato aplicado.
  - Menu de contexto exibe tag `Ctrl+C` ao lado do formato padrão e botão discreto de estrela (com `Tooltip`) à direita de cada opção para promovê-la a padrão em 1 clique.

## Interface / UX
- Mini-prévia monoespaçada estilizada via tokens CSS nos modos Clean e Dark.
- Sem uso de `<select>` nativo ou atributo `title`.
- Rótulos claros, funcionais e sem jargões técnicos internos.

## Critérios de Aceite
- [ ] `GRID_COPY_FORMAT_OPTIONS` atua como fonte única entre `gridCopy.ts`, `useSettingsStore.ts`, `SettingsModal.tsx` e `ResultsGrid.tsx`.
- [ ] Preferências persistem no `localStorage` e são incluídas no backup/restauração (`REC-009`).
- [ ] Configurações exibem `SearchableSelect`, toggle de célula única em texto puro e prévia ao vivo 2×2.
- [ ] `Ctrl+C` usa o padrão configurado, preserva seleção nativa de texto em célula no modo Padrão e `Ctrl+Shift+C` copia com cabeçalho.
- [ ] Fallback seguro para `IN` com múltiplas colunas e aviso discreto no toast.
- [ ] Menu de contexto exibe tag `Ctrl+C` no padrão e ícone de estrela para promoção em 1 clique.
- [ ] Testes unitários em `tests/`, `npm run build` e `npm run lint` aprovados sem erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `REC-009` (Página de Configurações e Backup/Restauração)
- `REC-046` (Modos de Cursor na Grade de Resultados)

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_057_configuracao_estilo_padrao_copia_grade.md](../../recursos_implementados/rec_057_configuracao_estilo_padrao_copia_grade.md)
- **Ideia de Origem:** [IDEIA-067: Configuração do Estilo Padrão de Cópia (`Ctrl+C`) na Grade de Resultados](../../novas_ideias/arquivo/ideias_051_a_075.md#ideia-067)
- **Requisito Funcional:** [RF-062](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
