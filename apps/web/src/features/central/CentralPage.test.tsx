import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(cleanup);
import { AuthProvider } from '../../state/auth';
import { IncidentsProvider } from '../../state/incidents';
import { CentralPage } from './CentralPage';

const setup = () =>
  render(
    <AuthProvider initialUserId="usr-marina"><IncidentsProvider>
      <MemoryRouter><CentralPage /></MemoryRouter>
    </IncidentsProvider></AuthProvider>,
  );

describe('Central 24h', () => {
  it('mostra a fila com o crítico primeiro e deixa claro que a imagem é simulada', () => {
    setup();
    const options = within(screen.getByRole('listbox', { name: 'Alertas' })).getAllByRole('option');
    expect(within(options[0]).getByText('Crítico')).toBeTruthy();
    expect(screen.getByText(/Imagem simulada, sem pessoas reais/)).toBeTruthy();
    expect(screen.queryByText(/ao vivo/i)).toBeNull();
  });

  it('assume o alerta pelo atalho 1 e registra na linha do tempo', () => {
    setup();
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByText('Assumido por Você')).toBeTruthy();
  });

  it('ignora atalhos enquanto digita na nota', () => {
    setup();
    const note = screen.getByLabelText(/Nota do operador/);
    fireEvent.keyDown(note, { key: '1' });
    expect(screen.queryByText('Assumido por Você')).toBeNull();
  });

  it('avisa quando a ação ainda não está disponível', () => {
    setup();
    fireEvent.keyDown(window, { key: '2' });
    expect(screen.getByText('Assuma o alerta primeiro.')).toBeTruthy();
  });

  it('queda de conexão mostra aviso e bloqueia ações até reconectar', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Simular queda de conexão' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Sem conexão com a Central/);
    fireEvent.keyDown(window, { key: '1' });
    expect(screen.getByText(/A ação não foi registrada/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reconectar' }));
    expect(screen.getByText(/Conexão restabelecida/)).toBeTruthy();
  });

  it('passar o turno exige resumo', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: /Passar turno/ }));
    const dialog = screen.getByRole('dialog', { name: 'Passar o turno' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Passar turno' }));
    expect(screen.getByText('Escreva o resumo do turno.')).toBeTruthy();
  });

  it('o replay mostra só o boneco e avisa que é simulado', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Replay com boneco' }));
    expect(screen.getByText(/sem vídeo e sem rosto/)).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Posição no replay' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Replay com boneco/ })).toBeTruthy();
  });

  it('depois de acionar a unidade, o próximo passo é registrar a chegada', () => {
    setup();
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: '2' });
    fireEvent.keyDown(window, { key: '4' });
    fireEvent.change(screen.getByLabelText('Com quem falou'), { target: { value: 'Bia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Falei com a unidade' }));
    fireEvent.click(screen.getByRole('button', { name: /Equipe chegou/ }));
    expect(screen.getByText('Equipe da unidade chegou ao ambiente')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Equipe chegou/ })).toBeNull();
  });
});
