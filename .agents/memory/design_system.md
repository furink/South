# Guia de Design System & UI — South

**Origem / Referência:** Adaptado do Design System do `GruppeDesktop` (`src/renderer/styles/index.css`)  
**Última atualização:** 11-12-2026  
**Diretório de UI:** `src/renderer/`

---

## 1. Diretrizes Visuais Gerais

O **South** adota a linguagem visual limpa, corporativa e de alta legibilidade do Design System do `GruppeDesktop`, adaptada para a ergonomia de um cliente SGBD (uso prolongado, alta densidade informacional controlada, edição de SQL e leitura de grades de dados).

- **Temas suportados:** Modo Claro (*Clean*, padrão em `:root`) e Modo Escuro (*Dark*, via `[data-theme="dark"]`), ambos de primeira classe e com alternância imediata.
- **Acessibilidade:** contraste mínimo AA (WCAG 2.1), estados de foco visíveis via teclado (`:focus-visible`) e suporte a atalhos de teclado nas ações principais do editor e navegador.
- **Blindagem de UI:** nunca exibir termos internos de código (`null` sem formatação visual adequada de célula vazia, `undefined`, nomes de colunas internas da aplicação ou stack traces brutos) em elementos de interface.
- **Tooltips Estilizadas (Sem Exceção):** proibido o uso de tooltips nativas do navegador (atributo HTML `title`). Toda tooltip da interface deve usar o componente estilizado do Design System com tokens de superfície, borda, sombra e tipografia nos modos Clean e Dark.
- **Selects Estilizados e Pesquisáveis (Sem Exceção):** proibido o uso do elemento HTML nativo `<select>` na interface. Todo campo de seleção deve usar o componente estilizado e pesquisável (`SearchableSelect` ou `SearchableCombobox`) do Design System com tokens de superfície, borda, sombra e tipografia nos modos Clean e Dark.

---

## 2. Tokens de Cor (Base GruppeDesktop)

### 2.1 Modo Clean (Claro — `:root`)

| Token | Valor | Uso |
|---|---|---|
| `--color-brand` | `#0047BB` | Ação primária, foco, item ativo |
| `--color-brand-hover` | `#0039A6` | Hover de ação primária |
| `--color-brand-light` | `#E8F0FF` | Fundo suave de destaque |
| `--color-brand-bg` | `rgba(0, 71, 187, 0.08)` | Fundo translúcido de seleção |
| `--color-bg` | `#EEF2F9` | Fundo base da janela |
| `--color-bg-secondary` | `#F8FAFC` | Fundos secundários (painéis, cabeçalhos de grade) |
| `--color-bg-tertiary` | `#FFFFFF` | Superfícies elevadas |
| `--color-sidebar` | `#FFFFFF` | Barra lateral / Navegador de Objetos |
| `--color-surface` | `#FFFFFF` | Cards, abas ativas e modais |
| `--color-surface-hover` | `#F1F5F9` | Hover em linhas de árvore e itens de lista |
| `--color-text-primary` | `#0F172A` | Texto principal |
| `--color-text-secondary` | `#475569` | Rótulos secundários e metadados |
| `--color-text-muted` | `#94A3B8` | Placeholders, tipos e valores nulos sutis |
| `--color-border` | `#E2E8F0` | Divisores de painéis e bordas de grade |
| `--color-border-hover` | `#CBD5E1` | Bordas em foco/hover |
| `--color-success` | `#16A34A` | Conexão ativa, consulta concluída |
| `--color-warning` | `#D97706` | Alertas, comandos destrutivos (ex.: `DELETE`/`DROP` sem `WHERE`) |
| `--color-danger` | `#DC2626` | Erros de conexão ou sintaxe SQL |

### 2.2 Modo Dark (`[data-theme="dark"]`)

