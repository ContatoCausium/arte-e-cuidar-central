import { BrowserRouter, MemoryRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { LabBar } from './components/LabBar';
import { Sidebar } from './components/Sidebar';
import { LoginPage } from './features/auth/LoginPage';
import { UsersPage } from './features/users/UsersPage';
import { RegistryPage } from './features/registry/RegistryPage';
import { UnitDetailPage } from './features/registry/UnitDetailPage';
import { AuthProvider, useAuth, useUser } from './state/auth';
import { canView, homePath, type Module } from './domain/access';
import { RegistryProvider } from './state/registry';
import { CentralPage } from './features/central/CentralPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { PlannedPage } from './features/PlannedPage';
import { IncidentsProvider } from './state/incidents';

/** Rota de um módulo: sem acesso, leva para a primeira tela permitida. */
function Guard({ mod, children }: { mod: Module; children: React.ReactNode }) {
  const user = useUser();
  if (canView(user, mod)) return <>{children}</>;
  const home = homePath(user);
  return home === '/sem-acesso' ? <NoAccess /> : <Navigate to={home} replace />;
}

function NoAccess() {
  return <PlannedPage title="Sem acesso" items={['Seu usuário ainda não tem nenhum módulo liberado.', 'Peça ao proprietário da rede para ajustar o seu acesso.']} />;
}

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
            <Route index element={<Guard mod="rede"><DashboardPage /></Guard>} />
            <Route path="central" element={<Guard mod="central"><CentralPage /></Guard>} />
            <Route path="rondas" element={<Guard mod="rondas"><PlannedPage title="Rondas noturnas" items={['Janela 23:00–06:00 por unidade e ambiente', 'Linha do tempo da noite com lacunas e períodos sem cobertura', 'Conformidade operacional só com parâmetros configurados']} /></Guard>} />
            <Route path="unidades" element={<Guard mod="cadastro"><RegistryPage /></Guard>} />
            <Route path="unidades/:id" element={<Guard mod="cadastro"><UnitDetailPage /></Guard>} />
            <Route path="cameras" element={<Guard mod="cameras"><PlannedPage title="Câmeras" items={['Saúde por unidade: online, instável, offline, desconhecida', 'Episódios de indisponibilidade com início, fim e duração', 'Cadastro sem expor credenciais de stream']} /></Guard>} />
            <Route path="deteccoes" element={<Guard mod="deteccoes"><PlannedPage title="Detecções" items={['Lista de detecções com modelo, versão, score e estado', 'Políticas versionadas com teste sintético e aprovação', 'Catálogo de modelos com rollback']} /></Guard>} />
            <Route path="usuarios" element={<Guard mod="usuarios"><UsersPage /></Guard>} />
            <Route path="sem-acesso" element={<NoAccess />} />
            <Route path="*" element={<PlannedPage title="Página não encontrada" items={['Use a navegação ao lado para voltar.']} />} />
          </Route>
        </Routes>
      </Router>
    </IncidentsProvider>
    </RegistryProvider>
    </AuthProvider>
  );
}
