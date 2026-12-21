import { describe, expect, it } from 'vitest';
import { fmtMinutes, fmtWait } from './format';

describe('formatação pt-BR', () => {
  it('formata espera', () => {
    expect(fmtWait(277)).toBe('04:37');
    expect(fmtWait(3730)).toBe('1:02:10');
    expect(fmtWait(-5)).toBe('00:00');
  });
  it('formata minutos decimais', () => {
    expect(fmtMinutes(2.25)).toBe('2:15');
    expect(fmtMinutes(3)).toBe('3:00');
  });
});
