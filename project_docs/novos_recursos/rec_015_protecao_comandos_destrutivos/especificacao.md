---
tipo: especificacao
rec: REC-015
titulo: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa
ideia:
  - IDEIA-011
rf:
  - RF-020
status: concluido
criado: 2026-12-17
atualizado: 2026-12-18
---
# Especificação: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-011`  
> **Requisito Funcional:** `RF-020`

## Visão Geral
Evoluir o mecanismo de detecção de SQL destrutivo (`detectDestructiveSql` em `src/renderer/utils/sqlTools.ts`) para oferecer proteção abrangente e configurável contra alterações em massa acidentais em qualquer ambiente (Produção, Homologação e Desenvolvimento), detectando `WHERE` trivialmente verdadeiro, comandos precedidos por `WITH` e múltiplas instruções, com políticas configuráveis e prévia de impacto (*Dry-Run*) antes da confirmação.

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-020 | Proteção avançada contra comandos destrutivos e alterações em massa com políticas configuráveis por ambiente/conexão e prévia de linhas afetadas | Alta |

## Requisitos Técnicos
- **Análise Estática de SQL (`src/renderer/utils/sqlTools.ts`):**
  - Expandir `detectDestructiveSql` preservando a tokenização que ignora comentários (`--`, `/* */`) e strings literais.
  - Detectar `UPDATE` e `DELETE` sem cláusula `WHERE`, além de cláusulas `WHERE` trivialmente verdadeiras (ex.: `WHERE 1 = 1`, `WHERE true`, `WHERE 1`, `WHERE 'a' = 'a'`).
  - Reconhecer comandos destrutivos precedidos por expressões `WITH` (CTEs) e analisar todas as instruções quando houver múltiplos comandos no mesmo bloco executado.
  - Manter detecção de DDL destrutivo (`DROP`, `TRUNCATE`).
- **Políticas por Ambiente e Conexão:**
  - Remover a restrição exclusiva a `options?.isProduction` em `useQueryTabsStore.ts`, passando a aplicar a política configurada para o ambiente da conexão (Desenvolvimento, Homologação, Produção).
  - Suportar níveis de política: *Desativado*, *Confirmar execução*, *Confirmação reforçada* e *Bloquear execução*.
  - Integrar preferências globais por ambiente na página de Configurações (`REC-009`, seção Segurança) e permitir sobrescrita individual no cadastro da conexão.
- **Prévia de Impacto (*Dry-Run*):**
  - Ao detectar `UPDATE` ou `DELETE` arriscado, disponibilizar ação **"Estimar linhas afetadas"** que converte com segurança a tabela alvo e a cláusula `WHERE` em uma consulta somente leitura (`SELECT COUNT(*)`) para exibir quantos registros serão afetados antes da confirmação.
- **Testes (`tests/sqlTools.test.ts`):**
  - Cobrir `WHERE` tautológico, comandos precedidos por `WITH`, comentários intercalados, múltiplas instruções e geração segura da consulta de estimativa.

## Interface / UX
- Exibir diálogo de alerta/bloqueio diferenciado por severidade (destaque visual de perigo e resumo legível das instruções detectadas na confirmação reforçada em Produção).
- Incluir botão **"Estimar linhas afetadas"** no modal de confirmação quando aplicável, exibindo contagem clara de impacto.
- Estilização exclusiva com tokens CSS de `src/renderer/styles/` (Clean, Dark e Modo Dev) e uso do componente `<Tooltip>` do Design System (proibido `title=`).
- Mensagens amigáveis em pt-BR sem vazamento de termos técnicos internos na UI.

## Critérios de Aceite
- [x] Detecção ampliada cobrindo `UPDATE`/`DELETE` sem `WHERE`, `WHERE` sempre verdadeiro, comandos precedidos por `WITH`, `DROP`/`TRUNCATE` e múltiplas instruções.
- [x] Políticas diferenciadas por ambiente configuráveis nas Configurações (`REC-009`) e sobrescrevíveis por conexão.
- [x] Ação **"Estimar linhas afetadas"** executando contagem somente leitura segura antes de confirmar.
- [x] Confirmação reforçada e bloqueio de execução funcionando conforme a política ativa.
- [x] Paridade visual nos modos Clean, Dark e Modo Dev usando apenas tokens CSS e `<Tooltip>` oficial.
- [x] Validações de `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` com 0 erros.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- `RF-001` (ambientes de conexão), `RF-003` (Editor SQL e `detectDestructiveSql`), `REC-009` (seção Segurança em Configurações) e complementaridade com `REC-014` (controle transacional).

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_015_protecao_comandos_destrutivos.md](../../recursos_implementados/rec_015_protecao_comandos_destrutivos.md)
- **Ideia de Origem:** [IDEIA-011: Proteção Avançada contra Comandos Destrutivos e Alterações em Massa](../../novas_ideias/registro_ideias.md#ideia-011)
- **Requisito Funcional:** [RF-020](../../especificacao_geral_sistema.md#6-matriz-de-rastreabilidade-de-requisitos-funcionais)
