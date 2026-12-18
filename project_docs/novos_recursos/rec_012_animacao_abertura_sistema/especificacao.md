---
tipo: especificacao
rec: REC-012
titulo: Animação de Abertura do Sistema (Rumo ao Sul • 180°)
ideia:
  - IDEIA-030
rf:
  - RF-017
status: concluido
criado: 2026-12-17
atualizado: 2026-12-17
---
# Especificação: Animação de Abertura do Sistema (Rumo ao Sul • 180°)

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-030`  
> **Requisito Funcional:** `RF-017`

## Visão Geral
Implementar a animação de abertura autoral do South (**Conceito A — "Rumo ao Sul • 180°"**), construída 100% com React, CSS e SVG inline + um único `requestAnimationFrame` (zero bibliotecas externas de animação). A coreografia une as duas metáforas do emblema oficial (`SouthLogo`): **bússola apontada para o Sul** e **anéis curvos de banco de dados**, encerrando com abertura em **íris losangular** que revela o workspace do aplicativo.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-017 | Animação de abertura autoral do sistema ("Rumo ao Sul • 180°") com saída em íris losangular, acessibilidade e sincronização de inicialização | Média |

## Requisitos Técnicos
- **Arquitetura e Máquina de Estados (`aguardando` → `animando` → `saindo` → desmontado):**
  - Overlay `position: fixed; inset: 0;` montado exclusivamente na janela principal (`src/renderer/App.tsx`), acima da interface e sincronizado ao carregamento inicial (`loadConnections()` e `hydrateTheme()`).
  - **`aguardando`:** lê a preferência `south.splash.enabled` em `localStorage` (`true` por padrão). Se `false`, conclui imediatamente sem flash visual.
  - **Guarda de janela oculta:** só transiciona para `animando` quando `document.visibilityState === 'visible'`. Se permanecer oculta além de `4000 ms`, descarta a introdução diretamente.
  - **`animando`:** dispara a coreografia principal (`DURACAO_PRINCIPAL_MS ≈ 2800 ms` a `3000 ms`). A transição para `saindo` só ocorre quando **`tempoPrincipalEsgotado && pronto`**, garantindo que o usuário não veja carregamentos intermediários após a abertura.
  - **`saindo`:** aplica a saída em íris losangular (`DURACAO_SAIDA_MS ≈ 600 ms`) com `pointer-events: none` e protege `onConcluir()` com `concluidoRef` contra invocação dupla.
- **Coreografia do Conceito A (Duração total ágil de ~3,4 s):**
  1. **Plano Cartográfico (0 ms):** grade sutil com linhas de coordenadas, `mask-image: radial-gradient(...)`, deriva suave e marcadores cardeais (`N`, `E`, `O` discretos e `S` destacado na base).
  2. **Convergência dos Motores (80–750 ms):** 6 chips translúcidos (`PostgreSQL`, `MySQL`, `MSSQL`, `SELECT`, `PK`, `SSH`) entram pelas bordas com atraso escalonado, flutuam via `margin-top` (mantendo `transform` livre) e são atraídos magneticamente para o núcleo.
  3. **Calibração da Rosa dos Ventos (650–1500 ms):** anel circular com 36 marcações radiais de grau se desenha ao redor do núcleo enquanto um contador azimutal via `requestAnimationFrame` (`font-variant-numeric: tabular-nums`) oscila e trava exatamente em `180° S`, acendendo o indicador Sul.
  4. **Gravação do Emblema South (1050–1750 ms):** corpo do `SouthLogo` se cristaliza com prefixo exclusivo `south-splash-*` nos IDs de gradiente/clip SVG (evitando colisão com o `<SouthLogo />` do menu lateral), os anéis curvos de banco de dados são traçados via `stroke-dashoffset` e as facetas ciano da Ponta Sul acendem com feixe vertical central e pulso suave de sonar.
  5. **Assinatura `S · O · U · T · H` (1650–2300 ms):** letras sobem escalonadas com a legenda (`PostgreSQL • MySQL • SQL Server`) e badge de status `180° S • Pronto`.
  6. **Saída em Íris Losangular (2800–3400 ms):** `clip-path: polygon(evenodd, ...)` interpolando 10 vértices do centro até além das bordas no formato exato do losango do South, acompanhado de escala sutil do palco central.
- **Acessibilidade, Tematização e Boas Práticas:**
  - **Pular a qualquer momento:** clique em qualquer área ou teclas `Escape`, `Enter` e `Espaço` acionam `iniciarSaida()` (quando `pronto === true`), com dica discreta exibida após ~1,2 s.
  - **`prefers-reduced-motion: reduce`:** via `window.matchMedia`, exibe o quadro final já montado (azimute `180° S`) por ~550 ms com fade suave de ~250 ms.
  - **Temas Clean, Dark e Modo Dev (`REC-003`):** 100% estilizado por tokens CSS (`--color-bg`, `--color-brand`, `--color-surface`, `--color-text-primary`, `--color-border`, etc.), exibindo indicação sutil `Dev` quando em ambiente de desenvolvimento.
  - **Cuidados de CSS:** utilizar `animation-fill-mode: forwards` (nunca `both`) em animações com alto delay que iniciam visíveis em `0%`, e manter `pointer-events: none` durante a fase de saída.
- **Orquestração e Integrações (`REC-011` e `REC-009`):**
  - Orquestrar com `WhatsNewModal` (`REC-011`): o modal de novidades só abre após o encerramento da animação (`!showSplash`), evitando sobreposição de modais no boot.
  - Persistir a preferência em `localStorage` (`south.splash.enabled`) e preparar utilitário/contrato pronto para o switch **"Animação de abertura"** + botão **"Visualizar agora"** na futura página de Configurações (`REC-009`).
- **Testes (`tests/`):**
  - Cobrir leitura/gravação de `south.splash.enabled`, cálculo do ângulo azimutal progressivo travando em `180`, detecção de teclas para pular, regras de `visibilityState` e ausência de colisão de IDs SVG no Vitest.

## Interface / UX
- Nenhuma biblioteca externa de animação; zero atributos HTML nativos `title=`.
- Paridade completa nos modos Clean, Dark e Dev usando exclusivamente tokens CSS.
- Blindagem estrita de termos técnicos internos na UI.

## Critérios de Aceite
- [x] Coreografia completa do Conceito A ("Rumo ao Sul • 180°") implementada em React + CSS + SVG inline + `requestAnimationFrame`.
- [x] Sincronização com carregamento inicial (`pronto`), guarda de visibilidade, pular por clique/teclado e suporte a `prefers-reduced-motion`.
- [x] Saída em íris losangular (`clip-path: polygon(evenodd, ...)`) com `pointer-events: none` e sem colisão de IDs SVG com `<SouthLogo />`.
- [x] Orquestração no `App.tsx` impedindo sobreposição com `WhatsNewModal` (`REC-011`) no startup.
- [x] Paridade visual nos modos Clean, Dark e Dev usando apenas tokens CSS.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [x] Homologação aprovada pelo usuário.

## Dependências
- `SouthLogo.tsx` (`REC-002`), `REC-003` (Modo Dev) e `REC-011` (`WhatsNewModal`, orquestração no startup).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_012_animacao_abertura_sistema.md](../../recursos_implementados/rec_012_animacao_abertura_sistema.md)
- **Ideia de Origem:** [IDEIA-030: Animação de Abertura do Sistema — Conceito A ("Rumo ao Sul • 180°")](../../novas_ideias/registro_ideias.md#ideia-030)
- **Requisito Funcional:** [RF-017](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
