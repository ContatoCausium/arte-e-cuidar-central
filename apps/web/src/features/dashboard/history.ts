import { rng } from '../../domain/simulator';
import { ROOMS, UNITS } from '../../domain/seed';
import type { EventType } from '../../domain/types';

/**
 * Histórico sintético e determinístico para o painel enquanto não há backend.
 * Tudo aqui é simulação e é exibido com o selo "Simulação".
 */
export type Period = '24h' | '7d' | '30d' | 'custom';
export type EventFilter = 'all' | 'assist' | 'tech' | EventType;

export interface UnitRow {
  unitId: string;
  name: string;
  residents: number;
  camerasOnline: number;
  camerasTotal: number;
  incidents: number;
  p50: number | null;
  roundNights: { ok: number; total: number } | null;
}

export interface History {
  days: number;
  byHour: number[];
  daily: { label: string; p50: number; p95: number }[];
  total: number;
  previousTotal: number;
  open: number;
  falseAlerts: number;
  previousFalseAlerts: number;
  cameras: { online: number; unstable: number; offline: number; unknown: number };
  units: UnitRow[];
  monthly: { label: string; events: number; falseAlerts: number }[];
  envs: { envId: string; unitId: string; name: string; events: number; hoursCovered: number; per100h: number }[];
  health: { id: string; label: string; weight: number; points: number | null; detail: string }[];
}

/** Participação sintética de cada tipo no total, para o filtro por evento. */
const SHARE: Record<EventType, number> = {
  fall: 0.12, person_on_floor: 0.05, bed_stand: 0.06, bed_exit: 0.29, bed_edge: 0.05, no_motion: 0.13,
  camera_unstable: 0.12, camera_offline: 0.08, low_quality: 0.06, gateway_offline: 0.03, service_degraded: 0.01,
};
const TECH: EventType[] = ['camera_unstable', 'camera_offline', 'low_quality', 'gateway_offline', 'service_degraded'];
export function shareOf(f: EventFilter) {
  if (f === 'all') return 1;
  const keys = Object.keys(SHARE) as EventType[];
  if (f === 'assist') return keys.filter((k) => !TECH.includes(k)).reduce((a, k) => a + SHARE[k], 0);
  if (f === 'tech') return TECH.reduce((a, k) => a + SHARE[k], 0);
  return SHARE[f];
}
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const DAYS: Record<Exclude<Period, 'custom'>, number> = { '24h': 1, '7d': 7, '30d': 30 };

export function buildHistory(days: number, endMs: number, filter: EventFilter = 'all'): History {
  const r = rng(days * 101);
  const k = shareOf(filter);
  const shape = [4, 3, 5, 6, 4, 3, 7, 12, 9, 8, 7, 6, 9, 8, 6, 7, 9, 11, 14, 16, 13, 11, 8, 6];
  const scale = days / 7;
  const byHour = shape.map((v) => Math.max(0, Math.round(v * scale * k * (0.8 + r() * 0.4))));
  const total = byHour.reduce((a, b) => a + b, 0);
  const n = 14; // tendência sempre nos últimos 14 dias
  const daily = Array.from({ length: n }, (_, i) => {
    const d = new Date(endMs - (n - 1 - i) * 86_400_000);
    const trend = 1 - i * 0.018;
    return {
      label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      p50: round1((2.1 + r() * 0.5) * trend),
      p95: round1((4.6 + r() * 1.8) * trend),
    };
  });
  const residents = [28, 25, 24, 20];
  const cams: [number, number][] = [[14, 15], [12, 13], [11, 13], [9, 11]];
  const units: UnitRow[] = UNITS.map((u, i) => ({
    unitId: u.id,
    name: u.name,
    residents: residents[i],
    camerasOnline: cams[i][0],
    camerasTotal: cams[i][1],
    incidents: Math.round(total * [0.34, 0.27, 0.23, 0.16][i] / 4),
    p50: i === 3 ? null : round1(1.8 + r() * 0.9),
    roundNights: i === 3 ? null : { ok: [9, 7, 10][i], total: 10 },
  }));
  return {
    days,
    byHour,
    daily,
    total,
    previousTotal: Math.round(total * 1.12),
    open: 0,
    falseAlerts: Math.round(total * 0.18),
    previousFalseAlerts: days === 1 ? 0 : Math.round(total * 0.23),
    cameras: { online: 46, unstable: 3, offline: 2, unknown: 1 },
    units,
    monthly: Array.from({ length: 12 }, (_, i) => {
      const d = new Date(endMs);
      d.setDate(1);
      d.setMonth(d.getMonth() - (11 - i));
      // Laboratório começou em outubro: antes disso não há dado, e não vira zero.
      const started = i >= 9;
      const ev = started ? Math.round((560 + i * 40 + r() * 80) * k) : 0;
      return { label: `${MONTHS[d.getMonth()]}${d.getMonth() === 0 ? ` ${String(d.getFullYear()).slice(2)}` : ''}`, events: ev, falseAlerts: Math.round(ev * (0.26 - (i - 9) * 0.03)) };
    }),
    envs: ROOMS.map((room) => {
      const hoursCovered = Math.round(days * 24 * (room.id === 'r-ul-09' ? 0.82 : room.id === 'r-uo-cv' ? 0.6 : 0.97 + r() * 0.03));
      const events = Math.round((room.kind === 'quarto' ? 1.4 : 0.7) * days * k * (0.6 + r() * 0.9));
      return { envId: room.id, unitId: room.unitId, name: room.name, events, hoursCovered, per100h: hoursCovered ? Math.round((events / hoursCovered) * 1000) / 10 : 0 };
    }).sort((a, b) => b.per100h - a.per100h),
    health: [
      { id: 'cams', label: 'Disponibilidade das câmeras', weight: 30, points: 88, detail: '46 de 52 com imagem; horas sem dado ficam fora da conta' },
      { id: 'resp', label: 'Tempo até assumir', weight: 30, points: 81, detail: '81% dos alertas assumidos dentro da meta provisória' },
      { id: 'closed', label: 'Alertas tratados', weight: 20, points: 93, detail: 'Encerrados com motivo, de todos os revisados' },
      { id: 'rounds', label: 'Rondas (conformidade operacional)', weight: 20, points: 80, detail: 'Só Norte e Sul; Leste e Oeste sem parâmetro ficam fora' },
      { id: 'central', label: 'Presença na Central', weight: 0, points: null, detail: 'Sem registro de posto ainda: não entra na conta' },
    ],
  };
}

const round1 = (v: number) => Math.round(v * 10) / 10;
