import { memo } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Info, Loader2, Table2 } from 'lucide-react';
import type { QueryExecutionResult } from '../../shared/database';
import { Tooltip } from './Tooltip';

interface ResultsGridProps {
  result: QueryExecutionResult | null;
  isRunning: boolean;
  error: string | null;
}

function formatCellValue(value: unknown): { text: string; isEmpty: boolean } {
  if (value === null || value === undefined) {
    return { text: '—', isEmpty: true };
  }
  if (typeof value === 'boolean') {
    return { text: value ? 'Verdadeiro' : 'Falso', isEmpty: false };
  }
  return { text: String(value), isEmpty: false };
}

export const ResultsGrid = memo(function ResultsGrid({
  result,
  isRunning,
  error,
}: ResultsGridProps) {
  if (isRunning) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div className="south-results-empty">
          <Loader2 size={20} className="south-spin" />
          <strong>Executando consulta...</strong>
          <span>Aguardando resposta do servidor. Você pode cancelar a qualquer momento.</span>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div className="south-feedback south-feedback-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section className="south-results-pane" aria-label="Resultados da consulta">
        <div className="south-results-empty">
          <Table2 size={22} />
          <strong>Nenhum resultado exibido ainda</strong>
          <span>Execute uma consulta acima ou selecione um trecho e pressione Ctrl+Enter.</span>
        </div>
      </section>
    );
  }

  const hasTabularData = result.columns.length > 0;

  return (
    <section className="south-results-pane" aria-label="Resultados da consulta">
      <div className="south-results-statusbar">
        <div className="south-results-metrics">
          <span className="south-badge south-badge-success">
            <CheckCircle2 size={12} />
            {hasTabularData
              ? `${result.rowCount.toLocaleString('pt-BR')} ${result.rowCount === 1 ? 'registro' : 'registros'}`
              : `${(result.affectedRows ?? 0).toLocaleString('pt-BR')} ${result.affectedRows === 1 ? 'registro afetado' : 'registros afetados'}`}
          </span>

          <span className="south-results-time">
            <Clock size={12} />
            <span>{result.executionTimeMs} ms</span>
          </span>
        </div>

        {result.truncated && (
          <span className="south-results-truncated">
            <Info size={12} />
            <span>Exibição limitada ao teto configurado para manter a fluidez da interface.</span>
          </span>
        )}
      </div>

      {hasTabularData ? (
        <div className="south-results-table-wrap">
          <table className="south-results-table">
            <thead>
              <tr>
                <th className="south-results-row-index">#</th>
                {result.columns.map((col, colIdx) => (
                  <th key={`${col.name}-${colIdx}`}>{col.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.rows.length === 0 ? (
                <tr>
                  <td colSpan={result.columns.length + 1} className="south-meta-empty">
                    A consulta foi executada com sucesso, mas não retornou registros.
                  </td>
                </tr>
              ) : (
                result.rows.map((row, rowIdx) => (
                  <tr key={rowIdx}>
                    <td className="south-results-row-index">{rowIdx + 1}</td>
                    {result.columns.map((col, colIdx) => {
                      const formatted = formatCellValue(row[col.name]);
                      return (
                        <Tooltip
                          key={`${rowIdx}-${col.name}-${colIdx}`}
                          content={formatted.isEmpty ? 'Valor vazio' : formatted.text}
                        >
                          <td className={formatted.isEmpty ? 'south-cell-empty' : undefined}>
                            {formatted.text}
                          </td>
                        </Tooltip>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="south-feedback south-feedback-success">
          <CheckCircle2 size={16} />
          <span>{result.message || 'Comando concluído com sucesso.'}</span>
        </div>
      )}
    </section>
  );
});
