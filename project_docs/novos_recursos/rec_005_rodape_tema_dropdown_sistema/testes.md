---
tipo: testes
rec: REC-005
titulo: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema
ideia:
  - IDEIA-003
rf:
  - RF-010
status_homologacao: homologado
inicio_testes: 2026-12-17
conclusao_testes: 2026-12-17
atualizado: 2026-12-17
---
# Plano e Registro de Testes: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema

## 1. Validações Técnicas Automatizadas (Pré-Homologação)
- [x] Análise Estática ESLint (`npm run lint` — 0 erros)
- [x] Verificação de Tipos TypeScript (`npm run typecheck` — 0 erros)
- [x] Suíte de Testes Vitest (`npm test` — 17 arquivos, 69/69 testes aprovados)
- [x] Build Completo (`npm run build` — renderer Vite + Electron main)

## 2. Roteiro de Testes Funcionais (Homologação do Usuário)
| # | Cenário de Teste | Resultado Esperado | Status |
|---|---|---|---|
| CT-01 | Inspecionar a barra superior (`TitleBar`) | Botão isolado de alternância de tema não aparece mais no topo; permanecem apenas a marca, o botão **Nova Conexão** e controles da janela | ✅ Aprovado |
| CT-02 | Alternar entre `Clean`, `Dark` e `Auto` no seletor segmentado do rodapé do menu lateral (expandido e compacto) | Modo expandido exibe os 3 segmentos com destaque ativo e tooltip explicativa em `Auto`; modo compacto exibe botão único que cicla `Clean → Dark → Auto` com tooltip | ✅ Aprovado |
| CT-03 | Clicar no botão `South v1.0.0` (com `<SouthLogo />`) no rodapé, tanto expandido quanto compacto | Abre menu dropdown posicionado para cima sem recorte visual, exibindo **Configurações** e **Novidades da Versão** | ✅ Aprovado |
| CT-04 | Acionar **Configurações** ou **Novidades da Versão** no dropdown | Fecha o menu e exibe aviso discreto amigável (*"Em breve: Configurações do sistema"* / *"Em breve: Novidades da versão"*) sem termos técnicos | ✅ Aprovado |
| CT-05 | Abrir o dropdown e clicar fora dele ou pressionar `Escape` | Dropdown fecha imediatamente em ambos os casos, sem falhas visuais nos temas Clean, Dark e Dev | ✅ Aprovado |

## 3. Registro de Execução e Ajustes Realizados
| Data | Apontamento / Feedback do Teste | Ajuste Aplicado / Arquivos Alterados | Status |
|---|---|---|:---:|
| 17-12-2026 | Homologação final concluída pelo usuário via Escritório Virtual (QA) | Todos os 5 cenários validados e aprovados | ✅ Homologado |

---

## Navegação do Recurso
- **Especificação Técnica:** [especificacao.md](especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Registro de Implementação:** [rec_005_rodape_tema_dropdown_sistema.md](../../recursos_implementados/rec_005_rodape_tema_dropdown_sistema.md)
- **Ideia de Origem:** [IDEIA-003: Rodapé do Menu Lateral com Seletor de Tema (Clean/Dark/Auto) e Menu Dropdown do Sistema](../../novas_ideias/registro_ideias.md#ideia-003)
- **Requisito Funcional:** [RF-010](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
