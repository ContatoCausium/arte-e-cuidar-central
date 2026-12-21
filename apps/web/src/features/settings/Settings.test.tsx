import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { applySettings, seedSettings, SettingsError } from '../../domain/settings';
import { AuthProvider } from '../../state/auth';
import { DevicesProvider } from '../../state/devices';
import { IncidentsProvider } from '../../state/incidents';
import { RegistryProvider } from '../../state/registry';
import { SettingsProvider } from '../../state/settings';
import { AuditPage } from '../audit/AuditPage';
import { SettingsPage } from './SettingsPage';

afterEach(cleanup);
const wrap = (id: string, ui: React.ReactNode) => render(
  <AuthProvider initialUserId={id}><RegistryProvider><SettingsProvider><DevicesProvider><IncidentsProvider><MemoryRouter>{ui}</MemoryRouter></IncidentsProvider></DevicesProvider></SettingsProvider></RegistryProvider></AuthProvider>,
);

describe('Configurações (regras)', () => {
  const base = seedSettings(0);
  const act = { actor: 'Bruno', at: 1, validFrom: 1 };
  it('exige motivo e guarda de/para no histórico', () => {
    expect(() => applySettings(base, { type: 'sla', seconds: 240, reason: 'curto', ...act })).toThrow(SettingsError);
    const next = applySettings(base, { type: 'sla', seconds: 240, reason: 'Ajuste após teste com a equipe', ...act });
    expect(next.slaSeconds).toBe(240);
    expect(next.history[next.history.length - 1]).toMatchObject({ from: '3 min', to: '4 min', actor: 'Bruno' });
  });
  it('rondas: tudo vazio volta a ficar sem parâmetro; metade preenchida é erro', () => {
    expect(() => applySettings(base, { type: 'rounds', unitId: 'u-leste', unitName: 'Leste', expected: 3, maxGapMin: null, reason: 'Rotina informada pela unidade', ...act })).toThrow(/30 a 420/);
    const none = applySettings(base, { type: 'rounds', unitId: 'u-norte', unitName: 'Norte', expected: null, maxGapMin: null, reason: 'Parâmetro em revisão pela supervisão', ...act });
    expect(none.rounds['u-norte'].status).toBe('sem_parametro');
  });
  it('função bloqueada não liga', () => {
    expect(() => applySettings(base, { type: 'flag', id: 'live_image', on: true, reason: 'Quero testar a imagem', ...act })).toThrow(/MFA/);
  });
});

describe('Configurações e auditoria (tela)', () => {
  it('mudança de parâmetro aparece no histórico', () => {
    wrap('usr-bruno', <SettingsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Alterar Unidade Leste' }));
    fireEvent.change(screen.getByLabelText('Passagens esperadas por noite'), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('Maior intervalo aceito, em minutos'), { target: { value: '180' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Rotina combinada com a supervisão' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar alteração' }));
    const hist = screen.getByRole('region', { name: 'Histórico de mudanças' });
    expect(within(hist).getByText('Rondas · Unidade Leste')).toBeTruthy();
  });
  it('auditor lê a auditoria mas não exporta', () => {
    wrap('usr-paulo', <AuditPage />);
    expect(screen.getByRole('heading', { name: 'Auditoria' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Exportar/ })).toBeNull();
  });
  it('filtro por área mostra só aquela área', () => {
    wrap('usr-bruno', <AuditPage />);
    fireEvent.change(screen.getByLabelText('Área'), { target: { value: 'sessao' } });
    expect(screen.getAllByText('Entradas e sessões', { selector: '.audit__area' }).length).toBeGreaterThan(0);
    expect(screen.queryByText('Alertas da Central', { selector: '.audit__area' })).toBeNull();
  });
});
