---
tipo: implementado
rec: REC-005
titulo: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema
ideia:
  - IDEIA-003
rf:
  - RF-010
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema

> **Especificação original:** `project_docs/novos_recursos/rec_005_rodape_tema_dropdown_sistema/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_005_rodape_tema_dropdown_sistema/testes.md`  

---

## O que foi desenvolvido
Reposicionamento do controle de tema da `TitleBar.tsx` para o rodapé da `ConnectionsSidebar.tsx` por meio de um seletor segmentado (`Clean | Dark | Auto`), acompanhado do botão institucional com `<SouthLogo />` e versão (`South v{version}`) que abre um menu dropdown para cima com as entradas **Configurações** e **Novidades da Versão** (derivado da `IDEIA-003`).

## Decisões Técnicas
- **Limpeza da barra superior (`src/renderer/components/TitleBar.tsx`):** removido o botão isolado de tema e suas dependências, mantendo o cabeçalho focado na marca, botão **Nova Conexão** e controles da janela.
- **Seletor adaptativo de tema:** no modo expandido exibe controle segmentado (`Clean`, `Dark`, `Auto`) com `<Tooltip>` explicativa na opção `Auto`; no modo compacto (`REC-004`) adapta-se para um botão único que cicla `Clean → Dark → Auto` via `getNextThemePreference`.
- **Menu Dropdown do Sistema:** abre para cima utilizando exclusivamente tokens CSS (`--color-dropdown-bg`, `--color-dropdown-border`, `--color-dropdown-shadow`, `--color-surface-hover`), fecha ao clicar fora (`mousedown`) ou pressionar `Escape`, e exibe aviso discreto temporário em linguagem amigável para as telas futuras (*"Em breve: Configurações do sistema"* e *"Em breve: Novidades da versão"*).
- **Versionamento dinâmico:** `App.tsx` repassa `appInfo?.version ?? '1.0.0'` para exibição no botão de marca do rodapé.

## Resultado Final
Rodapé unificado da barra lateral integrado aos modos Clean, Dark e Dev e coordenado com o modo colapsável (`REC-004`) e o tema automático (`REC-006`).

## Arquivos Principais
- `src/renderer/components/TitleBar.tsx`
- `src/renderer/components/ConnectionsSidebar.tsx`
- `src/renderer/App.tsx`
- `src/renderer/styles/global.css`
- `tests/sidebarLayout.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` — 17 arquivos, 69/69 testes — e `npm run build`) aprovada sem erros.
- Homologação funcional (`CT-01` a `CT-05`) aprovada pelo usuário via Escritório Virtual (QA) em 17-12-2026 ([testes.md](../novos_recursos/rec_005_rodape_tema_dropdown_sistema/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_005_rodape_tema_dropdown_sistema/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_005_rodape_tema_dropdown_sistema/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_005_rodape_tema_dropdown_sistema/testes.md)
- **Ideia de Origem:** [IDEIA-003: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema](../novas_ideias/registro_ideias.md#ideia-003)
- **Requisito Funcional:** [RF-010](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
