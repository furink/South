export type SettingsSectionId = 'general' | 'editor' | 'security' | 'backup';

export interface SettingsSectionMeta {
  id: SettingsSectionId;
  label: string;
  description: string;
}

export interface SettingsCardMeta {
  id: string;
  sectionId: SettingsSectionId;
  title: string;
  description: string;
  keywords: readonly string[];
}

export interface SettingsSearchResult {
  matchedCardIds: Set<string>;
  matchedSectionIds: Set<SettingsSectionId>;
  countBySection: Record<SettingsSectionId, number>;
  totalMatches: number;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: 'general',
    label: 'Geral',
    description: 'Aparência do sistema, inicialização e atualizações do aplicativo.',
  },
  {
    id: 'editor',
    label: 'Editor SQL & Formatador',
    description: 'Estilo de formatação, fonte monoespaçada e limite padrão de registros.',
  },
  {
    id: 'security',
    label: 'Segurança & Banco de Dados',
    description: 'Proteção contra comandos destrutivos e alertas por ambiente.',
  },
  {
    id: 'backup',
    label: 'Dados & Backup',
    description: 'Cópia de segurança de preferências, limpeza de cache e restauração.',
  },
] as const;

export const SETTINGS_CARDS: readonly SettingsCardMeta[] = [
  {
    id: 'general-theme',
    sectionId: 'general',
    title: 'Aparência e Tema',
    description: 'Escolha entre o modo claro, escuro ou alternância automática por horário.',
    keywords: ['tema', 'clean', 'dark', 'auto', 'claro', 'escuro', 'horário', 'aparência'],
  },
  {
    id: 'general-startup',
    sectionId: 'general',
    title: 'Comportamento ao Iniciar',
    description: 'Defina a exibição da tela de abertura e do resumo de novidades ao abrir o aplicativo.',
    keywords: ['abertura', 'iniciar', 'novidades', 'inicialização', 'boas-vindas'],
  },
  {
    id: 'general-window',
    sectionId: 'general',
    title: 'Comportamento da Janela',
    description: 'Configure a abertura maximizada, memória de posição e o envio para a bandeja do sistema ao fechar.',
    keywords: [
      'maximizado',
      'janela',
      'bandeja',
      'fechar',
      'monitor',
      'posicao',
      'tamanho',
      'segundo plano',
    ],
  },
  {
    id: 'general-zoom',
    sectionId: 'general',
    title: 'Zoom da Interface',
    description: 'Ajuste a escala geral de leitura do aplicativo entre 75% e 150%.',
    keywords: ['zoom', 'escala', 'tamanho', 'interface', 'atalho', 'percentual', 'aumentar', 'diminuir'],
  },
  {
    id: 'general-updates',
    sectionId: 'general',
    title: 'Atualizações do Aplicativo',
    description: 'Controle a verificação automática de novas versões disponíveis para o South.',
    keywords: ['atualização', 'versão', 'verificar', 'atualizações', 'novas versões'],
  },
  {
    id: 'editor-typography',
    sectionId: 'editor',
    title: 'Tipografia do Editor',
    description: 'Configure a fonte monoespaçada e o tamanho do texto no editor e na grade de resultados.',
    keywords: [
      'fonte',
      'tamanho',
      'monoespaçada',
      'jetbrains',
      'fira',
      'cascadia',
      'consolas',
      'letra',
      'zoom',
      'scroll',
      'ctrl',
    ],
  },
  {
    id: 'editor-limits',
    sectionId: 'editor',
    title: 'Limite Padrão de Linhas',
    description: 'Define a quantidade máxima inicial de registros carregados em cada nova aba de consulta.',
    keywords: ['limite', 'linhas', 'registros', 'consulta', 'paginação', 'aba'],
  },
  {
    id: 'editor-formatter',
    sectionId: 'editor',
    title: 'Formatador SQL, Destaque de Sintaxe e Pré-visualização',
    description:
      'Escolha o estilo de organização e o destaque de sintaxe (Semântico ou Clássico) das consultas SQL com pré-visualização em tempo real.',
    keywords: [
      'formatador',
      'formatação',
      'clássico',
      'south',
      'destaque',
      'sintaxe',
      'semantico',
      'semântico',
      'cores',
      'realce',
      'alias',
      'aliases',
      'tabela',
      'coluna',
      'recuo',
      'indentacao',
      'indentação',
      'enter',
      'quebra',
      'linha',
      'automatica',
      'automática',
      'auto-close',
      'fechamento',
      'parenteses',
      'parênteses',
      'aspas',
      'delimitadores',
      'crase',
      'comentario',
      'comentário',
      'apelido',
      'auto-alias',
      'iniciais',
      'prefixo',
      'join',
      'autocomplete',
      'sugestao',
      'sugestão',
      'executar',
      'auto-format',
      'autoformat',
      'formatar ao executar',
      'preview',
      'sql',
    ],
  },
  {
    id: 'editor-indent-rainbow',
    sectionId: 'editor',
    title: 'Coloração de Indentação (Arco-íris)',
    description:
      'Destaca os níveis de indentação a partir da coluna 0 com faixas suaves em sequência de arco-íris e sinaliza desalinhamentos.',
    keywords: [
      'indentacao',
      'indentação',
      'arco-iris',
      'arco-íris',
      'rainbow',
      'niveis',
      'níveis',
      'espacos',
      'espaços',
      'desalinhada',
      'intensidade',
      'suave',
      'normal',
      'vibrante',
      'guia',
      'guias',
      'linhas guia',
      'faixas',
      'editor',
    ],
  },
  {
    id: 'editor-cursor',
    sectionId: 'editor',
    title: 'Estilo e Cor do Cursor do Editor',
    description:
      'Personalize o formato e animação do cursor e identifique automaticamente o ambiente da conexão pela cor.',
    keywords: [
      'cursor',
      'caret',
      'linha',
      'bloco',
      'sublinhado',
      'contorno',
      'piscar',
      'suave',
      'solido',
      'sólido',
      'ambiente',
      'dev',
      'homolog',
      'prod',
      'desenvolvimento',
      'homologacao',
      'producao',
      'linha ativa',
      'preview',
    ],
  },
  {
    id: 'editor-workspace-layout',
    sectionId: 'editor',
    title: 'Layout da Área de Consultas (Editor e Resultados)',
    description:
      'Define o posicionamento padrão entre o Editor SQL e a Grade de Resultados em novas abas.',
    keywords: [
      'layout',
      'orientacao',
      'orientação',
      'vertical',
      'horizontal',
      'invertido',
      'lado a lado',
      'painel',
      'paineis',
      'painéis',
      'editor',
      'grade',
      'resultados',
      'divisao',
      'divisão',
      'widescreen',
      'foco total',
      'recolher',
      'auto-revelacao',
      'auto-revelação',
      'limpar grade',
      'limpar resultados',
      'esconder grade',
    ],
  },
  {
    id: 'editor-live-diff',
    sectionId: 'editor',
    title: 'Efeito Visual do Live Diff (Auto-Refresh)',
    description:
      'Define como células alteradas e linhas novas são destacadas na grade durante a atualização automática de consultas.',
    keywords: [
      'live diff',
      'diff',
      'auto-refresh',
      'efeito',
      'animacao',
      'animação',
      'flash',
      'piscar',
      'fixo',
      'solido',
      'sólido',
      'borda',
      'desativado',
      'realce',
      'alteracoes',
      'alterações',
      'preview',
    ],
  },
  {
    id: 'editor-match-highlight',
    sectionId: 'editor',
    title: 'Efeito Visual no Destaque de Valores Iguais',
    description:
      'Define como as ocorrências iguais à célula selecionada são destacadas na grade de resultados, com opção de seguir o mesmo efeito do Auto-Refresh.',
    keywords: [
      'destaque',
      'valores iguais',
      'ocorrencias',
      'ocorrências',
      'iguais',
      'ancora',
      'âncora',
      'efeito',
      'animacao',
      'animação',
      'auto-refresh',
      'seguir',
      'flash',
      'piscar',
      'fixo',
      'solido',
      'sólido',
      'borda',
      'desativado',
      'grade',
      'resultados',
      'preview',
    ],
  },
  {
    id: 'editor-grid-copy',
    sectionId: 'editor',
    title: 'Estilo Padrão de Cópia na Grade (Ctrl+C)',
    description:
      'Escolha o formato aplicado automaticamente ao copiar células ou linhas da Grade de Resultados com Ctrl+C.',
    keywords: [
      'copiar',
      'copia',
      'cópia',
      'ctrl+c',
      'ctrl+shift+c',
      'grade',
      'resultados',
      'tabela',
      'cabecalho',
      'cabeçalho',
      'csv',
      'tsv',
      'json',
      'markdown',
      'insert',
      'clausula in',
      'texto puro',
      'celula unica',
      'célula única',
      'preview',
    ],
  },
  {
    id: 'security-destructive',
    sectionId: 'security',
    title: 'Proteção contra Comandos Destrutivos',
    description:
      'Define políticas por ambiente para alterações em lote, comandos sem filtro e remoção estrutural.',
    keywords: [
      'segurança',
      'confirmação',
      'destrutivo',
      'desenvolvimento',
      'homologação',
      'produção',
      'reforçada',
      'bloquear',
      'where',
      'estimar',
      'excluir',
      'proteção',
    ],
  },
  {
    id: 'security-transactions',
    sectionId: 'security',
    title: 'Controle de Transações Padrão',
    description:
      'Define o modo transacional padrão por ambiente (Auto-commit, Commit manual ou Commit inteligente) e o nível de isolamento inicial.',
    keywords: [
      'transacao',
      'transacoes',
      'commit',
      'rollback',
      'auto-commit',
      'manual',
      'inteligente',
      'isolamento',
      'desenvolvimento',
      'homologacao',
      'producao',
      'read committed',
      'serializable',
    ],
  },
  {
    id: 'security-environment',
    sectionId: 'security',
    title: 'Alertas por Ambiente',
    description:
      'Exibe sinalização visual para conexões de Produção, protege contra desconexões acidentais e notifica o sistema sobre alterações pendentes.',
    keywords: [
      'produção',
      'faixa',
      'aviso',
      'ambiente',
      'desconectar',
      'sessão',
      'notificação',
      'notificacao',
      'so',
      'transação',
      'transacao',
      'pendente',
      'lembrete',
      'segundo plano',
      'bandeja',
    ],
  },
  {
    id: 'backup-transfer',
    sectionId: 'backup',
    title: 'Exportar e Importar Preferências',
    description: 'Salve ou restaure suas preferências pessoais em arquivo sem incluir senhas ou conexões.',
    keywords: ['exportar', 'importar', 'backup', 'preferências', 'cópia', 'arquivo'],
  },
  {
    id: 'backup-maintenance',
    sectionId: 'backup',
    title: 'Cache Local e Restauração',
    description: 'Limpe a memória temporária da árvore de objetos ou restaure todas as opções de fábrica.',
    keywords: ['cache', 'metadados', 'limpar', 'restaurar', 'padrão', 'fábrica', 'reiniciar'],
  },
] as const;

