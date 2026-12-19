---
tipo: especificacao
rec: REC-002
titulo: Identidade Visual e Conjunto Completo de Ícones do South
ideia:
  - IDEIA-004
rf:
  - RF-007
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Identidade Visual e Conjunto Completo de Ícones do South

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-004`  
> **Requisito Funcional:** `RF-007`

## Visão Geral
Criação e aplicação da identidade visual oficial do South baseada no **Conceito A (Bússola Sul + Camadas de Banco)** aprovado (referência visual em [ideia_004_conceito_a.jpg](../../novas_ideias/referencias/ideia_004_conceito_a.jpg)), cobrindo o vetor mestre, o conjunto completo de ícones multiplataforma para o sistema operacional e instaladores, além do componente de marca utilizado na interface do aplicativo.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-007 | Identidade Visual e Conjunto Completo de Ícones do South | Alta |

## Requisitos Técnicos
- **Conceito Visual e Paleta Oficial:**
  - Losango direcional combinando anéis curvos de banco de dados em gradiente azul royal (`#0047BB` → `#4D8EFF`) com ponta Sul iluminada em ciano (`#38BDF8`), fiel ao protótipo aprovado em `project_docs/novas_ideias/referencias/ideia_004_conceito_a.jpg`.
  - **Duas variantes ópticas:**
    - *Completa (`32px` a `512px`):* para janela (`BrowserWindow`), barra de tarefas, menu iniciar, instaladores e marca na interface.
    - *Simplificada (`16px`):* traços e espaçamento levemente mais abertos nos anéis para máxima nitidez na System Tray e micro-ícones.
- **Artefatos no Diretório `build/`:**
  - Vetor mestre `.svg` (variante completa e variante simplificada/tray).
  - Ícone Windows `.ico` multi-resolução (`16px`, `24px`, `32px`, `48px`, `64px`, `128px`, `256px`) para executável e instalador NSIS.
  - Ícone macOS `.icns` para pacote `.dmg`/`.zip`.
  - Ícones Linux `.png` (`256px` / `512px`) e ícones dedicados para System Tray (`16px` / `32px`).
- **Configuração de Empacotamento (`package.json`):**
  - Configurar o bloco `build` do `electron-builder` referenciando os ícones oficiais por plataforma (`win.icon`, `nsis.installerIcon`/`uninstallerIcon`, `mac.icon`, `linux.icon` e recursos necessários no empacotamento).
- **Integração no Processo Principal (`src/main/index.ts`):**
  - Aplicar o ícone oficial na criação da `BrowserWindow` e na instância de `Tray` (System Tray), garantindo resolução de caminho válida tanto em execução de desenvolvimento quanto no pacote empacotado (`app.isPackaged`).
- **Componente de Marca na Interface (`src/renderer/components/SouthLogo.tsx`):**
  - Criar componente SVG reutilizável `SouthLogo` parametrizável por tamanho e integrado inicialmente na `TitleBar.tsx` (substituindo o ícone genérico atual), preservando aderência aos modos Clean e Dark.

## Interface / UX
- Reconhecimento imediato do South na barra de título, barra de tarefas, Menu Iniciar, System Tray e instaladores, mantendo legibilidade em fundos claros e escuros.
- Na `TitleBar.tsx`, o logotipo deve manter proporção equilibrada ao lado do título **South** sem deslocar controles da janela nem sofrer serrilhado.

## Critérios de Aceite
- [x] Vetor mestre SVG e conjunto completo de ícones (`.ico`, `.icns`, `.png` multi-resolução e variantes de System Tray) gerados em `build/`.
- [x] Configuração do `electron-builder` em `package.json` apontando corretamente para os ícones de Windows, macOS e Linux.
- [x] `BrowserWindow` e `Tray` em `src/main/index.ts` carregando o ícone oficial tanto em modo Dev quanto em produção empacotada.
- [x] Componente `SouthLogo` criado em `src/renderer/components/SouthLogo.tsx` e integrado na `TitleBar.tsx`.
- [x] Validações de `npm run lint`, `npm test` e `npm run build` executadas com 0 erros.
- [x] Homologação visual aprovada pelo usuário nos modos Clean e Dark.

## Dependências
- Referência visual aprovada em `project_docs/novas_ideias/referencias/ideia_004_conceito_a.jpg`.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_002_identidade_visual_icones.md](../../recursos_implementados/rec_002_identidade_visual_icones.md)
- **Ideia de Origem:** [IDEIA-004: Identidade Visual e Conjunto Completo de Ícones do South](../../novas_ideias/registro_ideias.md#ideia-004)
- **Requisito Funcional:** [RF-007](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
