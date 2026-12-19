---
tipo: implementado
rec: REC-002
titulo: Identidade Visual e Conjunto Completo de Ícones do South
ideia:
  - IDEIA-004
rf:
  - RF-007
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Identidade Visual e Conjunto Completo de Ícones do South

> **Especificação original:** `project_docs/novos_recursos/rec_002_identidade_visual_icones/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_002_identidade_visual_icones/testes.md`  

---

## O que foi desenvolvido
Criação e integração da identidade visual oficial do South baseada no **Conceito A (Bússola Sul + Camadas de Banco)**, cobrindo o vetor mestre SVG, o conjunto completo de ícones multiplataforma (`.ico`, `.icns`, `.png` e System Tray), a configuração do `electron-builder`, a integração no processo principal do Electron (`BrowserWindow` e `Tray`) e o componente de marca na interface.

## Decisões Técnicas
- **Gerador determinístico em Node.js puro (`scripts/generate_icons.mjs`):** gera `build/icon.svg`, `build/icon-tray.svg`, PNGs com supersampling 4x (`512x512`, `256x256`, `32x32` e `16x16`), `build/icon.ico` multi-resolução (`16–256px`) e `build/icon.icns` (`ic07`, `ic08`, `ic09`) sem adicionar dependências externas ao `package.json`.
- **Duas variantes ópticas:** variante completa para janelas, barra de tarefas, Menu Iniciar e instaladores; variante simplificada (`16px`/`32px`) com anéis mais abertos para máxima nitidez na System Tray.
- **Resolução de ativos em Dev e Produção:** função `resolveIconAssetPath` em `src/main/appEnvironment.ts` resolve os ícones de `build/` em desenvolvimento e de `resources/icons/` (via `extraResources`) no pacote final do `electron-builder`.
- **Componente SVG `SouthLogo` (`src/renderer/components/SouthLogo.tsx`):** renderização nítida na `TitleBar.tsx` com IDs únicos por instância via `useId()`.

## Resultado Final
Identidade visual oficial aplicada em todas as superfícies da interface e do sistema operacional (barra de título, janela, barra de tarefas, System Tray e configuração dos instaladores Windows/Linux/macOS).

## Arquivos Principais
- `scripts/generate_icons.mjs`
- `build/icon.svg`, `build/icon-tray.svg`, `build/icon.png`, `build/icons/256x256.png`, `build/tray-icon.png`, `build/tray-icon-16.png`, `build/icon.ico`, `build/icon.icns`
- `package.json`
- `src/main/appEnvironment.ts`
- `src/main/index.ts`
- `src/renderer/components/SouthLogo.tsx`
- `src/renderer/components/TitleBar.tsx`
- `tests/appEnvironment.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` com verificação de assinaturas binárias PNG/ICO/ICNS e `npm run build`) aprovada sem erros.
- Homologação visual e funcional (`CT-01` a `CT-04`) aprovada pelo usuário em 17-12-2026 ([testes.md](../novos_recursos/rec_002_identidade_visual_icones/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_002_identidade_visual_icones/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_002_identidade_visual_icones/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_002_identidade_visual_icones/testes.md)
- **Ideia de Origem:** [IDEIA-004: Identidade Visual e Conjunto Completo de Ícones do South](../novas_ideias/registro_ideias.md#ideia-004)
- **Requisito Funcional:** [RF-007](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