/**
 * Normaliza texto para busca removendo acentuação e padronizando em minúsculas.
 */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Filtra seções e cards do catálogo de configurações a partir do termo informado.
 */
export function filterSettingsCatalog(query: string): SettingsSearchResult {
  const normalizedQuery = normalizeSearchText(query);
  const countBySection: Record<SettingsSectionId, number> = {
    general: 0,
    editor: 0,
    security: 0,
    backup: 0,
  };
  const matchedCardIds = new Set<string>();
  const matchedSectionIds = new Set<SettingsSectionId>();

  if (!normalizedQuery) {
    for (const card of SETTINGS_CARDS) {
      matchedCardIds.add(card.id);
      matchedSectionIds.add(card.sectionId);
      countBySection[card.sectionId] += 1;
    }
    return {
      matchedCardIds,
      matchedSectionIds,
      countBySection,
      totalMatches: SETTINGS_CARDS.length,
    };
  }

  const sectionById = new Map(SETTINGS_SECTIONS.map((sec) => [sec.id, sec]));

  for (const card of SETTINGS_CARDS) {
    const section = sectionById.get(card.sectionId);
    const haystack = normalizeSearchText(
      [
        section?.label ?? '',
        section?.description ?? '',
        card.title,
        card.description,
        ...card.keywords,
      ].join(' '),
    );

    if (haystack.includes(normalizedQuery)) {
      matchedCardIds.add(card.id);
      matchedSectionIds.add(card.sectionId);
      countBySection[card.sectionId] += 1;
    }
  }

  return {
    matchedCardIds,
    matchedSectionIds,
    countBySection,
    totalMatches: matchedCardIds.size,
  };
}

