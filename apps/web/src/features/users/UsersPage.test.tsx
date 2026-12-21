import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../state/auth';
import { RegistryProvider } from '../../state/registry';
import { UsersPage } from './UsersPage';

afterEach(cleanup);
const setup = (id: string) => render(
  <AuthProvider initialUserId={id}><RegistryProvider><MemoryRouter><UsersPage /></MemoryRouter></RegistryProvider></AuthProvider>,
);

describe('Usuários e acessos', () => {
  it('proprietário convida uma gestora só para a Unidade Sul', () => {
    setup('usr-bruno');
    fireEvent.click(screen.getByRole('button', { name: /Convidar pessoa/ }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Joana Lima' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'joana@lab.arteecuidar.test' } });
    fireEvent.click(screen.getByLabelText(/Gestor de unidade/));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar convite' }));
    expect(screen.getByText('Escolha ao menos uma unidade ou marque toda a rede.')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Unidade Sul'));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar convite' }));
    fireEvent.click(screen.getByRole('button', { name: /Convites pendentes/ }));
    expect(screen.getByText('Joana Lima')).toBeTruthy();
  });

  it('administradora não vê a opção de criar proprietário', () => {
    setup('usr-helena');
    fireEvent.click(screen.getByRole('button', { name: /Convidar pessoa/ }));
    expect(screen.queryByLabelText(/Proprietário/)).toBeNull();
  });

  it('auditor vê a lista mas não convida', () => {
    setup('usr-paulo');
    expect(screen.getByText('Bruno')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Convidar pessoa/ })).toBeNull();
  });
});
