---
name: documentacao-projeto
description: >
  Define a estrutura de documentação do projeto South (localização
  dos documentos em project_docs/, formatos de data e nomenclatura), mantém
  o glossário de siglas e termos técnicos e aplica o checklist de
  consistência após alterações na documentação. Acionada quando o usuário
  pede para atualizar o glossário, conferir formatos e nomenclatura,
  localizar onde um documento deve ficar ou revisar a consistência geral
  da documentação. Não trata o ciclo de vida de ideias, recursos e
  correções (registrar, promover, testar, concluir, reverter), que pertence
  a outras skills.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/documentacao-projeto/SKILL.md — NÃO EDITAR. Edite a fonte e execute: node .agents/bin/nexus.mjs sync -->

# Skill: Documentação do Projeto South

Esta skill define a estrutura da documentação do projeto, o procedimento de manutenção do glossário, as regras de formato e o checklist de consistência. Os procedimentos do fluxo de vida de ideias, recursos e correções **não** são definidos aqui: estão nas skills donas listadas na seção "Procedimentos do Fluxo de Vida".

## Localização dos Documentos

Todos os documentos ficam em `project_docs/` na raiz do workspace:

```
project_docs/
├── convencoes.md                     # Convenções e padrões
├── glossario.md                      # Glossário de siglas
├── checklist_master.md               # Checklist de acompanhamento
├── especificacao_geral_sistema.md    # Especificação técnica viva
├── INDEX.md                          # Mapa para o agente: o que ler, quando e como consultar sem ler inteiro
├── paineis/                          # Painéis do Obsidian (*.base); somente humano, o agente não lê
├── releases/                         # Notas de versão
├── planos/                           # Planos ativos de arquitetura, refatoração ou evolução do harness
├── historico_harness/                # Planos e avaliações históricas do harness já concluídos
├── novas_ideias/
│   ├── registro_ideias.md           # Roadmap unificado e seções de ideias ativas
│   └── arquivo/                     # Seções detalhadas de ideias terminais (faixas de 25 IDs)
│       └── ideias_XXX_a_YYY.md
├── novos_recursos/
│   └── rec_<xxx>_<nome_recurso>/    # Diretório por recurso (com prefixo REC de 3 dígitos)
│       ├── especificacao.md
│       ├── plano_desenvolvimento.md
│       └── testes.md                # Roteiro de testes e registro de ajustes na homologação
├── recursos_implementados/
│   └── rec_<xxx>_<nome_recurso>.md  # Registro de implementação (com prefixo REC de 3 dígitos)
└── correcoes/
    └── registro_correcoes.md        # Registro consolidado de correções de defeitos
```

A estrutura canônica e sua descrição completa estão na seção 2 do `project_docs/convencoes.md`. Os arquivos de recurso (`especificacao.md`, `plano_desenvolvimento.md`, `testes.md` e `recursos_implementados/rec_*.md`) começam com frontmatter YAML (seção 2.1 do `convencoes.md`). Arquivos de ideias (`registro_ideias.md` e `arquivo/ideias_*.md`) nunca devem ser lidos integralmente: consultas a status utilizam a tabela do roadmap e detalhes pontuais utilizam `grep -rn "^### IDEIA-nnn" project_docs/novas_ideias`.

## Procedimentos do Fluxo de Vida

Os passos detalhados de cada procedimento estão exclusivamente na skill dona. A legenda de status está na seção 3.1 do `project_docs/convencoes.md`.

| Procedimento | Skill dona |
|---|---|
| Registrar nova ideia | `ciclo-vida-recursos` — Fase 1 |
| Planejar ideias em pacote (`.alerta.yaml`, `📋 Planejada`, seção 8.3 da especificação geral) | `sincronizar-alerta-ideias` |
| Promover ideia a recurso | `ciclo-vida-recursos` — Fase 2 |
| Iniciar a fase de testes e homologação (`🧪 Em Testes`) | `ciclo-vida-recursos` — Fase 2.5 |
| Registrar recurso implementado (`✅ Concluído`) | `ciclo-vida-recursos` — Fase 3 |
| Registrar e resolver correção de defeito (Bugfix / Hotfix) | `ciclo-vida-recursos` — Fase 4 |
| Congelar, despromover ou abandonar recurso | `reverter-recurso` |

## Procedimento: Atualizar Glossário

Ao encontrar qualquer sigla (2 ou mais letras maiúsculas) ou nome de tecnologia, protocolo ou padrão usado como termo técnico novo na documentação:

1. **Ler** `project_docs/glossario.md`
2. **Verificar** se o termo já existe no índice alfabético ou se consta da lista **Siglas Dispensadas** (unidades, formatos de arquivo, palavras-chave SQL, verbos HTTP, identificadores do projeto etc.), caso em que não precisa de entrada
3. Se não existir, **adicionar** na posição alfabética correta com:
   - Sigla/Termo, Descrição, Aplicação no Projeto
4. **Salvar** o arquivo

## Regras de Formato

- **Datas em documentos:** `DD-MM-YYYY`
- **Datas em nomes de arquivo:** `YYYY-MM-DD`
- **Nomenclatura de arquivos/diretórios:** `snake_case` em português
- **Idioma:** Português brasileiro
- **Sempre atualizar** a data de "Última atualização" no cabeçalho dos documentos modificados. Nos arquivos de recurso, o equivalente é o campo `atualizado` do frontmatter, em ISO (`YYYY-MM-DD`); é a única exceção ao formato `DD-MM-YYYY` (seção 1 do `convencoes.md`)
- **Status de recurso:** nunca editar o campo `status` da especificação à mão; alterar o checklist e executar `npm run sync:status`
- **Próximos identificadores (REC, RF, IDEIA):** nunca adivinhar ou consultar apenas a lista ativa; executar `npm run proximo-id` (garante unicidade incluindo cancelados, backups e arquivos históricos)

## Checklist de Consistência

Após qualquer modificação na documentação, verificar:

- [ ] `glossario.md` contém todas as siglas usadas?
- [ ] `checklist_master.md` reflete o estado atual?
- [ ] `especificacao_geral_sistema.md` está atualizado?
- [ ] Datas estão no formato correto?
- [ ] Novos arquivos seguem a nomenclatura `snake_case`?
- [ ] `npm run audit:frontmatter` e `npm run sync:status -- --check` sem erros (quando arquivos de recurso foram alterados)?

---

## Exemplo de Uso

> **Comando do Usuário:**
> "atualizar o glossário com as siglas usadas na ideia de transcrição de reuniões"

## Saída Esperada

> ```
> ✅ Glossário atualizado em `project_docs/glossario.md`:
>
> - **Adicionado:** STT — Speech-to-Text, conversão de fala em texto (transcrição de reuniões)
> - **Já existente:** IA, Pré-OS
>
> Ordem alfabética conferida; cabeçalho "Última atualização" ajustado para 08-11-2026.
> ```
