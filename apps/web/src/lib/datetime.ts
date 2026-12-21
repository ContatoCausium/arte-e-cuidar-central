const pad = (n: number) => String(n).padStart(2, '0');
/** Valor para <input type="datetime-local">, no fuso do navegador. */
export function toLocalInput(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export const fromLocalInput = (v: string) => (v ? new Date(v).getTime() : NaN);
/** Fim do dia escolhido em <input type="date">. */
export const endOfDay = (v: string) => (v ? new Date(`${v}T23:59:59`).getTime() : NaN);
