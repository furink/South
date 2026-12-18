---
tipo: plano
rec: REC-002
titulo: Identidade Visual e Conjunto Completo de Ícones do South
criado: 2026-12-17
atualizado: 2026-12-17
---
# Plano de Desenvolvimento: Identidade Visual e Conjunto Completo de Ícones do South

## Etapas

| # | Etapa | Responsável | Status | Estimativa |
|---|---|---|---|---|
| 1 | Especificação e análise da referência Conceito A | Agente | ✅ | — |
| 2 | Criação do vetor mestre SVG (completa e `16px`) e geração dos ícones em `build/` (`.ico`, `.icns`, `.png`, tray) | Agente | ✅ | — |
| 3 | Configuração de ícones no `electron-builder` (`package.json`) e integração em `BrowserWindow`/`Tray` (`src/main/index.ts`) | Agente | ✅ | — |
| 4 | Criação do componente `SouthLogo.tsx` e integração na `TitleBar.tsx` | Agente | ✅ | — |
| 5 | Testes automatizados (resolução de ícones/componente), validação de `lint`, `test` e `build` | Agente | ✅ | — |
| 6 | Inspeção visual e homologação | Usuário / Agente | ✅ | — |

## Dependências Técnicas
- Imagem de referência `project_docs/novas_ideias/referencias/ideia_004_conceito_a.jpg`.
- `electron-builder` já configurado em `package.json`.
- Ferramenta/script para geração de `.ico`, `.icns` e `.png` multi-resolução a partir do vetor SVG sem corromper transparência alfa.

## Riscos e Mitigações
| Risco | Impacto | Mitigação |
|---|---|---|
| Perda de legibilidade em `16px` na System Tray | Médio | Criar variante óptica simplificada com anéis mais abertos dedicada para `16px`/`32px` |
| Caminho de ícone quebrado quando empacotado (`asar` / `extraResources`) | Alto | Resolver caminho via função auxiliar considerando `app.isPackaged` e garantir inclusão dos assets no `package.json` |
| Formato `.ico` ou `.icns` inválido para o `electron-builder` | Médio | Validar cabeçalhos e dimensões esperadas (`256x256`+ para `.ico`/`.png` e `iconset` válido para `.icns`) |

## Notas de Implementação
- Recurso iniciado a partir da `IDEIA-004` em 17-12-2026.
- Garantir que a barra superior (`TitleBar.tsx`) mantenha suporte a tooltips estilizadas caso algum elemento do logotipo receba dica visual (aderência ao `REC-001`).

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_002_identidade_visual_icones.md](../../recursos_implementados/rec_002_identidade_visual_icones.md)
- **Ideia de Origem:** [IDEIA-004: Identidade Visual e Conjunto Completo de Ícones do South](../../novas_ideias/registro_ideias.md#ideia-004)
- **Requisito Funcional:** [RF-007](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