/**
 * Divide um texto em trechos destacados para realce visual do termo pesquisado.
 */
export function splitHighlightSegments(text: string, query: string): HighlightSegment[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery || !text) {
    return [{ text, match: false }];
  }

  // Mapeia cada caractere normalizado de volta aos índices originais da string
  const normalizedChars: string[] = [];
  const originalIndices: number[] = [];

  for (let i = 0; i < text.length; i += 1) {
    const stripped = text[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    for (const ch of stripped) {
      normalizedChars.push(ch);
      originalIndices.push(i);
    }
  }

  const normalizedFull = normalizedChars.join('');
  const ranges: Array<{ start: number; end: number }> = [];
  let cursor = 0;

  while (cursor <= normalizedFull.length - normalizedQuery.length) {
    const foundAt = normalizedFull.indexOf(normalizedQuery, cursor);
    if (foundAt === -1) break;

    const origStart = originalIndices[foundAt];
    const origEnd = originalIndices[foundAt + normalizedQuery.length - 1] + 1;
    ranges.push({ start: origStart, end: origEnd });
    cursor = foundAt + normalizedQuery.length;
  }

  if (ranges.length === 0) {
    return [{ text, match: false }];
  }

  const segments: HighlightSegment[] = [];
  let pos = 0;

  for (const range of ranges) {
    if (range.start > pos) {
      segments.push({ text: text.slice(pos, range.start), match: false });
    }
    segments.push({ text: text.slice(range.start, range.end), match: true });
    pos = range.end;
  }

  if (pos < text.length) {
    segments.push({ text: text.slice(pos), match: false });
  }

  return segments;
}
