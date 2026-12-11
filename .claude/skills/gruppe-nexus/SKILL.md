---
name: gruppe-nexus
description: >
  Controla o ciclo de vida do Escritório Virtual GruppeNexus (servidor local e painel pixel art em http://localhost:3333).
  Funciona como um switch de ligar e desligar (ativar, desativar, alternar ou verificar status).
  Acionada quando o usuário usa o comando /gruppe-nexus ou pede para ligar, desligar, abrir ou verificar o status do escritório virtual.
  Aliases (somente Antigravity e linguagem natural): /nexus, /escritorio.
---
<!-- GERADO por scripts/sync_harness.mjs a partir de .agents/skills/gruppe-nexus/SKILL.md — NÃO EDITAR. Edite a fonte e execute: node .agents/bin/nexus.mjs sync -->

# Skill: Switch do Escritório Virtual GruppeNexus

Esta skill atua como o interruptor (**switch liga/desliga**) do **Escritório Virtual GruppeNexus**, gerenciando o ciclo de vida do servidor local em tempo real (`http://localhost:3333`), a abertura automática do navegador e a visualização dos agentes corporativos (`AGT-001 Alex Builder`, `AGT-002 Sofia Auditore`, `AGT-003 Helena Spec`, `AGT-004 Marcus Arch` e `AGT-005 Maya Design`).

---

## Quando Utilizar
- Quando o usuário executar o comando `/gruppe-nexus` (aliases `/nexus` ou `/escritorio`).
- Quando o usuário pedir para **ligar, ativar ou abrir** o escritório virtual.
- Quando o usuário pedir para **desligar, fechar ou desativar** o escritório virtual.
- Quando o usuário perguntar pelo **status** do escritório virtual (se está rodando ou parado).

---

## Procedimento de Execução pelo Agente

### 1. Identificar a Ação Desejada
- **Status:** Usuário perguntou se está ligado/desligado ou pediu status.
- **Ligar / Ativar:** Usuário pediu explicitamente para ligar ou abrir.
- **Desligar / Desativar:** Usuário pediu explicitamente para desligar ou fechar.
- **Toggle (Alternar):** Invocação direta de `/gruppe-nexus` sem argumento adicional (se estiver desligado, liga; se estiver ligado, desliga).

### 2. Execução Operacional

#### A. Para Consultar Status:
```bash
node .agents/bin/nexus.mjs escritorio -- status
```

#### B. Para Desligar (Off):
```bash
node .agents/bin/nexus.mjs escritorio -- stop
```

#### C. Para Ligar (On):
- **No Antigravity:** Iniciar o processo de suporte em background usando a ferramenta `run_command` com `CommandLine: "node .agents/bin/nexus.mjs escritorio -- start"`, `IsDaemon: true` e `WaitMsBeforeAsync: 500`. (O servidor abrirá automaticamente o navegador padrão em `http://localhost:3333`).
- **No Claude Code, Cursor ou Terminal CLI:** Executar `node .agents/bin/nexus.mjs escritorio -- start`.

#### D. Para Alternar (Toggle):
1. Verificar status com `node .agents/bin/nexus.mjs escritorio -- status`.
2. Se estiver `🟢 ATIVO`, executar o procedimento de **Desligar**.
3. Se estiver `🔴 DESATIVADO`, executar o procedimento de **Ligar**.

---

## Modelo de Resposta Obrigatório

### Quando Ativado:
```markdown
🏢 **Escritório Virtual GruppeNexus: 🟢 ATIVADO**

- **Painel em Tempo Real:** [http://localhost:3333](http://localhost:3333)
- **Personas Conectadas:**
  - 🛠️ `AGT-001 Alex Builder` (Engenheiro Construtor Full-Stack)
  - 🛡️ `AGT-002 Sofia Auditore` (Qualidade e Governança)
  - 📋 `AGT-003 Helena Spec` (Engenheira de Requisitos & PO)
  - 🏛️ `AGT-004 Marcus Arch` (Arquiteto de Software & Dados)
  - 🎨 `AGT-005 Maya Design` (Especialista em UX/UI & Acessibilidade)
- **Estado:** Monitorando `.agents/estado.json` via Server-Sent Events (SSE).
- **Para desligar:** use `/gruppe-nexus` novamente ou `node .agents/bin/nexus.mjs escritorio -- stop`.
```

### Quando Desativado:
```markdown
🏢 **Escritório Virtual GruppeNexus: 🔴 DESATIVADO**

- O servidor local na porta `3333` foi encerrado.
- Para reativar a qualquer momento, use `/gruppe-nexus` ou `node .agents/bin/nexus.mjs escritorio`.
```

### Quando Apenas Consultado o Status:
Exibir o status retornado pelo utilitário (`🟢 ATIVO` com link para `http://localhost:3333` ou `🔴 DESATIVADO`).

