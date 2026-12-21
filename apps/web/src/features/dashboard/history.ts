import { rng } from '../../domain/simulator';
import { UNITS } from '../../domain/seed';

/**
 * Histórico sintético e determinístico para o painel enquanto não há backend.
 * Tudo aqui é simulação e é exibido com o selo "Simulação".
 */
export type Period = '24h' | '7d' | '30d';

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
}

const DAYS: Record<Period, number> = { '24h': 1, '7d': 7, '30d': 30 };

export function buildHistory(period: Period, endMs: number): History {
  const days = DAYS[period];
  const r = rng(days * 101);
  const shape = [4, 3, 5, 6, 4, 3, 7, 12, 9, 8, 7, 6, 9, 8, 6, 7, 9, 11, 14, 16, 13, 11, 8, 6];
  const scale = days / 7;
  const byHour = shape.map((v) => Math.max(0, Math.round(v * scale * (0.8 + r() * 0.4))));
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
    previousFalseAlerts: period === '24h' ? 0 : Math.round(total * 0.23),
    cameras: { online: 46, unstable: 3, offline: 2, unknown: 1 },
    units,
  };
}

const round1 = (v: number) => Math.round(v * 10) / 10;
