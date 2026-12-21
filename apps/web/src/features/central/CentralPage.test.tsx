import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(cleanup);
import { IncidentsProvider } from '../../state/incidents';
import { CentralPage } from './CentralPage';

const setup = () =>
  render(
    <IncidentsProvider>
      <MemoryRouter><CentralPage /></MemoryRouter>
    </IncidentsProvider>,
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
});
