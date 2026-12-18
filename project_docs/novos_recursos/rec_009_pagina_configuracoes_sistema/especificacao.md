---
tipo: especificacao
rec: REC-009
titulo: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)
ideia:
  - IDEIA-026
rf:
  - RF-014
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)

> **Esforço do Agente:** 🧠 High  
> **Ideia de Origem:** `IDEIA-026`  
> **Requisito Funcional:** `RF-014`

## Visão Geral
Criar a central dedicada de **Configurações** do South inspirada no layout do GruppeDesktop (navegação lateral categorizada, busca real `Ctrl+F`, cards com salvamento automático, ações *Restaurar Padrão* e rodapé com versão + verificação de atualizações), acessível pelo menu dropdown do rodapé (`REC-005`) e pelo atalho `Ctrl+,` (`Cmd+,`).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-014 | Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup) | Alta |

## Requisitos Técnicos
- **Store de Preferências (`src/renderer/stores/useSettingsStore.ts`):**
  - Persistir configurações em `localStorage` com validação, migração segura e ações `resetSection(section)` / `resetAll()`.
  - Preferências iniciais cobertas:
    - **Geral:** sincronização direta com `useThemeStore` (`Clean | Dark | Auto`), comportamento da janela e estado base do card **Atualizações do Aplicativo** (pronto para integração direta com `REC-010`).
    - **Editor SQL & Formatador:** estilo de formatação (`Clássico` vs `South` — `IDEIA-025` em evolução, já selecionável ou com preview ao vivo), limite padrão de linhas por consulta (`maxRows`), família e tamanho de fonte monoespaçada do editor (independente da UI) aplicadas dinamicamente via variáveis CSS/props ao `SqlEditorPane` e `ResultsGrid`.
    - **Segurança & Banco de Dados:** confirmação para comandos destrutivos e políticas por ambiente.
    - **Dados & Backup:** exportação/importação de preferências e limpeza de cache local de metadados (sem expor segredos/senhas).
- **Interface (`src/renderer/components/SettingsModal.tsx` ou `SettingsView.tsx`):**
  - Menu lateral categorizado com indicador de seção ativa.
  - Campo de busca com atalho `Ctrl+F` filtrando categorias, títulos e descrições internas dos cards em tempo real, com destaque visual dos resultados.
  - Preview ao vivo de consulta SQL formatada no card do formatador.
  - Indicador discreto *"Salvo automaticamente"* ao alterar preferências e botões *Restaurar Padrão*.
  - Rodapé exibindo a versão atual (`South v{version}`) e botão **Verificar atualizações** (exibindo estado informativo até a integração com `REC-010`).
- **Integração com Navegação Existente (`ConnectionsSidebar.tsx` e `App.tsx`):**
  - Substituir o aviso temporário *"Em breve: Configurações do sistema"* no dropdown do rodapé (`REC-005`) pela abertura real da tela de Configurações.
  - Suportar atalho global `Ctrl+,` (`Cmd+,`) para abrir/fechar Configurações e `Escape` para fechar.
- **Testes (`tests/settingsStore.test.ts`):**
  - Cobrir persistência, migração segura de valores inválidos, reset por seção/global e filtro de busca.

## Interface / UX
- Usar exclusivamente tokens CSS (`tokens.css` / `global.css`) com paridade total nos modos Clean, Dark e Dev.
- Proibido uso de `title=` nativo e proibido vazamento de identificadores técnicos na UI.

## Critérios de Aceite
- [x] Menu dropdown **Configurações** (`REC-005`) e atalho `Ctrl+,` abrem a tela de Configurações.
- [x] Navegação por categorias (**Geral**, **Editor SQL & Formatador**, **Segurança & Banco de Dados**, **Dados & Backup**) funcional.
- [x] Busca `Ctrl+F` filtra seções/cards em tempo real; ações *Restaurar Padrão* e feedback *"Salvo automaticamente"* operacionais.
- [x] Preferências de tema e editor aplicadas imediatamente e persistidas entre sessões.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `REC-001` (`Tooltip`), `REC-002` (`SouthLogo`), `REC-005` (menu dropdown do rodapé) e `REC-006` (`useThemeStore`).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_009_pagina_configuracoes_sistema.md](../../recursos_implementados/rec_009_pagina_configuracoes_sistema.md)
- **Ideia de Origem:** [IDEIA-026: Página de Configurações do Sistema (Layout GruppeDesktop, Geral, Editor/Formatador, Segurança e Backup)](../../novas_ideias/registro_ideias.md#ideia-026)
- **Requisito Funcional:** [RF-014](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
