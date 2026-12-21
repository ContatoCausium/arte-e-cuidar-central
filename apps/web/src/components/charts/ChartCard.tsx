import { useId, useState, type ReactNode } from 'react';

export interface TableView {
  columns: string[];
  rows: (string | number)[][];
}

/** Bloco de gráfico: título com linha, escopo, rodapé e tabela alternativa. Sem caixa. */
export function ChartCard({ title, sub, foot, table, children }: {
  title: string; sub: string; foot?: ReactNode; table: TableView; children: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);
  const id = useId();
  return (
    <section className="block">
      <div className="block__head">
        <h2 className="section-title">{title}</h2>
        <p>{sub}</p>
      </div>
      <div style={{ paddingTop: 14 }}>{children}</div>
      <div className="chart-foot">
        <span>{foot}</span>
        <button className="link" aria-expanded={showTable} aria-controls={id} onClick={() => setShowTable((v) => !v)}>
          {showTable ? 'Ocultar tabela' : 'Ver como tabela'}
        </button>
      </div>
      <div id={id} hidden={!showTable}>
        {showTable && (
          <div style={{ marginTop: 12, maxHeight: 240, overflow: 'auto' }}>
            <table className="table">
              <thead><tr>{table.columns.map((c, i) => <th key={c} className={i ? 'r' : undefined}>{c}</th>)}</tr></thead>
              <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={j ? 'r' : undefined}>{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
