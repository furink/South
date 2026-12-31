---
tipo: especificacao
rec: REC-026
titulo: "Campo \"Banco de dados\" em branco por padrão ao criar nova conexão"
ideia:
  - IDEIA-041
rf:
  - RF-031
status: concluido
criado: 2026-12-21
atualizado: 2026-12-21
---
# Especificação: Campo "Banco de dados" em branco por padrão ao criar nova conexão

> **Esforço do Agente:** ⚡ Low  
> **Ideia de Origem:** `IDEIA-041`  
> **Requisito Funcional:** `RF-031`

## Visão Geral
Ao abrir o modal Nova Conexão, o campo Banco de dados passa a iniciar vazio (antes vinha preenchido com `postgres`), com texto orientativo que varia conforme o motor selecionado (PostgreSQL, MySQL/MariaDB, MSSQL). Mantém compatibilidade com a lista de bancos do combobox (REC-008).

## Requisitos Funcionais
| ID | Requisito | Prioridade |
|---|---|---|
| RF-031 | Campo "Banco de dados" em branco por padrão ao criar nova conexão | Alta |

## Requisitos Técnicos
- `ConnectionModal.tsx`: estado inicial `database: ''`; placeholder via `getDatabasePlaceholder(engine)` (`src/renderer/utils/databasePlaceholder.ts`).
- Mantém o `SearchableCombobox` (sem `title` nativo, sem `<select>`) e a validação existente.

## Interface / UX
- Campo vazio com placeholder dinâmico por motor; apenas tokens CSS existentes (Clean e Dark).

## Critérios de Aceite
- [x] Campo inicia vazio e placeholder muda conforme o motor.
- [x] Implementação de código finalizada e validada.
- [x] Validações de build e lint executadas com sucesso.
- [ ] Homologação aprovada pelo usuário.

## Dependências
- Nenhuma dependência externa impeditiva.

---

## Navegação do Recurso
- **Plano de Desenvolvimento:** [plano_desenvolvimento.md](plano_desenvolvimento.md)
- **Roteiro de Testes:** [testes.md](testes.md)
- **Registro de Implementação:** [rec_026_banco_dados_vazio_padrao.md](../../recursos_implementados/rec_026_banco_dados_vazio_padrao.md)
- **Ideia de Origem:** [IDEIA-041: Campo "Banco de dados" em branco por padrão ao criar nova conexão](../../novas_ideias/arquivo/ideias_026_a_050.md#ideia-041)
- **Requisito Funcional:** [RF-031](../../especificacao_geral_sistema.md#6-requisitos-funcionais)
