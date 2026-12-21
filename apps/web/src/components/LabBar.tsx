import { Flask } from '@phosphor-icons/react';

/** A única marca de laboratório da interface, no topo de todas as telas. */
export function LabBar() {
  return (
    <div className="labbar" role="note">
      <Flask size={14} weight="bold" aria-hidden="true" />
      <strong>Ambiente de laboratório</strong>
      <span className="labbar__sep" aria-hidden="true" />
      <span>Eventos, pessoas e números são sintéticos. Nenhuma câmera real conectada.</span>
    </div>
  );
}
