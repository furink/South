export type TipoItemRelease = 'recurso' | 'melhoria' | 'correcao';

export interface ItemRelease {
  tipo: TipoItemRelease;
  titulo: string;
  descricao: string;
  detalhe?: string;
}

export interface VersaoRelease {
  versao: string;
  data: string;
  titulo: string;
  destaque: string;
  itens: ItemRelease[];
}
