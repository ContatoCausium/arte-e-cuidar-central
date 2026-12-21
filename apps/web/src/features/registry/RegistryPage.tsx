import { CaretLeft, CaretRight, MagnifyingGlass, Plus } from '../../components/icons';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { State } from '../../components/Badges';
import { canCreateUnit, canEditRegistry, canSeeUnit } from '../../domain/access';
import { currentPlacement, type RegResident } from '../../domain/registry';
import { fmtDate, fmtNum } from '../../lib/format';
import { useUser } from '../../state/auth';
import { useRegistry } from '../../state/registry';
import { ResidentForm, UnitForm } from './forms';
import { ResidentDrawer } from './ResidentDrawer';
import { useToast } from './useToast';

const PAGE = 10;

export function RegistryPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('aba') === 'residentes' ? 'residentes' : 'unidades';
  const reg = useRegistry();
  const user = useUser();
  const units = reg.units.filter((u) => canSeeUnit(user, u.id));
  const residents = reg.residents.filter((r) => canSeeUnit(user, r.unitId));
  const activeRes = residents.filter((r) => r.status === 'ativo').length;
  const envs = reg.envs.filter((e) => e.status === 'ativo' && canSeeUnit(user, e.unitId));
  const readOnly = !canEditRegistry(user);

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1 className="display">Unidades e residentes</h1>
          <p className="page__sub">
            {units.filter((u) => u.status === 'ativo').length} unidades ativas · {envs.length} ambientes · {fmtNum(activeRes)} residentes ativos
          </p>
        </div>
        {readOnly && <p className="readonly">Somente leitura para o seu perfil</p>}
      </header>
      <div className="tabs" role="group" aria-label="Seção">
        <button aria-pressed={tab === 'unidades'} onClick={() => setParams({})}>Unidades <span className="count">{units.length}</span></button>
        <button aria-pressed={tab === 'residentes'} onClick={() => setParams({ aba: 'residentes' })}>Residentes <span className="count">{residents.length}</span></button>
      </div>
      {tab === 'unidades' ? <UnitsTable /> : <ResidentsTable />}
    </div>
  );
}

function UnitsTable() {
  const reg = useRegistry();
  const user = useUser();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const { toast, show } = useToast();
  const rows = reg.units.filter((u) => canSeeUnit(user, u.id)).map((u) => {
    const envs = reg.envs.filter((e) => e.unitId === u.id && e.status === 'ativo');
    return {
      u,
      envs: envs.length,
      beds: envs.reduce((a, e) => a + e.beds, 0),
      cams: envs.reduce((a, e) => a + e.cameras.length, 0),
      residents: reg.residents.filter((r) => r.unitId === u.id && r.status === 'ativo').length,
    };
  });

  return (
    <section aria-label="Unidades">
      <div className="toolbar">
        <p className="small">Leitos e residentes são contados separadamente: leito vago não é residente.</p>
        {canCreateUnit(user) && <button className="btn btn--primary" onClick={() => setCreating(true)}><Plus size={16} weight="bold" aria-hidden="true" />Nova unidade</button>}
      </div>
      <div className="table-wrap">
        <table className="table table--rows">
          <thead>
            <tr>
              <th scope="col">Unidade</th>
              <th scope="col">Endereço operacional</th>
              <th scope="col" className="r">Ambientes</th>
              <th scope="col" className="r">Leitos</th>
              <th scope="col" className="r">Residentes ativos</th>
              <th scope="col" className="r">Câmeras</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ u, envs, beds, cams, residents }) => (
              <tr key={u.id} onClick={() => navigate(`/unidades/${u.id}`)} className={u.status === 'inativo' ? 'is-muted' : undefined}>
                <th scope="row">
                  <Link to={`/unidades/${u.id}`} className="rowlink" onClick={(e) => e.stopPropagation()}>{u.name}</Link>
                  <span className="id">{u.code}</span>
                </th>
                <td className="muted">{u.address}</td>
                <td className="r">{envs}</td>
                <td className="r">{beds}</td>
                <td className="r">{residents}</td>
                <td className="r">{cams}</td>
                <td><State tone={u.status === 'ativo' ? 'ok' : 'neutral'}>{u.status === 'ativo' ? 'Ativa' : 'Inativa'}</State></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {creating && <UnitForm onClose={() => setCreating(false)} onSaved={(m) => { setCreating(false); show(m); }} />}
      {toast}
    </section>
  );
}

