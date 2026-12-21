import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthProvider } from '../../state/auth';
import { LoginPage } from './LoginPage';

afterEach(cleanup);
const setup = () =>
  render(
    <AuthProvider initialUserId={null}>
      <MemoryRouter initialEntries={['/entrar']}>
        <Routes>
          <Route path="/entrar" element={<LoginPage />} />
          <Route path="/" element={<p>Visão da rede</p>} />
          <Route path="/central" element={<p>Central</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

describe('Entrar', () => {
  it('valida os campos antes de enviar', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(screen.getByText('Informe um e-mail válido.')).toBeTruthy();
    expect(screen.getByText('Informe a senha.')).toBeTruthy();
  });

  it('não revela se o e-mail existe', async () => {
    setup();
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ninguem@exemplo.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'E-mail ou senha incorretos.');
  });

  it('perfil de operador entra direto na Central', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Marina Souza/ }));
    expect(screen.getByText('Central')).toBeTruthy();
  });

  it('recuperação de senha responde igual para qualquer e-mail', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Esqueci a senha' }));
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'qualquer@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(screen.getByText(/Se houver uma conta com esse endereço/)).toBeTruthy();
  });
});
