const TZ = 'America/Sao_Paulo';
const timeFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const clockFmt = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: TZ });
const numFmt = new Intl.NumberFormat('pt-BR');

export const fmtTime = (ms: number) => timeFmt.format(ms);
export const fmtClock = (ms: number) => clockFmt.format(ms);
export const fmtNum = (n: number) => numFmt.format(n);
export const fmtScore = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 277 s → "04:37"; acima de 1 h → "1:02:10". */
export function fmtWait(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`;
}

/** Minutos decimais → "2:14". */
export const fmtMinutes = (min: number) => {
  const m = Math.floor(min);
  return `${m}:${String(Math.round((min - m) * 60)).padStart(2, '0')}`;
};

const dateFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TZ });
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TZ });
/** 21/12/2026 */
export const fmtDate = (ms: number) => dateFmt.format(ms);
/** 21/12/2026, 09:30 → "21/12/2026 · 09:30" */
export const fmtDateTime = (ms: number) => dateTimeFmt.format(ms).replace(', ', ' · ');

/** Diferença até agora: "agora", "há 9 s", "há 42 min", "há 5 h", "há 3 dias". */
export function fmtAgo(ms: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return 'agora';
  if (s < 60) return `há ${s} s`;
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.round(h / 24)} dias`;
}

/** Duração em minutos: "42 min", "2 h 11 min". */
export function fmtDuration(ms: number) {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

/** Ids do banco são UUID; na tela mostramos só o começo, no mesmo estilo dos ids do laboratório. */
export const shortId = (id: string) => (/^[0-9a-f]{8}-/i.test(id) ? `INC-${id.slice(0, 6).toUpperCase()}` : id);
