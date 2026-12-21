import { Flask, ShieldCheck } from './icons';
import { LIVE } from '../lib/supabase';

/** A única marca de ambiente da interface, no topo de todas as telas. */
export function LabBar() {
  if (LIVE) {
    return (
      <div className="labbar labbar--live" role="note">
        <ShieldCheck size={14} weight="bold" aria-hidden="true" />
        <strong>Ambiente de demonstração</strong>
        <span className="labbar__sep" aria-hidden="true" />
        <span>Câmeras reais só do quarto de teste, com equipe ou atores. Alertas de teste aparecem marcados.</span>
      </div>
    );
  }
  return (
    <div className="labbar" role="note">
      <Flask size={14} weight="bold" aria-hidden="true" />
      <strong>Ambiente de laboratório</strong>
      <span className="labbar__sep" aria-hidden="true" />
      <span>Eventos, pessoas e números são sintéticos. Nenhuma câmera real conectada.</span>
    </div>
  );
}
