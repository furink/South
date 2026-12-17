import type { VersaoRelease } from '../../../shared/releases';

export const VERSAO_ATUAL = '1.0.0';

export const RELEASES_DATA: VersaoRelease[] = [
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
