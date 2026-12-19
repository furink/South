---
tipo: implementado
rec: REC-003
titulo: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)
ideia:
  - IDEIA-009
rf:
  - RF-008
inicio: 2026-12-17
conclusao: 2026-12-17
---
# Recurso Implementado: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)

> **Especificação original:** `project_docs/novos_recursos/rec_003_modo_dev_indicadores/especificacao.md`  
> **Roteiro e Histórico de Testes:** `project_docs/novos_recursos/rec_003_modo_dev_indicadores/testes.md`  

---

## O que foi desenvolvido
Implementação completa dos indicadores visuais e isolamento de dados para execução do South em ambiente de desenvolvimento (`!app.isPackaged || NODE_ENV === 'development'`), diferenciando imediatamente a instância local da versão instalada em produção.

## Decisões Técnicas
- **Isolamento de `userData` (`South-Dev`):** decidido em alinhamento com o usuário e aplicado no bootstrap de `src/main/index.ts` antes de inicializar o `ConnectionManager` e o `SecretStore`, mantendo conexões e segredos de desenvolvimento separados de `South`.
- **Contrato IPC seguro (`AppInfo.isDev`):** flag booleana exposta via `IPC_CHANNELS.APP_GET_INFO` em `src/shared/ipc.ts` sem vazar variáveis de ambiente para o `renderer`.
- **Tema âmbar via tokens CSS (`data-env="dev"`):** sobrescritas em `:root[data-env='dev']` (Clean) e `[data-theme='dark'][data-env='dev']` (Dark) em `src/renderer/styles/tokens.css`, garantindo contraste WCAG AA e mantendo inalterados os tokens de badges de ambiente (`--env-dev`, `--env-staging`, `--env-prod`) e alertas destrutivos (`--color-danger`).
- **Superfícies de identificação:** badge discreto **Dev** na `TitleBar.tsx` (com tooltip estilizada informativa) e sufixo `[Dev]` aplicado ao título da janela (`BrowserWindow`), `document.title` e tooltip da System Tray.

## Resultado Final
Execuções em modo Dev exibem identidade visual âmbar, badge `Dev`, sufixo `South [Dev]` e persistem dados isoladamente em `South-Dev`, enquanto builds empacotados preservam integralmente a paleta azul royal padrão.

## Arquivos Principais
- `src/main/appEnvironment.ts`
- `src/main/index.ts`
- `src/shared/ipc.ts`
- `src/renderer/App.tsx`
- `src/renderer/components/TitleBar.tsx`
- `src/renderer/styles/tokens.css`
- `src/renderer/styles/global.css`
- `tests/appEnvironment.test.ts`

## Testes
- Validação técnica (`npm run lint`, `npm run typecheck`, `npm test` e `npm run build`) aprovada sem erros.
- Homologação funcional (`CT-01` a `CT-04`) aprovada pelo usuário em 17-12-2026 ([testes.md](../novos_recursos/rec_003_modo_dev_indicadores/testes.md)).

---

## Documentação Técnica de Origem
- **Especificação Técnica:** [especificacao.md](../novos_recursos/rec_003_modo_dev_indicadores/especificacao.md)
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](../novos_recursos/rec_003_modo_dev_indicadores/plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](../novos_recursos/rec_003_modo_dev_indicadores/testes.md)
- **Ideia de Origem:** [IDEIA-009: Indicadores Visuais de Ambiente de Desenvolvimento (Modo Dev)](../novas_ideias/registro_ideias.md#ideia-009)
- **Requisito Funcional:** [RF-008](../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
