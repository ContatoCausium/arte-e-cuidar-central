import { DeviceMobile, Desktop, ShieldCheck, ShieldWarning } from '../../components/icons';
import { useMemo, useState } from 'react';
import { ROLE_LABEL, MODULES, ACCESS_LABEL } from '../../domain/access';
import { collectAudit, seedSessions, AREA_LABEL } from '../../domain/audit';
import { fmtAgo, fmtDate, fmtTime } from '../../lib/format';
import { useAuth, useUser } from '../../state/auth';
import { useDevices } from '../../state/devices';
import { useIncidents } from '../../state/incidents';
import { useRegistry } from '../../state/registry';
import { useSettings } from '../../state/settings';
import { useToast } from '../registry/useToast';

interface Session { id: string; device: 'desktop' | 'mobile'; label: string; where: string; lastAt: number; current?: boolean }

export function AccountPage() {
  const user = useUser();
  const { users } = useAuth();
  const reg = useRegistry();
  const { devices } = useDevices();
  const { incidents, now } = useIncidents();
  const { settings } = useSettings();
  const { toast, show } = useToast();
  const [seedAt] = useState(now);
  const [mfa, setMfa] = useState<'off' | 'setup' | 'on'>('off');
  const [sessions, setSessions] = useState<Session[]>(() => [
    { id: 's-cur', device: 'desktop', label: 'Este navegador', where: 'Curitiba, PR', lastAt: seedAt, current: true },
    { id: 's-2', device: 'mobile', label: 'Celular · navegador', where: 'Curitiba, PR', lastAt: seedAt - 5 * 3_600_000 },
    { id: 's-3', device: 'desktop', label: 'Computador da unidade', where: 'São José dos Pinhais, PR', lastAt: seedAt - 2 * 864e5 },
  ]);
  const privileged = user.role === 'owner' || user.role === 'admin';
  const unitNames = user.unitIds === null ? 'Toda a rede' : user.unitIds.map((id) => reg.units.find((u) => u.id === id)?.name ?? id).join(', ');
  const mine = useMemo(() => collectAudit({
    users, registry: { units: reg.units, envs: reg.envs, residents: reg.residents }, devices, incidents, settings: settings.history, extra: seedSessions(seedAt),
  }).filter((e) => e.actor === user.name).slice(0, 12), [users, reg.units, reg.envs, reg.residents, devices, incidents, settings.history, seedAt, user.name]);
  const visible = MODULES.filter((m) => user.modules[m.id] !== 'nenhum');

  return (
    <div className="page account">
      <header className="page__head">
        <div>
          <h1 className="display">Minha conta</h1>
          <p className="page__sub">Seus dados, a segurança da sua entrada e o que você fez no sistema.</p>
        </div>
      </header>

      <div className="account__grid">
        <section className="sset" aria-labelledby="acc-dados">
          <h2 id="acc-dados" className="sset__title">Dados</h2>
          <dl className="kv kv--rows">
            <div><dt>Nome</dt><dd>{user.name}</dd></div>
            <div><dt>E-mail</dt><dd>{user.email}</dd></div>
            <div><dt>Perfil</dt><dd>{ROLE_LABEL[user.role]}</dd></div>
            <div><dt>Unidades</dt><dd>{unitNames}</dd></div>
          </dl>
          <p className="small muted">Nome, perfil e unidades são definidos por quem administra os acessos. Peça a mudança ao proprietário da rede.</p>
          <h3 className="section-title account__mods-t">Acesso por módulo</h3>
          <ul className="account__mods">
            {visible.map((m) => <li key={m.id}><span>{m.label}</span><span className="small muted">{ACCESS_LABEL[user.modules[m.id]]}</span></li>)}
          </ul>
        </section>

        <div className="account__col">
          <section className="sset" aria-labelledby="acc-mfa">
            <h2 id="acc-mfa" className="sset__title">Verificação em duas etapas</h2>
            {mfa === 'on' ? (
              <div className="mfa mfa--on">
                <ShieldCheck size={22} aria-hidden="true" />
                <div><p className="mfa__title">Ativa com aplicativo autenticador</p><p className="small muted">Pedida em toda entrada nova e antes de ver imagem real.</p></div>
                <button type="button" className="btn btn--quiet btn--sm" onClick={() => { setMfa('off'); show('Verificação em duas etapas desativada (simulado).'); }} disabled={privileged} title={privileged ? 'Obrigatória para o seu perfil' : undefined}>Desativar</button>
              </div>
            ) : (
              <div className="mfa">
                <ShieldWarning size={22} aria-hidden="true" />
                <div>
                  <p className="mfa__title">Não configurada</p>
                  <p className="small muted">{privileged ? 'Obrigatória para o seu perfil antes de qualquer câmera real.' : 'Recomendada. Vira obrigatória antes do uso em campo.'}</p>
                </div>
                {mfa === 'off' && <button type="button" className="btn btn--primary btn--sm" onClick={() => setMfa('setup')}>Configurar</button>}
              </div>
            )}
            {mfa === 'setup' && (
              <div className="subform">
                <p className="section-title">Configurar no laboratório</p>
                <ol className="steps small">
                  <li>Em produção, o código QR vem do provedor de identidade (Supabase Auth) e o segredo nunca passa por esta tela.</li>
                  <li>Você lê o código com um aplicativo autenticador ou cadastra uma passkey.</li>
                  <li>Digita o código de 6 dígitos para confirmar.</li>
                </ol>
                <div className="subform__actions">
                  <button type="button" className="btn btn--quiet" onClick={() => setMfa('off')}>Cancelar</button>
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => { setMfa('on'); show('Verificação em duas etapas ativada (simulado).'); }}>Simular confirmação</button>
                </div>
              </div>
            )}
          </section>

          <section className="sset" aria-labelledby="acc-ses">
            <div className="dsec__row">
              <h2 id="acc-ses" className="sset__title">Sessões abertas</h2>
              {sessions.length > 1 && <button type="button" className="btn btn--secondary btn--sm" onClick={() => { setSessions((x) => x.filter((s) => s.current)); show(`${sessions.length - 1} sessões encerradas. Só este navegador continua conectado.`); }}>Sair dos outros dispositivos</button>}
            </div>
            <ul className="sessions">
              {sessions.map((s) => (
                <li key={s.id}>
                  {s.device === 'mobile' ? <DeviceMobile size={20} aria-hidden="true" /> : <Desktop size={20} aria-hidden="true" />}
                  <span><span className="sessions__label">{s.label}</span><span className="small muted block">{s.where} · {s.current ? 'agora' : fmtAgo(s.lastAt, now)}</span></span>
                  {s.current && <span className="small sessions__cur">Esta sessão</span>}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="sset account__wide" aria-labelledby="acc-hist">
          <h2 id="acc-hist" className="sset__title">O que você fez</h2>
          {mine.length === 0 ? <p className="small muted">Nada registrado ainda.</p> : (
            <ol className="changes">
              {mine.map((e) => (
                <li key={e.id}>
                  <span className="changes__when num">{fmtDate(e.at)}<span className="block">{fmtTime(e.at)}</span></span>
                  <span><strong>{e.entity}</strong>: {e.text}<span className="small muted block">{AREA_LABEL[e.area]}{e.detail ? ` · ${e.detail}` : ''}</span></span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      {toast}
    </div>
  );
}
