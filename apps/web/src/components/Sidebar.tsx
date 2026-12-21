import { Buildings, ClockCounterClockwise, Cpu, FileText, GraduationCap, GearSix, Palette, Moon, Pulse, SignOut, SquaresFour, UsersThree, VideoCamera } from '@phosphor-icons/react';
import { Link, NavLink } from 'react-router-dom';
import logo from '../assets/arte-e-cuidar-horizontal.svg';
import { ROLE_LABEL, canView } from '../domain/access';
import { useAuth, useUser } from '../state/auth';
import { useIncidents } from '../state/incidents';

const I = { size: 18, weight: 'regular', 'aria-hidden': true } as const;

/** NavLink marca o item ativo com aria-current="page", que o CSS usa. */
export function Sidebar() {
  const { incidents } = useIncidents();
  const user = useUser();
  const { signOut } = useAuth();
  const criticalOpen = incidents.filter((i) => i.severity === 'critical' && i.status === 'open').length;
  return (
    <nav className="side" aria-label="Principal">
      <div className="side__brand">
        <img src={logo} alt="Arte & Cuidar" width={150} height={40} />
        <span className="side__product">Central de Monitoramento</span>
      </div>
      {canView(user, 'rede') && <NavLink to="/" end className="nav"><SquaresFour {...I} />Visão da rede</NavLink>}
      {canView(user, 'central') && (
        <NavLink to="/central" className="nav">
          <Pulse {...I} />Central 24h
          {criticalOpen > 0 && <span className="nav__count" aria-label={`${criticalOpen} críticos sem responsável`}>{criticalOpen}</span>}
        </NavLink>
      )}
      {canView(user, 'central') && <NavLink to="/treino" className="nav"><GraduationCap {...I} />Treino da equipe</NavLink>}
      {canView(user, 'rondas') && <NavLink to="/rondas" className="nav"><Moon {...I} />Rondas noturnas</NavLink>}
      {canView(user, 'rede') && <NavLink to="/relatorio" className="nav"><FileText {...I} />Relatório mensal</NavLink>}
      {(['cadastro', 'cameras', 'deteccoes'] as const).some((m) => canView(user, m)) && <div className="side__group">Cadastros</div>}
      {canView(user, 'cadastro') && <NavLink to="/unidades" className="nav"><Buildings {...I} />Unidades e residentes</NavLink>}
      {canView(user, 'cameras') && <NavLink to="/cameras" className="nav"><VideoCamera {...I} />Câmeras</NavLink>}
      {canView(user, 'deteccoes') && <NavLink to="/deteccoes" className="nav"><Cpu {...I} />Detecções</NavLink>}
      {(['usuarios', 'auditoria', 'config'] as const).some((m) => canView(user, m)) && <div className="side__group">Administração</div>}
      {canView(user, 'usuarios') && <NavLink to="/usuarios" className="nav"><UsersThree {...I} />Usuários e acessos</NavLink>}
      {canView(user, 'auditoria') && <NavLink to="/auditoria" className="nav"><ClockCounterClockwise {...I} />Auditoria</NavLink>}
      {canView(user, 'config') && <NavLink to="/configuracoes" className="nav"><GearSix {...I} />Configurações</NavLink>}
      {canView(user, 'config') && <NavLink to="/design" className="nav"><Palette {...I} />Design System</NavLink>}
      <div className="side__foot">
        <div className="me">
          <span className="me__initials" aria-hidden="true">{user.name.split(' ').map((p) => p[0]).join('').slice(0, 2)}</span>
          <Link to="/conta" className="me__who" title="Minha conta"><strong>{user.name}</strong><span>{ROLE_LABEL[user.role]}</span></Link>
          <button type="button" className="btn btn--quiet btn--icon" onClick={signOut} aria-label="Sair" title="Sair"><SignOut size={17} aria-hidden="true" /></button>
        </div>
      </div>
    </nav>
  );
}
