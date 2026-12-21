/** Tela ainda não construída: diz o que vem, sem botões inertes. */
export function PlannedPage({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="page">
      <header className="page__head"><h1 className="display">{title}</h1></header>
      <div className="planned">
        <p className="eyebrow">Próxima etapa</p>
        <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>
      </div>
    </div>
  );
}
