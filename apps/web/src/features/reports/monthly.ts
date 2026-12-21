import { EVENT_LABEL, TECHNICAL_EVENTS } from '../../domain/catalog';
import { ROOMS } from '../../domain/seed';
import { rng } from '../../domain/simulator';
import type { EventType } from '../../domain/types';

/** Laboratório começou em outubro de 2026: antes disso não há relatório. */
export const FIRST_MONTH = { year: 2026, month: 9 };
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const monthName = (y: number, m: number) => `${MONTHS[m]} de ${y}`;

export interface TypeRow { type: EventType; label: string; technical: boolean; total: number; confirmed: number; falseAlerts: number }
export interface MonthlyReport {
  unitId: string;
  year: number;
  month: number;
  /** Dias com dado (mês corrente: até hoje). */
  daysCovered: number;
  daysInMonth: number;
  partial: boolean;
  daily: number[];
  types: TypeRow[];
  total: number;
  assist: number;
  tech: number;
  confirmed: number;
  falseAlerts: number;
  unitCalls: number;
  p50: number;
  p95: number;
  withinTarget: number | null;
  availability: number;
  hoursNoData: number;
  rounds: { ok: number; total: number } | null;
  envs: { name: string; events: number; hoursCovered: number; per100h: number }[];
  previousTotal: number | null;
}

const WEIGHT: Partial<Record<EventType, number>> = {
  bed_exit: 0.29, bed_edge: 0.05, no_motion: 0.13, fall: 0.12, bed_stand: 0.06, person_on_floor: 0.05,
  camera_unstable: 0.12, camera_offline: 0.08, low_quality: 0.06, gateway_offline: 0.03, service_degraded: 0.01,
};
const UNIT_SIZE: Record<string, number> = { 'u-norte': 1, 'u-sul': 0.8, 'u-leste': 0.7, 'u-oeste': 0.5 };
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Números sintéticos e estáveis para um mês de uma unidade (mesma entrada, mesmo relatório). */
export function buildMonthly(unitId: string, year: number, month: number, now = Date.now()): MonthlyReport {
  const seed = [...unitId].reduce((a, c) => a + c.charCodeAt(0), 0) * 31 + year * 12 + month;
  const r = rng(seed);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date(now);
  const current = today.getFullYear() === year && today.getMonth() === month;
  const daysCovered = current ? today.getDate() : daysInMonth;
  const size = UNIT_SIZE[unitId] ?? 0.6;
  const daily = Array.from({ length: daysInMonth }, (_, i) => (i < daysCovered ? Math.round((5 + r() * 6) * size * (1 - (month - 9) * 0.06)) : 0));
  const total = daily.reduce((a, b) => a + b, 0);
  const types: TypeRow[] = (Object.keys(WEIGHT) as EventType[]).map((type) => {
    const t = Math.round(total * WEIGHT[type]! * (0.85 + r() * 0.3));
    const technical = TECHNICAL_EVENTS.includes(type);
    const falseAlerts = technical ? 0 : Math.round(t * (0.14 + r() * 0.14));
    return { type, label: EVENT_LABEL[type], technical, total: t, confirmed: technical ? 0 : Math.round((t - falseAlerts) * (0.35 + r() * 0.3)), falseAlerts };
  });
  const sum = (f: (t: TypeRow) => number) => types.reduce((a, t) => a + f(t), 0);
  const assist = sum((t) => (t.technical ? 0 : t.total));
  const confirmed = sum((t) => t.confirmed);
  const envs = ROOMS.filter((room) => room.unitId === unitId).map((room) => {
    const hoursCovered = Math.round(daysCovered * 24 * (room.id === 'r-ul-09' ? 0.82 : room.id === 'r-uo-cv' ? 0.6 : 0.96 + r() * 0.04));
    const events = Math.round((room.kind === 'quarto' ? 1.3 : 0.6) * daysCovered * (0.6 + r() * 0.8) * size);
    return { name: room.name, events, hoursCovered, per100h: hoursCovered ? r1((events / hoursCovered) * 100) : 0 };
  }).sort((a, b) => b.per100h - a.per100h);
  const hasParam = unitId === 'u-norte' || unitId === 'u-sul';
  const first = year === FIRST_MONTH.year && month === FIRST_MONTH.month;
  return {
    unitId, year, month, daysCovered, daysInMonth, partial: current, daily, types,
    total: sum((t) => t.total), assist, tech: sum((t) => (t.technical ? t.total : 0)), confirmed,
    falseAlerts: sum((t) => t.falseAlerts),
    unitCalls: Math.round(confirmed * (0.7 + r() * 0.2)),
    p50: r1(1.7 + r() * 0.9), p95: r1(4.2 + r() * 1.8),
    withinTarget: unitId === 'u-oeste' ? null : Math.round(76 + r() * 16),
    availability: unitId === 'u-leste' ? 91.4 : r1(96 + r() * 3.5),
    hoursNoData: Math.round(r() * 9) + (unitId === 'u-oeste' ? 40 : 2),
    rounds: hasParam ? { ok: Math.round(daysCovered * (0.72 + r() * 0.2)), total: daysCovered } : null,
    envs,
    previousTotal: first ? null : Math.round(total * (1.05 + r() * 0.12)),
  };
}

/** Meses com relatório, do mais recente para o mais antigo. */
export function reportMonths(now = Date.now()) {
  const out: { year: number; month: number }[] = [];
  const d = new Date(now);
  let y = d.getFullYear(), m = d.getMonth();
  while (y > FIRST_MONTH.year || (y === FIRST_MONTH.year && m >= FIRST_MONTH.month)) {
    out.push({ year: y, month: m });
    m -= 1; if (m < 0) { m = 11; y -= 1; }
  }
  return out;
}
