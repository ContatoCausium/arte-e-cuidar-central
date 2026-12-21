import { CheckCircle, Info, Question, Warning } from '../../components/icons';
import type { RowVerdict } from '../../domain/rounds';

export const VERDICT: Record<RowVerdict, { label: string; icon: React.ReactNode; tone: string }> = {
  ok: { label: 'Dentro do parâmetro', icon: <CheckCircle size={15} weight="fill" aria-hidden="true" />, tone: 'ok' },
  gap: { label: 'Ronda não identificada no período esperado', icon: <Warning size={15} weight="fill" aria-hidden="true" />, tone: 'warn' },
  none: { label: 'Nenhuma passagem identificada', icon: <Warning size={15} weight="fill" aria-hidden="true" />, tone: 'warn' },
  inconclusive: { label: 'Inconclusivo: cobertura perdida', icon: <Question size={15} weight="bold" aria-hidden="true" />, tone: 'muted' },
  nd: { label: 'Sem parâmetro: só contagem', icon: <Info size={15} aria-hidden="true" />, tone: 'muted' },
};