| Token | Valor | Uso |
|---|---|---|
| `--color-brand` | `#4D8EFF` | Ação primária, foco, item ativo |
| `--color-brand-hover` | `#6BA3FF` | Hover de ação primária |
| `--color-brand-bg` | `rgba(77, 142, 255, 0.15)` | Fundo translúcido de seleção |
| `--color-bg` | `#0F1117` | Fundo base da janela |
| `--color-bg-secondary` | `#141721` | Fundos secundários |
| `--color-bg-tertiary` | `#1E2130` | Superfícies elevadas |
| `--color-sidebar` | `#1A1D27` | Barra lateral / Navegador de Objetos |
| `--color-surface` | `#1E2130` | Cards, abas ativas e modais |
| `--color-surface-hover` | `#282D3F` | Hover em linhas de árvore e itens de lista |
| `--color-text-primary` | `#F1F5F9` | Texto principal |
| `--color-text-secondary` | `#94A3B8` | Rótulos secundários |
| `--color-text-muted` | `#64748B` | Placeholders e metadados discretos |
| `--color-border` | `#2D3148` | Divisores de painéis e bordas de grade |
| `--color-border-hover` | `#3D4362` | Bordas em foco/hover |
| `--color-success` | `#4ADE80` | Conexão ativa, consulta concluída |
| `--color-warning` | `#FBBF24` | Alertas e confirmações |
| `--color-danger` | `#F87171` | Erros |

---

## 3. Tipografia, Espaçamento, Raios e Movimento

### 3.1 Tipografia
- **Interface (`--font-family-base`):** `'Inter', system-ui, -apple-system, sans-serif`
- **Código SQL, DDL e Grade de Dados (`--font-family-mono`):** `'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Consolas', monospace`
- **Escala:** `--font-size-xs: 11px`, `--font-size-sm: 13px`, `--font-size-md: 14px`, `--font-size-lg: 15px`, `--font-size-xl: 18px`, `--font-size-2xl: 28px`.

### 3.2 Espaçamento e Raios
- **Escala de espaçamento:** múltiplos de 4px (`--space-1: 4px` até `--space-12: 48px`).
- **Raios de borda:** `--radius-sm: 4px`, `--radius-md: 6px`, `--radius-lg: 8px`, `--radius-xl: 12px`, `--radius-full: 9999px`.
- **Sombras:** `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--shadow-xl` com intensidades distintas entre Clean e Dark.

### 3.3 Transições e Scrollbars
- **Durações:** `--transition-instant: 100ms`, `--transition-fast: 150ms`, `--transition-normal: 250ms`, `--transition-slow: 350ms`.
- **Curvas:** `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)`, `--ease-in-out-smooth: cubic-bezier(0.4, 0, 0.2, 1)`.
- **Scrollbars customizadas:** largura `8px`, usando os tokens `--scrollbar-track`, `--scrollbar-thumb` e `--scrollbar-thumb-hover` (essencial para árvore de objetos e grades extensas).

---

## 4. Extensões Específicas do South (SGBD)

Além da base herdada do GruppeDesktop, o South definirá tokens semânticos dedicados para:
- **Ambiente de Conexão (badges/faixas sutis):** Desenvolvimento (verde/neutro), Homologação (âmbar), Produção (vermelho) — para evitar execução acidental em produção.
- **Motor do Banco:** ícones e cores identificadoras discretas para PostgreSQL, MySQL/MariaDB e MSSQL.
- **Editor SQL & Grade:** tokens de destaque de sintaxe (`--sql-keyword`, `--sql-string`, `--sql-number`, `--sql-comment`, `--sql-identifier`) e célula de valor nulo (`--grid-null-text` em itálico discreto).
- **Layout de Workspace:** painéis redimensionáveis (*split panes*) para Navegador de Objetos (esquerda), Editor SQL (centro-topo) e Grade de Resultados / Console (centro-base).
- **Barra Superior Customizada (TitleBar *frameless*):** janela sem moldura nativa (`frame: false`), altura de `48px` (`--topbar-height`), área arrastável (`-webkit-app-region: drag`) com duplo clique para maximizar/restaurar, identidade da marca à esquerda e ações utilitárias + controles customizados da janela (minimizar, maximizar/restaurar e fechar com destaque em `--color-danger` no hover) à direita, alinhada ao padrão visual do `GruppeDesktop`.
