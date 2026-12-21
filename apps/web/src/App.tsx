import { Flask } from '@phosphor-icons/react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { CentralPage } from './features/central/CentralPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { PlannedPage } from './features/PlannedPage';
import { IncidentsProvider } from './state/incidents';

function Shell() {
  return (
    <div className="app">
      <a className="skip" href="#main">Pular para o conteúdo</a>
      <div className="labbar" role="note">
        <Flask size={14} weight="bold" aria-hidden="true" />
        <strong>Ambiente de laboratório</strong>
        <span className="labbar__sep" aria-hidden="true" />
        <span>Eventos, pessoas e números são sintéticos. Nenhuma câmera real conectada.</span>
      </div>
      <div className="shell">
        <Sidebar />
        <main id="main" className="shell__main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <IncidentsProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<DashboardPage />} />
            <Route path="central" element={<CentralPage />} />
            <Route path="rondas" element={<PlannedPage title="Rondas noturnas" items={['Janela 23:00–06:00 por unidade e ambiente', 'Linha do tempo da noite com lacunas e períodos sem cobertura', 'Conformidade operacional só com parâmetros configurados']} />} />
            <Route path="unidades" element={<PlannedPage title="Unidades e residentes" items={['Unidades, ambientes e leitos', 'Residentes com dados mínimos e vínculo por vigência', 'Histórico preservado, sem exclusão física']} />} />
            <Route path="cameras" element={<PlannedPage title="Câmeras" items={['Saúde por unidade: online, instável, offline, desconhecida', 'Episódios de indisponibilidade com início, fim e duração', 'Cadastro sem expor credenciais de stream']} />} />
            <Route path="deteccoes" element={<PlannedPage title="Detecções" items={['Lista de detecções com modelo, versão, score e estado', 'Políticas versionadas com teste sintético e aprovação', 'Catálogo de modelos com rollback']} />} />
            <Route path="usuarios" element={<PlannedPage title="Usuários e auditoria" items={['Convites, perfis e escopos por unidade', 'Sessões e revogação imediata', 'Auditoria somente leitura, filtrável']} />} />
            <Route path="*" element={<PlannedPage title="Página não encontrada" items={['Use a navegação ao lado para voltar.']} />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </IncidentsProvider>
  );
}
