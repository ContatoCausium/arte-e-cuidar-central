import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { preview, seedDetections, seedPolicies } from '../../domain/detections';
import { AuthProvider } from '../../state/auth';
import { IncidentsProvider } from '../../state/incidents';
import { RegistryProvider } from '../../state/registry';
import { DetectionsPage } from './DetectionsPage';

afterEach(cleanup);
const setup = (id: string) => render(
  <AuthProvider initialUserId={id}><RegistryProvider><IncidentsProvider><MemoryRouter><DetectionsPage /></MemoryRouter></IncidentsProvider></RegistryProvider></AuthProvider>,
);

describe('Detecções (regras)', () => {
  it('seed é determinístico e score abaixo do limiar nunca vira alerta', () => {
    const a = seedDetections(1_800_000_000_000);
    expect(a).toEqual(seedDetections(1_800_000_000_000));
    const pols = seedPolicies(0);
    for (const d of a) {
      const v = pols.find((p) => p.id === d.policyId)!.versions.find((x) => x.version === d.policyVersion)!;
      if (d.score < v.minScore && d.state !== 'REJECTED' && d.state !== 'RECEIVED') expect(d.state).toBe('BELOW_THRESHOLD');
    }
  });
  it('política de banheiro bloqueada rejeita qualquer score', () => {
    const p = seedPolicies(0).find((x) => x.id === 'pol-banheiro')!;
    expect(preview(p, { ...seedPolicies(0)[0].versions[0] }, 0.99)).toBe('REJECTED');
  });
});

describe('Detecções (tela)', () => {
  it('quem propôs o rascunho não consegue aprovar a própria versão', () => {
    setup('usr-bruno');
    fireEvent.click(screen.getByRole('button', { name: /Políticas/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ausência de movimento prolongada' }));
    fireEvent.click(screen.getByRole('button', { name: 'Propor nova versão' }));
    fireEvent.change(screen.getByLabelText('Limiar do score'), { target: { value: '0,75' } });
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Teste de laboratório com menos ruído' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    expect((screen.getByRole('button', { name: 'Aprovar v2' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('administradora só lê as políticas', () => {
    setup('usr-helena');
    fireEvent.click(screen.getByRole('button', { name: /Políticas/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Saída do leito à noite' }));
    expect(screen.queryByRole('button', { name: /Aprovar/ })).toBeNull();
  });
  it('operadora não vê a aba de integrações', () => {
    setup('usr-marina');
    expect(screen.queryByRole('button', { name: 'Integrações' })).toBeNull();
  });
  it('segredo aparece uma vez e a lista guarda só o prefixo', () => {
    setup('usr-bruno');
    fireEvent.click(screen.getByRole('button', { name: 'Integrações' }));
    fireEvent.click(screen.getByRole('button', { name: /Nova credencial/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Edge Leste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar segredo' }));
    const secret = screen.getByText(/^aec_lab_\w{20,}$/).textContent!;
    expect(secret.length).toBeGreaterThan(30);
    fireEvent.click(screen.getByRole('button', { name: 'Já guardei' }));
    expect(screen.queryByText(secret)).toBeNull();
    expect(screen.getByText(`${secret.slice(0, 12)}…`)).toBeTruthy();
  });
});
