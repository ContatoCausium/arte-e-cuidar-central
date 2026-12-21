import { BrowserRouter, MemoryRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { LabBar } from './components/LabBar';
import { Sidebar } from './components/Sidebar';
import { LoginPage } from './features/auth/LoginPage';
import { CamerasPage } from './features/cameras/CamerasPage';
import { AccountPage } from './features/account/AccountPage';
import { AuditPage } from './features/audit/AuditPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { TvPage } from './features/tv/TvPage';
import { MonthlyReportPage } from './features/reports/MonthlyReportPage';
import { TrainingPage } from './features/training/TrainingPage';
import { PhotoTestPage } from './features/phototest/PhotoTestPage';
import { DesignSystemPage } from './features/design/DesignSystemPage';
import { DetectionsPage } from './features/detections/DetectionsPage';
import { RoundsPage } from './features/rounds/RoundsPage';
import { UsersPage } from './features/users/UsersPage';
import { RegistryPage } from './features/registry/RegistryPage';
import { UnitDetailPage } from './features/registry/UnitDetailPage';
import { AuthProvider, useAuth, useUser } from './state/auth';
import { canView, homePath, type Module } from './domain/access';
import { RegistryProvider } from './state/registry';
import { DevicesProvider } from './state/devices';
import { SettingsProvider } from './state/settings';
import { CentralPage } from './features/central/CentralPage';
import { FallsPage } from './features/falls/FallsPage';
import { ImpactPage } from './features/impact/ImpactPage';
import { FallsProvider } from './state/falls';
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

/** Telas de parede: sem menu lateral, mas com login e o aviso de laboratório. */
function Bare() {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/entrar" replace state={{ from: location.pathname + location.search }} />;
  return <div className="app"><LabBar /><Outlet /></div>;
}

function Loading() {
  return <div className="boot" role="status" aria-live="polite">Conferindo sua sessão…</div>;
}

function Shell() {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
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
    <SettingsProvider>
    <DevicesProvider>
    <IncidentsProvider>
    <FallsProvider>
      <Router>
        <Routes>
          <Route path="entrar" element={<LoginPage />} />
          <Route element={<Bare />}>
            <Route path="tv" element={<Guard mod="central"><TvPage /></Guard>} />
          </Route>
          <Route element={<Shell />}>
            <Route index element={<Guard mod="rede"><DashboardPage /></Guard>} />
            <Route path="central" element={<Guard mod="central"><CentralPage /></Guard>} />
            <Route path="relatorio" element={<Guard mod="rede"><MonthlyReportPage /></Guard>} />
            <Route path="quedas" element={<Guard mod="cadastro"><FallsPage /></Guard>} />
            <Route path="antes-e-depois" element={<Guard mod="rede"><ImpactPage /></Guard>} />
            <Route path="treino" element={<Guard mod="central"><TrainingPage /></Guard>} />
            <Route path="rondas" element={<Guard mod="rondas"><RoundsPage /></Guard>} />
            <Route path="unidades" element={<Guard mod="cadastro"><RegistryPage /></Guard>} />
            <Route path="unidades/:id" element={<Guard mod="cadastro"><UnitDetailPage /></Guard>} />
            <Route path="cameras" element={<Guard mod="cameras"><CamerasPage /></Guard>} />
            <Route path="teste-imagem" element={<Guard mod="cameras"><PhotoTestPage /></Guard>} />
            <Route path="deteccoes" element={<Guard mod="deteccoes"><DetectionsPage /></Guard>} />
            <Route path="usuarios" element={<Guard mod="usuarios"><UsersPage /></Guard>} />
            <Route path="auditoria" element={<Guard mod="auditoria"><AuditPage /></Guard>} />
            <Route path="configuracoes" element={<Guard mod="config"><SettingsPage /></Guard>} />
            <Route path="conta" element={<AccountPage />} />
            <Route path="design" element={<Guard mod="config"><DesignSystemPage /></Guard>} />
            <Route path="sem-acesso" element={<NoAccess />} />
            <Route path="*" element={<PlannedPage title="Página não encontrada" items={['Use a navegação ao lado para voltar.']} />} />
          </Route>
        </Routes>
      </Router>
    </FallsProvider>
    </IncidentsProvider>
    </DevicesProvider>
    </SettingsProvider>
    </RegistryProvider>
    </AuthProvider>
  );
}
