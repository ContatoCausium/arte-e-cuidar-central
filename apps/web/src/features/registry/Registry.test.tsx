import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../state/auth';
import { RegistryProvider } from '../../state/registry';
import { DevicesProvider } from '../../state/devices';
import { IncidentsProvider } from '../../state/incidents';
import { RegistryPage } from './RegistryPage';
import { UnitDetailPage } from './UnitDetailPage';

afterEach(cleanup);

const setup = (userId: string, path = '/unidades') =>
  render(
    <AuthProvider initialUserId={userId}>
      <RegistryProvider>
        <DevicesProvider>
        <IncidentsProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/unidades" element={<RegistryPage />} />
            <Route path="/unidades/:id" element={<UnitDetailPage />} />
          </Routes>
        </MemoryRouter>
        </IncidentsProvider>
        </DevicesProvider>
      </RegistryProvider>
    </AuthProvider>,
  );

describe('Unidades e residentes', () => {
  it('gestor vê só a própria unidade', () => {
    setup('usr-rafael');
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(2);
    expect(screen.getByText('Unidade Norte')).toBeTruthy();
    expect(screen.queryByText('Unidade Sul')).toBeNull();
  });

  it('operador não vê botões de cadastro', () => {
    setup('usr-marina');
    expect(screen.getByText('Somente leitura para o seu perfil')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Nova unidade/ })).toBeNull();
  });

  it('busca residentes por nome e mostra o estado vazio', () => {
    setup('usr-helena', '/unidades?aba=residentes');
    fireEvent.change(screen.getByLabelText('Buscar residente'), { target: { value: 'A-12' } });
    expect(screen.getByText('Residente A-12')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Buscar residente'), { target: { value: 'zzz' } });
    expect(screen.getByText('Nenhum residente encontrado')).toBeTruthy();
  });

  it('cadastra um residente num leito livre e mostra na unidade', () => {
    setup('usr-helena', '/unidades/u-norte');
    fireEvent.click(screen.getByRole('button', { name: /Novo ambiente/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Quarto 21' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar ambiente' }));
    expect(screen.getByRole('rowheader', { name: /Quarto 21/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Novo residente/ }));
    fireEvent.change(screen.getByLabelText('Nome autorizado'), { target: { value: 'Residente Teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar residente' }));
    expect(screen.getByText('Escolha o ambiente.')).toBeTruthy();

    const room = screen.getByLabelText('Quarto') as HTMLSelectElement;
    const opt = within(room).getByRole('option', { name: 'Quarto 21' }) as HTMLOptionElement;
    fireEvent.change(room, { target: { value: opt.value } });
    fireEvent.click(screen.getByLabelText(/Leito 1/));
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar residente' }));
    expect(screen.getAllByRole('button', { name: /Residente Teste/ }).length).toBeGreaterThan(0);
  });
});
