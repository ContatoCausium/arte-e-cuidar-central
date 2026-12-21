import { Buildings, ChartSquare, ClipboardCheck, ClockCounterClockwise, Cpu, FileText, GraduationCap, GearSix, Palette, Moon, Pulse, SignOut, SquaresFour, UsersThree, VideoCamera } from './icons';
import type { IconProps } from './icons';
import { Link, NavLink } from 'react-router-dom';
import logo from '../assets/arte-e-cuidar-horizontal.svg';
import { ROLE_LABEL, canView } from '../domain/access';
import { useAuth, useUser } from '../state/auth';
import { useIncidents } from '../state/incidents';

const I = { size: 19, 'aria-hidden': true } as const;
/** Linha no estado normal, duas camadas no item ativo (troca por CSS). */
const ic = (Ic: (p: IconProps) => React.ReactElement) => <><Ic {...I} className="nav__i nav__i--off" /><Ic {...I} weight="duotone" className="nav__i nav__i--on" /></>;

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
      {canView(user, 'rede') && <NavLink to="/" end className="nav">{ic(SquaresFour)}Visão da rede</NavLink>}
      {canView(user, 'central') && (
        <NavLink to="/central" className="nav">
          {ic(Pulse)}Central 24h
          {criticalOpen > 0 && <span className="nav__count" aria-label={`${criticalOpen} críticos sem responsável`}>{criticalOpen}</span>}
        </NavLink>
      )}
      {canView(user, 'cadastro') && <NavLink to="/quedas" className="nav">{ic(ClipboardCheck)}Quedas e revisões</NavLink>}
      {canView(user, 'central') && <NavLink to="/treino" className="nav">{ic(GraduationCap)}Treino da equipe</NavLink>}
      {canView(user, 'rondas') && <NavLink to="/rondas" className="nav">{ic(Moon)}Rondas noturnas</NavLink>}
      {canView(user, 'rede') && <NavLink to="/relatorio" className="nav">{ic(FileText)}Relatório mensal</NavLink>}
      {canView(user, 'rede') && <NavLink to="/antes-e-depois" className="nav">{ic(ChartSquare)}Antes e depois</NavLink>}
      {(['cadastro', 'cameras', 'deteccoes'] as const).some((m) => canView(user, m)) && <div className="side__group">Cadastros</div>}
      {canView(user, 'cadastro') && <NavLink to="/unidades" className="nav">{ic(Buildings)}Unidades e residentes</NavLink>}
      {canView(user, 'cameras') && <NavLink to="/cameras" className="nav">{ic(VideoCamera)}Câmeras</NavLink>}
      {canView(user, 'deteccoes') && <NavLink to="/deteccoes" className="nav">{ic(Cpu)}Detecções</NavLink>}
      {(['usuarios', 'auditoria', 'config'] as const).some((m) => canView(user, m)) && <div className="side__group">Administração</div>}
      {canView(user, 'usuarios') && <NavLink to="/usuarios" className="nav">{ic(UsersThree)}Usuários e acessos</NavLink>}
      {canView(user, 'auditoria') && <NavLink to="/auditoria" className="nav">{ic(ClockCounterClockwise)}Auditoria</NavLink>}
      {canView(user, 'config') && <NavLink to="/configuracoes" className="nav">{ic(GearSix)}Configurações</NavLink>}
      {canView(user, 'config') && <NavLink to="/design" className="nav">{ic(Palette)}Design System</NavLink>}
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
