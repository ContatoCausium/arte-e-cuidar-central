import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { DevicesProvider } from '../../state/devices';
import { IncidentsProvider } from '../../state/incidents';
import { RegistryProvider } from '../../state/registry';
import { TvPage } from './TvPage';

afterEach(cleanup);

describe('Modo TV', () => {
  it('mostra o alerta crítico sem responsável em tela cheia e volta ao mosaico', () => {
    render(<RegistryProvider><DevicesProvider><IncidentsProvider><MemoryRouter><TvPage /></MemoryRouter></IncidentsProvider></DevicesProvider></RegistryProvider>);
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Abrir na Central/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Voltar ao mosaico/ }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('list', { name: 'Câmeras' })).toBeTruthy();
    expect(screen.getByText(/Esta tela só mostra/)).toBeTruthy();
  });
});
