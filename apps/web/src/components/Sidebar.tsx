import { Buildings, Cpu, Moon, Pulse, ShieldCheck, SquaresFour, UsersThree, VideoCamera } from '@phosphor-icons/react';
import { NavLink } from 'react-router-dom';
import logo from '../assets/arte-e-cuidar-horizontal.svg';
import { useIncidents } from '../state/incidents';

const I = { size: 18, weight: 'regular', 'aria-hidden': true } as const;

/** NavLink marca o item ativo com aria-current="page", que o CSS usa. */
export function Sidebar() {
  const { incidents } = useIncidents();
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
        <strong><ShieldCheck size={15} weight="fill" color="var(--brand)" aria-hidden="true" />Governança</strong>
        <p>A IA sugere eventos; a validação final é humana.</p>
      </div>
    </nav>
  );
}
