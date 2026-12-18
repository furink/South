---
tipo: implementado
rec: REC-009
titulo: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)
ideia:
  - IDEIA-026
rf:
  - RF-014
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)

> **Especificação original:** `project_docs/novos_recursos/rec_009_pagina_configuracoes_sistema/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_009_pagina_configuracoes_sistema/testes.md`  

---

## O que foi desenvolvido
Foi implementada a central dedicada de **Configurações** do South inspirada no layout do GruppeDesktop, acessível pelo menu dropdown do rodapé (`ConnectionsSidebar.tsx`) e pelo atalho global `Ctrl+,` (`Cmd+,`).

- **Store e persistência (`src/renderer/stores/useSettingsStore.ts`):**
  - Envelope versionado (`south.settings.v1`) em `localStorage` com sanitização/migração defensiva (`sanitizeSettings`) para recuperar payloads legados ou corrompidos com fallback seguro.
  - Ações de atualização por seção (`updateGeneral`, `updateEditor`, `updateSecurity`, `updateBackup`), restauração granular (`resetSection`), restauração global (`resetAll`) e exportação/importação segura de preferências (sem incluir senhas ou conexões).
  - Sincronização direta com `useThemeStore` (`Clean`, `Dark`, `Auto`), exibição da tela de abertura (`splashUtils.ts`) e aplicação dinâmica de tipografia do editor e grade via variáveis CSS (`--editor-font-family`, `--editor-font-size`, `--grid-font-size`).
- **Busca e catálogo (`src/renderer/utils/settingsSearch.ts`):**
  - Busca normalizada sem acentos (`filterSettingsCatalog` e `splitHighlightSegments`) filtrando categorias, títulos, descrições e palavras-chave com contagem por seção e realce visual (`<mark>`).
- **Formatador SQL (`src/renderer/utils/sqlTools.ts`):**
  - Suporte aos estilos `classic` e `south` (`formatSql`) e consulta de exemplo (`SAMPLE_PREVIEW_SQL`) para pré-visualização ao vivo.
- **Interface (`src/renderer/components/SettingsModal.tsx`):**
  - Modal portalizado em 2 colunas (barra lateral categorizada com busca `Ctrl+F` e indicador de seção ativa + área de cards com indicador *"Salvo automaticamente"* e botões *Restaurar Padrão*).
  - 4 categorias implementadas: **Geral** (tema, inicialização e card **Atualizações do Aplicativo** preparado para `REC-010`), **Editor SQL & Formatador** (fonte monoespaçada, tamanho `11`–`20 px`, limite padrão de linhas e preview ao vivo), **Segurança & Banco de Dados** (política de comandos destrutivos, faixa de Produção e confirmação ao desconectar) e **Dados & Backup** (exportar/importar preferências, limpar cache local da árvore de objetos e restaurar padrões).
  - Rodapé exibindo a versão instalada (`South v{version}`) e botão **Verificar atualizações**.
- **Integrações:**
  - Remoção do aviso temporário no rodapé de `ConnectionsSidebar.tsx` e abertura direta das Configurações.
  - Integração de `useQueryTabsStore.ts` (limite padrão de linhas, estilo do formatador e política destrutiva), `useObjectExplorerStore.ts` (`clearAllCache`) e `App.tsx` (atalho `Ctrl+,`, hidratação no boot, política da faixa de Produção, abertura automática de novidades e confirmação antes de desconectar).

## Decisões Técnicas
- **Isolamento de tipografia do editor:** As preferências de família e tamanho de fonte atuam exclusivamente sobre `--editor-font-family`, `--editor-font-size` e `--grid-font-size`, preservando a tipografia da interface (`--font-family-base`).
- **Conformidade com Design System:** Todos os estilos em `src/renderer/styles/global.css` utilizam exclusivamente variáveis declaradas em `src/renderer/styles/tokens.css`, garantindo paridade nos modos Clean, Dark e Dev e zero cores literais.
- **Blindagem de UI e tooltips:** Todas as dicas usam `<Tooltip>` sem atributo nativo `title=`, e todas as mensagens e rótulos da interface utilizam linguagem funcional sem jargões técnicos.
- **Desacoplamento com `REC-010`:** O bloco **Atualizações do Aplicativo** e o botão **Verificar atualizações** expõem props opcionais (`updateStatusText`, `onCheckForUpdates`) prontas para conexão com o sistema de Auto-Update.

## Resultado Final
Central de Configurações totalmente operacional, responsiva (ajustada em homologação para `1060px × 740px` com coluna lateral de `268px` e rodapé espaçado), com persistência validada e 10 cenários funcionais aprovados.

## Arquivos Principais
- `src/renderer/stores/useSettingsStore.ts`
- `src/renderer/utils/settingsSearch.ts`
- `src/renderer/utils/sqlTools.ts`
- `src/renderer/components/SettingsModal.tsx`
- `src/renderer/components/ConnectionsSidebar.tsx`
- `src/renderer/App.tsx`
- `src/renderer/stores/useQueryTabsStore.ts`
- `src/renderer/stores/useObjectExplorerStore.ts`
- `src/renderer/styles/tokens.css`
- `src/renderer/styles/global.css`
- `tests/settingsStore.test.ts`

## Testes
- Validações automatizadas aprovadas com 0 erros (`npm run lint`, `npm run typecheck`, `npm test` com 22 arquivos e 99 testes, `npm run build`).
- Ajuste de dimensionamento do modal e espaçamento do rodapé aplicado após apontamento de QA e validado na bateria final (`CT-01` a `CT-10` homologados em 17-12-2026 em `testes.md`).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_009_pagina_configuracoes_sistema/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_009_pagina_configuracoes_sistema/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_009_pagina_configuracoes_sistema/testes.md)
- **Ideia de Origem:** [IDEIA-026: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)](../novas_ideias/registro_ideias.md#ideia-026)
- **Requisito Funcional:** [RF-014](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
