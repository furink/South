import type { VersaoRelease } from '../../../shared/releases';

export const VERSAO_ATUAL = '1.6.0';

export const RELEASES_DATA: VersaoRelease[] = [
  {
    versao: '1.6.0',
    data: '30-12-2026',
    titulo: 'Edição Completa na Grade, Comparador de Abas, Importação de Conexões e Organização por Grupos',
    destaque:
      'A versão 1.6.0 do South transforma a Grade de Resultados em um ambiente completo de análise e manutenção de dados, com modos de cursor dedicados, destaque automático de valores iguais, painéis auxiliares de cálculo e visualização de células, edição direta com inserção, duplicação e exclusão de registros e comparador visual entre duas abas. Também facilita o dia a dia na gestão de ambientes com a importação de conexões de outros clientes de banco de dados, exibição do grupo da conexão na tela principal e grupos colapsáveis no menu lateral.',
    itens: [
      {
        tipo: 'recurso',
        titulo: 'Modos de Operação do Cursor na Grade de Resultados (REC-046)',
        descricao:
          'Controle segmentado [Padrão | Pan | Seleção] na barra da grade, com seleção múltipla por faixa ou alternada, rolagem por arraste (incluindo Pan temporário com Espaço ou botão do meio do mouse) e cópia inteligente como Tabela formatada, Tabela com cabeçalho, IN (...), CSV, JSON, Tabela Markdown e INSERT.',
      },
      {
        tipo: 'recurso',
        titulo: 'Destaque de Valores Iguais na Grade de Resultados (REC-047)',
        descricao:
          'Ao selecionar uma única célula, todas as demais células visíveis com o mesmo valor são realçadas automaticamente em todas as colunas (ignorando valores vazios ou nulos), com contador discreto de ocorrências na barra da grade.',
      },
      {
        tipo: 'recurso',
        titulo: 'Painel de Cálculo de Células Selecionadas (REC-048)',
        descricao:
          'Painel lateral auxiliar acoplado (com opção de destacar em widget flutuante) que detecta automaticamente o tipo de dado e calcula em tempo real Contagem, Distintos, Soma, Média, Mínimo, Máximo, Mediana, Moda e Nulos.',
      },
      {
        tipo: 'recurso',
        titulo: 'Painel de Visualização e Formatação de Valor de Célula (REC-049)',
        descricao:
          'Aba Valor no painel auxiliar da grade para inspecionar, formatar (automático ou manual), pesquisar e copiar em detalhe o conteúdo da célula ativa.',
      },
      {
        tipo: 'recurso',
        titulo: 'Edição Inline de Registros na Grade de Resultados (REC-050)',
        descricao:
          'Edição direta de células existentes com indicador claro de Editável ou Somente Leitura (com o motivo em tooltip), armazenamento local pendente antes da gravação, prévia SQL (Ver SQL), botões Salvar e Cancelar, aviso de pendências ao sair e integração com o controle de transações e proteções de Produção.',
      },
      {
        tipo: 'recurso',
        titulo: 'Comparador Visual de Resultados entre Duas Abas (REC-051)',
        descricao:
          'Modal amplo que compara lado a lado os resultados de duas abas abertas (mesmo de conexões ou bases diferentes), destacando linhas iguais, modificadas, adicionadas e removidas, com pareamento por índice ou chave, filtro Somente diferenças, exportação de resumo e inspeção detalhada de valores.',
      },
      {
        tipo: 'recurso',
        titulo: 'Inserção, Duplicação e Exclusão de Linhas na Grade de Resultados (REC-052)',
        descricao:
          'Ciclo completo de manutenção de registros diretamente na grade, permitindo inserir novas linhas, duplicar ou excluir registros existentes com confirmação em lote e prévia SQL unificada (DELETE, UPDATE e INSERT).',
      },
      {
        tipo: 'recurso',
        titulo: 'Importação de Conexões de Outros Clientes de SGBD (REC-053)',
        descricao:
          'Assistente para importar conexões a partir de detecção local (como DBeaver, sem tentar ler cofres de credenciais externos), arquivos exportados, arquivos .env, docker-compose.yml e cadeias de conexão (Connection Strings), gravando segredos com segurança no cofre do aplicativo.',
      },
      {
        tipo: 'recurso',
        titulo: 'Exibir o Grupo da Conexão na Tela Principal (REC-054)',
        descricao:
          'Exibe o grupo da conexão no resumo da tela principal e no cabeçalho da sessão ativa, com selo de ambiente, alternância rápida entre conexões do mesmo grupo, cópia rápida de metadados e teste rápido de conectividade.',
      },
      {
        tipo: 'recurso',
        titulo: 'Grupos de Conexões Colapsáveis no Menu Lateral (REC-055)',
        descricao:
          'Permite recolher e expandir grupos individualmente com memorização do estado, indicador de conexões ativas em grupos recolhidos, botão global para recolher ou expandir todos, expansão automática durante buscas, Modo Foco de Grupo (Alt+Clique) e Modo Lista Compacta.',
      },
    ],
  },
  {
    versao: '1.5.0',
    data: '29-12-2026',
    titulo: 'Modo Script, Autocomplete Assistido de JOIN e Auto-Refresh com Live Diff',
    destaque:
      'A versão 1.5.0 do South introduz a execução sequencial de instruções (Modo Script) com resumo consolidado, retomada após falha e suporte a Dry-Run, além de autocomplete assistido com geração automática de aliases e sugestão da condição ON em JOIN. Também entrega monitoramento contínuo via Auto-Refresh somente leitura com destaque visual de alterações (Live Diff), alertas nativos do sistema operacional para transações pendentes e novos atalhos de produtividade no Editor SQL (clonar/mover/excluir linhas, indentação/recuo com Smart Backspace e formatação automática ao executar).',
    itens: [
      {
        tipo: 'recurso',
        titulo: 'Criação Automática de Alias de Tabela no Autocomplete (REC-036)',
        descricao:
          'Ao selecionar uma tabela em cláusulas FROM ou JOIN, gera automaticamente um alias sem colidir com palavras reservadas SQL ou aliases já declarados, deixando-o selecionado para troca rápida e com formato configurável (Iniciais ou Prefixo curto).',
      },
      {
        tipo: 'recurso',
        titulo: 'Sugestão Automática da Condição ON em JOIN (REC-037)',
        descricao:
          'Sugere a condição ON logo após declarar um JOIN, aproveitando aliases da instrução, metadados de chaves estrangeiras ou heurística de colunas correspondentes (_id / id_).',
      },
      {
        tipo: 'recurso',
        titulo: 'Execução Sequencial de Instruções — Modo Script (REC-038)',
        descricao:
          'Executa múltiplas instruções SQL em sequência (Ctrl+Shift+Enter) com suporte a blocos $$ (PostgreSQL) e separador GO (MSSQL), propagação automática de USE <banco>, resumo clicável por etapa, salto para a linha com erro, modo Tudo-ou-Nada, Prévia Segura (Dry-Run) e retomada a partir da etapa N ou do cursor.',
      },
      {
        tipo: 'recurso',
        titulo: 'Clonar, Mover e Excluir Linhas por Atalhos (REC-039)',
        descricao:
          'Atalhos no Editor SQL para clonar (Ctrl+Alt+↑/↓ e Shift+Alt+↑/↓), mover (Alt+↑/↓) e excluir (Ctrl+D / Cmd+D) linhas ou blocos selecionados, preservando \\r\\n/\\n, coluna do cursor e histórico atômico de Desfazer/Refazer.',
      },
      {
        tipo: 'recurso',
        titulo: 'Formatação Automática de Consulta SQL ao Executar (REC-040)',
        descricao:
          'Opção configurável nas Configurações do Editor para formatar automaticamente a seleção ou o script completo ao executar manualmente, preservando o SQL original como fallback e ignorando execuções de Auto-Refresh.',
      },
      {
        tipo: 'recurso',
        titulo: 'Limpar ou Fechar a Grade de Resultados (REC-041)',
        descricao:
          'Ação rápida na barra da grade (Ctrl+Shift+L) para limpar resultados, erros e resumo do Modo Script sem perder o SQL ou eventual transação aberta, com recolhimento opcional da grade (Foco Total no Editor) e auto-revelação ao executar nova consulta.',
      },
      {
        tipo: 'recurso',
        titulo: 'Atualização Automática de Consultas — Auto-Refresh com Live Diff (REC-042)',
        descricao:
          'Recarregamento periódico configurável por aba com trava allowlist somente leitura (bloqueando SELECT ... INTO e comandos de escrita/procedimentos), backpressure, pausa automática ao ocultar a janela/desconectar/limpar resultados e destaque visual temporário de células alteradas e linhas novas (Live Diff).',
      },
      {
        tipo: 'recurso',
        titulo: 'Aviso de Transação Pendente via Notificação do SO (REC-043)',
        descricao:
          'Emite notificações nativas ao perder foco ou minimizar para a bandeja enquanto houver transação pendente de COMMIT/ROLLBACK (com destaque para Produção e clique que foca diretamente a aba), além de reforço no menu da bandeja e badge persistente na barra de tarefas/dock.',
      },
      {
        tipo: 'recurso',
        titulo: 'Modos de Efeito Visual do Live Diff (REC-044)',
        descricao:
          'Cinco estilos configuráveis (Fixo, Piscar suave, Flash gradual, Borda discreta e Desativado) com pré-visualização ao vivo nas Configurações, alternância rápida na grade, suporte a prefers-reduced-motion e tooltip Antes → Depois com delta numérico nas células alteradas.',
      },
      {
        tipo: 'recurso',
        titulo: 'Avançar/Recuar Indentação e Smart Backspace no Editor SQL (REC-045)',
        descricao:
          'Atalhos Ctrl+]/Ctrl+[ (Cmd+]/Cmd+[, com suporte nativo ABNT2), Tab em blocos multi-linha (sem apagar seleção) e Shift+Tab, usando sempre indentRainbowStep, com Snap to Indent Grid, preservação de linhas vazias em bloco, remoção de \\t inicial ao recuar e Smart Backspace na área de indentação.',
      },
    ],
  },
  {
    versao: '1.4.0',
    data: '28-12-2026',
    titulo: 'Editor SQL Avançado, Produtividade e Ergonomia de Conexões',
    destaque:
      'A versão 1.4.0 do South eleva a experiência no Editor SQL com histórico independente de Desfazer/Refazer por aba, layout configurável (vertical, horizontal e invertido), destaque semântico de sintaxe, coloração de níveis de indentação (Indent-Rainbow), cursor personalizado por ambiente, atalhos de comentário (Ctrl+/ e Ctrl+Shift+/), fechamento automático de delimitadores (Auto-Close) e autocomplete mais inteligente com suporte a aliases, sugestões cross-database e seleção inline da base ativa.',
    itens: [
      {
        tipo: 'recurso',
        titulo: 'Campo Banco de Dados Vazio por Padrão (REC-026)',
        descricao:
          'Novas conexões passam a ser criadas sem exigir um banco fixo pré-definido, facilitando o trabalho em servidores com múltiplas bases.',
      },
      {
        tipo: 'recurso',
        titulo: 'Autocomplete Contextual de Aliases (REC-027)',
        descricao:
          'Reconhecimento de aliases declarados em FROM, JOIN, subconsultas e CTEs, inserindo <alias>. e reabrindo automaticamente as sugestões de colunas.',
      },
      {
        tipo: 'recurso',
        titulo: 'Destaque de Sintaxe Semântico no Editor SQL (REC-028)',
        descricao:
          'Realce visual diferenciado para palavras-chave, tabelas, aliases, colunas, ocorrências sob o cursor e alerta sutil para aliases não declarados.',
      },
      {
        tipo: 'recurso',
        titulo: 'Coloração de Níveis de Indentação — Indent-Rainbow (REC-029)',
        descricao:
          'Faixas suaves em sequência de arco-íris a partir da coluna 0, com passo configurável, controle de intensidade e sinalização de desalinhamento.',
      },
      {
        tipo: 'recurso',
        titulo: 'Customização do Estilo e Cor do Cursor por Ambiente (REC-030)',
        descricao:
          'Seis estilos de cursor, três modos de piscar, destaque da linha ativa e cor dinâmica por ambiente (Desenvolvimento, Homologação e Produção) com pré-visualização nas Configurações.',
      },
      {
        tipo: 'recurso',
        titulo: 'Desfazer (Ctrl+Z) e Refazer (Ctrl+Y) por Aba (REC-031)',
        descricao:
          'Pilha de histórico independente por aba com coalescência de digitação, restauração do cursor/seleção e botões discretos na toolbar.',
      },
      {
        tipo: 'recurso',
        titulo: 'Layout Configurável do Editor SQL e Grade de Resultados (REC-032)',
        descricao:
          'Modos Vertical, Horizontal e Horizontal Invertido com proporções independentes, presets rápidos, compactação responsiva da toolbar, Auto-Stack em janelas estreitas e atalho Ctrl+Alt+L.',
      },
      {
        tipo: 'recurso',
        titulo: 'Atalho de Comentários no Editor SQL (REC-033)',
        descricao:
          'Ctrl+/ (Cmd+/) alterna comentários de linha (-- ) alinhados à menor indentação comum pulando linhas vazias (com suporte ABNT2 e fallback Ctrl+;); Ctrl+Shift+/ alterna comentários de bloco inline (/ ... /).',
      },
      {
        tipo: 'recurso',
        titulo: 'Fechamento Automático de Delimitadores e Aspas — Auto-Close (REC-034)',
        descricao:
          'Fechamento automático sincronizado com os padrões South (com espaço interno) e Clássico (compacto), crase condicional apenas em MySQL/MariaDB, Enter inteligente em agrupadores vazios, envolvimento de seleção, overtype consciente de espaço e remoção pareada com Backspace.',
      },
      {
        tipo: 'recurso',
        titulo: 'Aviso Orientativo e Seleção Inline de Base no Autocomplete (REC-035)',
        descricao:
          'Sinalização preventiva "Selecionar base" na toolbar, seleção inline da base no popup com recarga automática, sugestões cross-database em FROM/JOIN com carregamento sob demanda de tabelas, supressão inteligente com USE <banco>; ou qualificador explícito e estados vazios orientativos para alias/tabela não localizado ou aba sem conexão.',
      },
      {
        tipo: 'correcao',
        titulo: 'Mensagens de Erro na Criação/Teste de Conexões (BUG-003)',
        descricao:
          'Exibição mais clara e amigável de falhas ao testar ou conectar em servidores de banco de dados.',
      },
      {
        tipo: 'correcao',
        titulo: 'Ordenação de Conexões no Menu Lateral (BUG-004)',
        descricao:
          'Correção da inconsistência na ordenação das conexões exibidas na barra lateral.',
      },
    ],
  },
  {
    versao: '1.3.0',
    data: '21-12-2026',
    titulo: 'Janela, Zoom, Autocomplete Inteligente e Painéis Redimensionáveis',
    destaque:
      'A versão 1.3.0 do South entrega o pacote completo de melhorias de produtividade e usabilidade: preferências de comportamento da janela (iniciar maximizado e bandeja do sistema), instância única com foco automático, controle de zoom geral persistente, redimensionamento de painéis por arraste, indicador de ambiente com tooltip enriquecida na barra lateral recolhida e um salto na inteligência do editor SQL com busca difusa (fuzzy matching), adaptação de caixa no padrão South e indentação automática contextual.',
    itens: [
      {
        tipo: 'recurso',
        titulo: 'Preferências de Comportamento da Janela (REC-018)',
        descricao:
          'Opções em Configurações → Geral para iniciar o aplicativo maximizado e minimizar para a bandeja do sistema, preservando a preferência entre sessões.',
      },
      {
        tipo: 'recurso',
        titulo: 'Instância Única com Foco na Janela Principal (REC-019)',
        descricao:
          'Impede múltiplas instâncias simultâneas do aplicativo; ao tentar abrir novamente, a janela principal existente é restaurada e trazida para o primeiro plano.',
      },
      {
        tipo: 'recurso',
        titulo: 'Controle de Zoom Geral da Aplicação (REC-020)',
        descricao:
          'Ajuste de escala de toda a interface por atalhos de teclado e pela tela de Configurações, com limites seguros e persistência automática.',
      },
      {
        tipo: 'recurso',
        titulo: 'Adaptação da Caixa de Palavras-Chave no Autocomplete (REC-021)',
        descricao:
          'As sugestões de palavras-chave do autocomplete SQL passam a seguir automaticamente o padrão de formatação configurado (Clássico ou South).',
      },
      {
        tipo: 'recurso',
        titulo: 'Busca Parcial e Difusa no Autocomplete SQL (REC-022)',
        descricao:
          'Novo mecanismo de fuzzy matching nas sugestões do editor, permitindo encontrar tabelas, colunas e comandos mesmo digitando apenas parte do nome.',
      },
      {
        tipo: 'recurso',
        titulo: 'Indentação Automática Contextual no Editor SQL (REC-023)',
        descricao:
          'Ao pressionar Enter, o editor mantém ou ajusta automaticamente a indentação conforme o contexto da instrução, com opção de ativar/desativar nas Configurações.',
      },
      {
        tipo: 'recurso',
        titulo: 'Indicador de Ambiente e Tooltip Enriquecida na Barra Recolhida (REC-024)',
        descricao:
          'No modo compacto da barra lateral, cada conexão exibe indicador visual de ambiente (Desenvolvimento, Homologação ou Produção) e tooltip completa com grupo, banco, status, motor e servidor.',
      },
      {
        tipo: 'recurso',
        titulo: 'Redimensionamento de Painéis por Arraste (REC-025)',
        descricao:
          'Divisores arrastáveis entre conexões, editor SQL, grade de resultados e explorador de objetos, com limites mínimos/máximos e persistência das proporções.',
      },
    ],
  },
  {
    versao: '1.2.1',
    data: '19-12-2026',
    titulo: 'Restauração do Pacote de Melhorias do Editor e Correção da Atualização Automática',
    destaque:
      'A versão 1.2.1 é uma atualização de manutenção do South que restaura o pacote de melhorias do editor SQL e corrige o comportamento da atualização automática.',
    itens: [
      {
        tipo: 'melhoria',
        titulo: 'Pacote de Melhorias do Editor',
        descricao:
          'Restauração dos recursos e aprimoramentos do editor SQL da linha 1.2.x.',
      },
      {
        tipo: 'correcao',
        titulo: 'Atualização Automática',
        descricao:
          'Correção no fluxo de verificação e aplicação de atualizações automáticas.',
      },
    ],
  },
  {
    versao: '1.2.0',
    data: '18-12-2026',
    titulo: 'Controle de Transações, Proteção Destrutiva e Autocomplete Inteligente',
    destaque:
      'A versão 1.2.0 aprimora a produtividade e a segurança operacional no editor SQL do South. Agora cada aba conta com seletor independente de base de dados ativa e controle explícito de transações, além de proteção reforçada contra comandos destrutivos, autocomplete contextual inteligente e padrões de formatação SQL consistentes.',
    itens: [
      {
        tipo: 'recurso',
        titulo: 'Seletor de Base de Dados Ativa por Aba (REC-013)',
        descricao:
          'Permite alternar a base de dados em uso diretamente em cada aba de consulta, mantendo contexto independente e suporte completo nos adaptadores PostgreSQL, MySQL/MariaDB e MSSQL.',
      },
      {
        tipo: 'recurso',
        titulo: 'Controle de Transações por Aba (REC-014)',
        descricao:
          'Adição de modos e controles explícitos de transação por aba, permitindo confirmar ou reverter alterações com segurança antes de encerrar o trabalho.',
      },
      {
        tipo: 'recurso',
        titulo: 'Proteção contra Comandos Destrutivos (REC-015)',
        descricao:
          'Novo modal de confirmação para instruções sensíveis ou potencialmente destrutivas, ajudando a evitar alterações ou remoções acidentais de dados.',
      },
      {
        tipo: 'recurso',
        titulo: 'Autocomplete Contextual Inteligente (REC-016)',
        descricao:
          'Sugestões aprimoradas no editor SQL com base no contexto da instrução e nos objetos da base de dados ativa.',
      },
      {
        tipo: 'recurso',
        titulo: 'Padrões de Formatação SQL South (REC-017)',
        descricao:
          'Regras padronizadas de indentação, quebra de linha e legibilidade para formatação automática de consultas SQL.',
      },
      {
        tipo: 'melhoria',
        titulo: 'Campos de Seleção Pesquisáveis',
        descricao:
          'Melhoria na experiência de busca e seleção em listas suspensas de configurações e conexões.',
      },
      {
        tipo: 'correcao',
        titulo: 'Estabilidade Geral',
        descricao:
          'Ajustes de estabilidade no gerenciamento de abas, persistência de configurações e execução de consultas.',
      },
    ],
  },
  {
    versao: '1.1.0',
    data: '17-12-2026',
    titulo: 'Painel de Configurações, Auto-Update e Nova Identidade Visual',
    destaque:
      'A versão 1.1.0 traz uma evolução significativa na experiência de uso do South, com nova identidade visual, animação de abertura, painel completo de Configurações com busca integrada e suporte a atualizações automáticas. Além disso, a área de trabalho ficou mais flexível com o menu lateral recolhível, explorador de objetos ocultável à direita, seletor pesquisável de bancos de dados e novas opções de tema por horário.',
    itens: [
      {
        tipo: 'recurso',
        titulo: 'Tooltips Estilizadas (REC-001)',
        descricao:
          'Substituição das tooltips nativas por componente estilizado com tokens CSS nos modos Clean e Dark e posicionamento inteligente.',
      },
      {
        tipo: 'recurso',
        titulo: 'Identidade Visual e Ícones (REC-002)',
        descricao:
          'Novo logotipo, ícones da janela e da bandeja do sistema para todas as plataformas.',
      },
      {
        tipo: 'recurso',
        titulo: 'Indicadores de Ambiente de Desenvolvimento (REC-003)',
        descricao:
          'Sinalização visual dedicada para diferenciar instâncias em desenvolvimento da versão final.',
      },
      {
        tipo: 'recurso',
        titulo: 'Menu Lateral Colapsável (REC-004)',
        descricao:
          'Barra lateral de conexões recolhível para ampliar a área útil do editor e dos resultados.',
      },
      {
        tipo: 'recurso',
        titulo: 'Seletor de Tema no Rodapé (REC-005)',
        descricao:
          'Novo dropdown no rodapé com suporte explícito à opção de seguir o tema do sistema operacional.',
      },
      {
        tipo: 'recurso',
        titulo: 'Tema Automático por Horário (REC-006)',
        descricao:
          'Alternância automática entre os modos Clean e Dark conforme o horário configurado.',
      },
      {
        tipo: 'recurso',
        titulo: 'Explorador de Objetos Ocultável à Direita (REC-007)',
        descricao:
          'Reposicionamento do explorador de objetos para a lateral direita com botão para ocultar e exibir sob demanda.',
      },
      {
        tipo: 'recurso',
        titulo: 'Combobox Pesquisável de Bancos de Dados (REC-008)',
        descricao:
          'Seletor com busca integrada no modal de conexão para listar e escolher bancos disponíveis diretamente do servidor.',
      },
      {
        tipo: 'recurso',
        titulo: 'Página de Configurações do Sistema (REC-009)',
        descricao:
          'Tela dedicada de preferências com categorias organizadas, pesquisa rápida e aplicação imediata no editor, tema e explorador.',
      },
      {
        tipo: 'recurso',
        titulo: 'Atualização Automática (REC-010)',
        descricao:
          'Verificação, download e instalação automática de novas versões publicadas no GitHub Releases, com acompanhamento na tela de Configurações.',
      },
      {
        tipo: 'recurso',
        titulo: 'Modal de Novidades da Versão (REC-011)',
        descricao:
          'Janela interativa exibida após atualizações para apresentar os principais recursos e melhorias de cada versão.',
      },
      {
        tipo: 'recurso',
        titulo: 'Animação de Abertura (REC-012)',
        descricao:
          'Tela de boas-vindas animada na inicialização do aplicativo com transição suave para a área de trabalho.',
      },
    ],
  },
  {
    versao: '1.0.0',
    data: '16-12-2026',
    titulo: 'Lançamento Inicial (MVP South)',
    destaque:
      'O South v1.0.0 marca a entrega inicial do cliente desktop para PostgreSQL, MySQL / MariaDB e SQL Server, com interface leve, modos Clean e Dark, proteção nativa de credenciais e carregamento rápido mesmo em bases extensas.',
    itens: [
      {
        tipo: 'recurso',
        titulo: 'Gerenciador de Conexões Multi-banco',
        descricao:
          'Cadastre, edite, duplique e organize conexões por ambiente (Desenvolvimento, Homologação e Produção), com suporte a conexão criptografada, túnel SSH e teste com latência.',
        detalhe: 'Compatível com PostgreSQL, MySQL / MariaDB e SQL Server.',
      },
      {
        tipo: 'recurso',
        titulo: 'Navegador Hierárquico de Objetos e Inspeção',
        descricao:
          'Explore esquemas, tabelas, views, colunas, índices e gatilhos sob demanda, com painel dedicado para visualização da estrutura e cópia rápida da definição.',
      },
      {
        tipo: 'recurso',
        titulo: 'Editor SQL com Múltiplas Abas',
        descricao:
          'Trabalhe com abas independentes por conexão, destaque de sintaxe, formatação automática, sugestões contextuais, execução parcial ou total e cancelamento em andamento.',
      },
      {
        tipo: 'recurso',
        titulo: 'Grade de Resultados Ágil',
        descricao:
          'Visualize retornos em tabela com cabeçalho fixo, tempo de execução, contagem de registros e limite configurável de linhas.',
      },
      {
        tipo: 'melhoria',
        titulo: 'Modos Claro (Clean) e Escuro (Dark)',
        descricao:
          'Alternância instantânea entre tema claro e escuro com detecção automática da preferência do sistema operacional e persistência local.',
      },
      {
        tipo: 'melhoria',
        titulo: 'Proteção de Credenciais e Travas de Produção',
        descricao:
          'Senhas e chaves ficam protegidas no cofre seguro do sistema operacional, com confirmação adicional antes de comandos críticos em conexões de Produção.',
      },
    ],
  },
];
