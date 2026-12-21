import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../state/auth';
import { FallsProvider } from '../../state/falls';
import { IncidentsProvider } from '../../state/incidents';
import { RegistryProvider } from '../../state/registry';
import { SettingsProvider } from '../../state/settings';
import { ImpactPage } from '../impact/ImpactPage';
import { FallsPage } from './FallsPage';

afterEach(cleanup);
const setup = (userId: string, page: React.ReactNode) => render(
  <AuthProvider initialUserId={userId}><RegistryProvider><SettingsProvider><IncidentsProvider><FallsProvider>
    <MemoryRouter>{page}</MemoryRouter>
  </FallsProvider></IncidentsProvider></SettingsProvider></RegistryProvider></AuthProvider>,
);

describe('Quedas e revisões', () => {
  it('registra uma queda sem câmera e abre a revisão', () => {
    setup('usr-bruno', <FallsPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Registrar queda' }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e revisar' }));
    expect(screen.getByText('Escolha o ambiente.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Ambiente'), { target: { value: 'b-u-norte' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar e revisar' }));
    const d = screen.getByRole('dialog', { name: 'Queda em Banheiro social' });
    expect((within(d).getByRole('button', { name: 'Concluir revisão' }) as HTMLButtonElement).disabled).toBe(true);
    expect(within(d).getByText(/Queda registrada pela casa/)).toBeTruthy();
  });

  it('lesão sem notificação aparece com o aviso, e notificar tira a pendência', () => {
    setup('usr-bruno', <FallsPage />);
    fireEvent.click(within(screen.getByText('QUE-0005').closest('tr')!).getByRole('button'));
    expect(screen.getByText('Falta notificar.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Canal ou protocolo'), { target: { value: 'Protocolo 123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar notificação' }));
    expect(screen.queryByText('Falta notificar.')).toBeNull();
  });

  it('gestora de uma unidade só vê a sua; operadora não edita', () => {
    setup('usr-rafael', <FallsPage />);
    expect(screen.queryByText('QUE-0005')).toBeNull();
    expect(screen.getByText('QUE-0003')).toBeTruthy();
    cleanup();
    setup('usr-marina', <FallsPage />);
    expect(screen.queryByRole('button', { name: 'Registrar queda' })).toBeNull();
  });
});

describe('Antes e depois', () => {
  it('unidade sem observação mostra N/D e permite começar com motivo', () => {
    setup('usr-bruno', <ImpactPage />);
    fireEvent.change(screen.getByLabelText('Unidade'), { target: { value: 'u-oeste' } });
    expect(screen.getAllByText('N/D')).toHaveLength(4);
    fireEvent.click(screen.getByRole('button', { name: 'Começar observação' }));
    fireEvent.change(screen.getByLabelText('Motivo'), { target: { value: 'Combinado com a coordenação' } });
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(screen.getByText(/Só observação desde/)).toBeTruthy();
  });
});
