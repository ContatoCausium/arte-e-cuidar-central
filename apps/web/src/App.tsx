import { BrowserRouter, MemoryRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { LabBar } from './components/LabBar';
import { Sidebar } from './components/Sidebar';
import { LoginPage } from './features/auth/LoginPage';
import { RegistryPage } from './features/registry/RegistryPage';
import { UnitDetailPage } from './features/registry/UnitDetailPage';
import { AuthProvider, useAuth } from './state/auth';
import { RegistryProvider } from './state/registry';
import { CentralPage } from './features/central/CentralPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { PlannedPage } from './features/PlannedPage';
import { IncidentsProvider } from './state/incidents';

function Shell() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  return (
    <div className="app">
      <a className="skip" href="#main">Pular para o conteúdo</a>
      <LabBar />
      <div className="shell">
        <Sidebar />
        <main id="main" className="shell__main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Prévia publicada fora de um servidor (artefato): rotas em memória, sem depender da URL. */
const Router = import.meta.env.VITE_ROUTER === 'memory' ? MemoryRouter : BrowserRouter;

export default function App() {
  return (
    <AuthProvider>
    <RegistryProvider>
    <IncidentsProvider>
      <Router>
        <Routes>
          <Route path="entrar" element={<LoginPage />} />
          <Route element={<Shell />}>
            <Route index element={<DashboardPage />} />
            <Route path="central" element={<CentralPage />} />
            <Route path="rondas" element={<PlannedPage title="Rondas noturnas" items={['Janela 23:00–06:00 por unidade e ambiente', 'Linha do tempo da noite com lacunas e períodos sem cobertura', 'Conformidade operacional só com parâmetros configurados']} />} />
            <Route path="unidades" element={<RegistryPage />} />
            <Route path="unidades/:id" element={<UnitDetailPage />} />
            <Route path="cameras" element={<PlannedPage title="Câmeras" items={['Saúde por unidade: online, instável, offline, desconhecida', 'Episódios de indisponibilidade com início, fim e duração', 'Cadastro sem expor credenciais de stream']} />} />
            <Route path="deteccoes" element={<PlannedPage title="Detecções" items={['Lista de detecções com modelo, versão, score e estado', 'Políticas versionadas com teste sintético e aprovação', 'Catálogo de modelos com rollback']} />} />
            <Route path="usuarios" element={<PlannedPage title="Usuários e auditoria" items={['Convites, perfis e escopos por unidade', 'Sessões e revogação imediata', 'Auditoria somente leitura, filtrável']} />} />
            <Route path="*" element={<PlannedPage title="Página não encontrada" items={['Use a navegação ao lado para voltar.']} />} />
          </Route>
        </Routes>
      </Router>
    </IncidentsProvider>
    </RegistryProvider>
    </AuthProvider>
  );
}