function ResidentsTable() {
  const reg = useRegistry();
  const user = useUser();
  const [q, setQ] = useState('');
  const [unit, setUnit] = useState('all');
  const [status, setStatus] = useState<'ativo' | 'inativo' | 'all'>('ativo');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const { toast, show } = useToast();

  const visibleUnits = reg.units.filter((u) => canSeeUnit(user, u.id));
  const envName = (id: string) => reg.envs.find((e) => e.id === id)?.name ?? '—';
  const unitName = (id: string) => reg.units.find((u) => u.id === id)?.name ?? '—';

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return reg.residents
      .filter((r) => canSeeUnit(user, r.unitId))
      .filter((r) => unit === 'all' || r.unitId === unit)
      .filter((r) => status === 'all' || r.status === status)
      .filter((r) => !term || r.name.toLowerCase().includes(term) || r.id.toLowerCase().includes(term) || r.externalRef.toLowerCase().includes(term))
      .sort((a, b) => a.unitId.localeCompare(b.unitId) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [reg.residents, user, unit, status, q]);

  useEffect(() => setPage(0), [q, unit, status]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const slice = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const selected = reg.residents.find((r) => r.id === open);

  return (
    <section aria-label="Residentes">
      <div className="toolbar">
        <div className="filters">
          <div className="input-icon">
            <MagnifyingGlass size={16} aria-hidden="true" />
            <label className="sr-only" htmlFor="r-q">Buscar residente</label>
            <input id="r-q" className="input" type="search" placeholder="Nome, ID ou e-Senior" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <label className="sr-only" htmlFor="r-unit">Unidade</label>
          <select id="r-unit" className="input" value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="all">Todas as unidades</option>
            {visibleUnits.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <div className="seg" role="group" aria-label="Estado">
            {(['ativo', 'inativo', 'all'] as const).map((s) => (
              <button key={s} aria-pressed={status === s} onClick={() => setStatus(s)}>{s === 'ativo' ? 'Ativos' : s === 'inativo' ? 'Inativos' : 'Todos'}</button>
            ))}
          </div>
        </div>
        {canEditRegistry(user) && <button className="btn btn--primary" onClick={() => setCreating(true)}><Plus size={16} weight="bold" aria-hidden="true" />Novo residente</button>}
      </div>

      {filtered.length === 0 ? (
        <div className="empty">
          <p className="section-title">Nenhum residente encontrado</p>
          <p className="small">Ajuste a busca ou os filtros.{q && <> <button className="link" onClick={() => setQ('')}>Limpar busca</button></>}</p>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table table--rows">
              <thead>
                <tr>
                  <th scope="col">Residente</th>
                  <th scope="col">Unidade</th>
                  <th scope="col">Quarto e leito</th>
                  <th scope="col">e-Senior</th>
                  <th scope="col">Desde</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {slice.map((r) => <ResidentRow key={r.id} r={r} envName={envName} unitName={unitName} onOpen={() => setOpen(r.id)} />)}
              </tbody>
            </table>
          </div>
          <nav className="pager" aria-label="Paginação">
            <span className="small">{page * PAGE + 1}–{Math.min(filtered.length, page * PAGE + PAGE)} de {filtered.length}</span>
            <div className="pager__btns">
              <button className="btn btn--quiet btn--icon" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Página anterior"><CaretLeft size={16} aria-hidden="true" /></button>
              <button className="btn btn--quiet btn--icon" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Próxima página"><CaretRight size={16} aria-hidden="true" /></button>
            </div>
          </nav>
        </>
      )}
      {selected && <ResidentDrawer resident={selected} onClose={() => setOpen(null)} onSaved={show} />}
      {creating && <ResidentForm defaultUnitId={unit === 'all' ? undefined : unit} onClose={() => setCreating(false)} onSaved={(m) => { setCreating(false); show(m); }} />}
      {toast}
    </section>
  );
}

function ResidentRow({ r, envName, unitName, onOpen }: { r: RegResident; envName: (id: string) => string; unitName: (id: string) => string; onOpen: () => void }) {
  const cur = currentPlacement(r);
  const since = cur?.from ?? r.placements[r.placements.length - 1]?.from;
  return (
    <tr onClick={onOpen} className={r.status === 'inativo' ? 'is-muted' : undefined}>
      <th scope="row">
        <button className="rowlink" onClick={(e) => { e.stopPropagation(); onOpen(); }}>{r.name}</button>
        <span className="id">{r.id}</span>
      </th>
      <td>{unitName(r.unitId)}</td>
      <td>{cur ? <>{envName(cur.envId)}<span className="muted"> · leito {cur.bed}</span></> : <span className="muted">Sem leito</span>}</td>
      <td>{r.externalRef ? <span className="id">{r.externalRef}</span> : <span className="muted">—</span>}</td>
      <td className="num">{since ? fmtDate(since) : '—'}</td>
      <td><State tone={r.status === 'ativo' ? 'ok' : 'neutral'}>{r.status === 'ativo' ? 'Ativo' : 'Inativo'}</State></td>
    </tr>
  );
}
