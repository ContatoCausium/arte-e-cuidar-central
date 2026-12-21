import { Buildings, Cpu, Moon, Pulse, SignOut, SquaresFour, UsersThree, VideoCamera } from '@phosphor-icons/react';
import { NavLink } from 'react-router-dom';
import logo from '../assets/arte-e-cuidar-horizontal.svg';
import { ROLE_LABEL } from '../domain/access';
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
      <NavLink to="/" end className="nav"><SquaresFour {...I} />Visão da rede</NavLink>
      <NavLink to="/central" className="nav">
        <Pulse {...I} />Central 24h
        {criticalOpen > 0 && <span className="nav__count" aria-label={`${criticalOpen} críticos sem responsável`}>{criticalOpen}</span>}
      </NavLink>
      <NavLink to="/rondas" className="nav"><Moon {...I} />Rondas noturnas</NavLink>
      <div className="side__group">Cadastros</div>
      <NavLink to="/unidades" className="nav"><Buildings {...I} />Unidades e residentes</NavLink>
      <NavLink to="/cameras" className="nav"><VideoCamera {...I} />Câmeras</NavLink>
      <NavLink to="/deteccoes" className="nav"><Cpu {...I} />Detecções</NavLink>
      <NavLink to="/usuarios" className="nav"><UsersThree {...I} />Usuários e auditoria</NavLink>
      <div className="side__foot">
        <div className="me">
          <span className="me__initials" aria-hidden="true">{user.name.split(' ').map((p) => p[0]).join('')}</span>
          <span className="me__who" title={`${user.name} · ${ROLE_LABEL[user.role]}`}><strong>{user.name}</strong><span>{ROLE_LABEL[user.role]}</span></span>
          <button type="button" className="btn btn--quiet btn--icon" onClick={signOut} aria-label="Sair" title="Sair"><SignOut size={17} aria-hidden="true" /></button>
        </div>
      </div>
    </nav>
  );
}
