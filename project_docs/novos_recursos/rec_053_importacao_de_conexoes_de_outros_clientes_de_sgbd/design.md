---
tipo: design
rec: REC-053
titulo: Design — Assistente de Importação de Conexões e Prompt Rápido de Senha
criado: 2026-12-30
atualizado: 2026-12-30
---
# Design: REC-053 — Assistente de Importação de Conexões

## Componentes e Fluxos
1. **`ImportConnectionsModal.tsx`:**
   - Abas/modos: **Detectar no computador**, **Arquivo ou pasta** (com área de arrastar e soltar) e **Colar string de conexão**.
   - Tabela de prévia com seleção individual/global, edição inline de nome e grupo, `SearchableSelect` de ambiente e resolução de duplicidades (individual e em lote).
   - Barra de ação com botão **Verificar disponibilidade**, resumo discreto de motores não suportados e botão **Importar selecionadas (N)**.
2. **`ConnectionModal.tsx`:**
   - Botão **Colar string de conexão** abrindo barra inline compacta para preenchimento automático local.
   - Link/botão discreto para abrir o Assistente de Importação quando em modo de nova conexão.
3. **Pontos de entrada:**
   - `ConnectionsSidebar.tsx`: botão no estado vazio e ícone discreto no cabeçalho.
   - `SettingsModal.tsx`: ação na seção Backup.
   - `App.tsx`: diálogo rápido **Informar senha para conectar** para conexões sem senha salva (`hasPassword === false`).

## Conformidade com o Design System
- Exclusivamente tokens CSS Clean e Dark (`src/renderer/styles/`).
- Tooltips exclusivamente via `Tooltip.tsx` (zero `title=` nativo).
- Seletores exclusivamente via `SearchableSelect.tsx` (zero `<select>` nativo).
- Linguagem corporativa sem jargões técnicos na interface.
