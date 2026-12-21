import type { Room, Unit } from './types';

/** Dados 100% sintéticos para laboratório. Nenhum nome real de unidade ou residente. */
export const UNITS: Unit[] = [
  { id: 'u-norte', name: 'Unidade Norte', code: 'UN' },
  { id: 'u-sul', name: 'Unidade Sul', code: 'US' },
  { id: 'u-leste', name: 'Unidade Leste', code: 'UL' },
  { id: 'u-oeste', name: 'Unidade Oeste', code: 'UO' },
];

const phone = (n: number) => `(41) 3000-00${String(n).padStart(2, '0')}`;

export const ROOMS: Room[] = [
  { id: 'r-un-12', unitId: 'u-norte', name: 'Quarto 12', kind: 'quarto', cameraCode: 'cam_un_12', authorizedResidents: ['Residente A-12', 'Residente B-12'], unitPhone: phone(11) },
  { id: 'r-un-07', unitId: 'u-norte', name: 'Quarto 7', kind: 'quarto', cameraCode: 'cam_un_07', authorizedResidents: ['Residente A-07'], unitPhone: phone(11) },
  { id: 'r-un-cv', unitId: 'u-norte', name: 'Sala de convivência', kind: 'convivencia', cameraCode: 'cam_un_cv1', authorizedResidents: [], unitPhone: phone(11) },
  { id: 'r-us-03', unitId: 'u-sul', name: 'Quarto 3', kind: 'quarto', cameraCode: 'cam_us_03', authorizedResidents: ['Residente A-03'], unitPhone: phone(22) },
  { id: 'r-us-cb', unitId: 'u-sul', name: 'Corredor B', kind: 'corredor', cameraCode: 'cam_us_cb', authorizedResidents: [], unitPhone: phone(22) },
  { id: 'r-ul-05', unitId: 'u-leste', name: 'Quarto 5', kind: 'quarto', cameraCode: 'cam_ul_05', authorizedResidents: ['Residente A-05', 'Residente B-05'], unitPhone: phone(33) },
  { id: 'r-ul-09', unitId: 'u-leste', name: 'Quarto 9', kind: 'quarto', cameraCode: 'cam_ul_09', authorizedResidents: ['Residente A-09'], unitPhone: phone(33) },
  { id: 'r-uo-02', unitId: 'u-oeste', name: 'Quarto 2', kind: 'quarto', cameraCode: 'cam_uo_02', authorizedResidents: ['Residente A-02'], unitPhone: phone(44) },
  { id: 'r-uo-cv', unitId: 'u-oeste', name: 'Sala de convivência', kind: 'convivencia', cameraCode: 'cam_uo_cv1', authorizedResidents: [], unitPhone: phone(44) },
];

const unknownUnit = (id: string): Unit => ({ id, name: 'Unidade', code: '—' });
const unknownRoom = (id: string): Room => ({ id, unitId: '', name: 'Ambiente não identificado', kind: 'quarto', cameraCode: '—', authorizedResidents: [], unitPhone: '' });
export const unitById = (id: string) => UNITS.find((u) => u.id === id) ?? unknownUnit(id);
export const roomById = (id: string) => ROOMS.find((r) => r.id === id) ?? unknownRoom(id);

/** Modo real: troca o catálogo sintético pelas unidades e ambientes do banco (mesmas listas, preenchidas no lugar). */
export function replaceCatalog(units: Unit[], rooms: Room[]) {
  UNITS.splice(0, UNITS.length, ...units);
  ROOMS.splice(0, ROOMS.length, ...rooms);
}

export const OPERATORS = ['Marina S.', 'Carlos T.', 'Você'];
export const CURRENT_OPERATOR = 'Você';

/** Quartos que começam com o aviso de quem está se levantando ligado. O resto fica desligado até alguém escolher. */
export const BED_EDGE_DEFAULT = ['r-un-12', 'r-uo-02'];
