import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../state/auth';
import { TrainingPage } from './TrainingPage';
import { pickScenarios, summarize } from './scenarios';

afterEach(cleanup);

describe('Treino da equipe', () => {
  it('sorteia casos com as três respostas possíveis', () => {
    const picked = pickScenarios(3, () => 0.3);
    expect(new Set(picked.map((s) => s.truth)).size).toBe(3);
  });

  it('mede o tempo e mostra o resultado no fim, sem nota de corte', () => {
    render(<AuthProvider initialUserId="usr-bruno"><TrainingPage /></AuthProvider>);
    fireEvent.change(screen.getByLabelText('Casos'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Começar treino/ }));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Falso alerta' }));
      fireEvent.click(screen.getByRole('button', { name: i < 2 ? /Próximo caso/ : /Ver resultado/ }));
    }
    expect(screen.getByRole('heading', { name: /Resultado de/ })).toBeTruthy();
    expect(screen.getByText('Respostas esperadas', { selector: 'dt' })).toBeTruthy();
    expect(screen.queryByText(/aprovado|reprovado/i)).toBeNull();
  });

  it('conta evento real não confirmado à parte', () => {
    const s = pickScenarios(7).find((x) => x.truth === 'confirm')!;
    expect(summarize([{ scenario: s, answer: 'false_alarm', ms: 4000 }]).missedConfirm).toBe(1);
  });
});
