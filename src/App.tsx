import ChildrenMinistry from "./components/ChildrenMinistry";
import ChurchFinance from "./components/ChurchFinance";
import ChurchFinanceReport from "./components/ChurchFinanceReport";
import { useState, useCallback, useEffect, useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { useAttendanceMap } from "./hooks/useAttendanceMap";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { ScopeProvider, useScope } from "./hooks/useScope";
import Layout from "./components/Layout";
import Dashboard from "./components/Dashboard";
import Asistencia from "./components/Asistencia";
import Jovenes from "./components/Jovenes";
import Profile from "./components/Profile";
import Ajustes from "./components/Ajustes";
import ReportsPanel from "./components/ReportsPanel";
import Campana from "./components/Campana";
import LoginPage from "./components/LoginPage";
import AccessControl from "./components/AccessControl";
import AuditPanel from "./components/AuditPanel";
import PublicTeenRegistration from "./components/PublicTeenRegistration";
import Seguimiento from "./components/Seguimiento";
import Administracion from "./components/Administracion";
import ChurchDirectory from "./components/ChurchDirectory";
import VisitorRegistration from "./components/VisitorRegistration";
import ChurchCalendar, { CheckIn } from "./components/ChurchCalendar";
import ChurchTraining, { MyTraining } from "./components/ChurchTraining";
import { MyServiceShifts } from "./components/ServiceShifts";

const DARK_KEY = "cristovive_dark_mode";

function AppContent() {
  const [passwordResetToken, setPasswordResetToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#reset-password?")) {
      setPasswordResetToken(null);
      return;
    }
    const token = new URLSearchParams(hash.slice("#reset-password?".length)).get("token");
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setPasswordResetToken(token ?? "");
  }, []);

  const publicRegistrationToken = new URLSearchParams(window.location.search).get("t");
  const shortRegistrationCode = window.location.pathname.match(/^\/r\/([a-zA-Z0-9]+)$/)?.[1] || "";
  const isPublicRegistration = window.location.pathname === "/registro-adolescente" || Boolean(shortRegistrationCode);

  if (window.location.pathname === "/visita") {
    const secret = new URLSearchParams(window.location.hash.slice(1)).get("clave") || "";
    return <VisitorRegistration secret={secret} />;
  }

  if (isPublicRegistration) {
    return <PublicTeenRegistration publicToken={publicRegistrationToken || ""} shortCode={shortRegistrationCode} />;
  }

  const { user, token, logout, loading: authLoading } = useAuth();

  if (passwordResetToken !== null && passwordResetToken !== undefined) {
    return <LoginPage initialResetToken={passwordResetToken} onRecoveryComplete={() => setPasswordResetToken(null)} />;
  }

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-ink/5 animate-pulse mb-3" />
          <p className="text-sm text-ink/50">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const checkInCode = new URLSearchParams(window.location.hash.slice(1)).get("asistencia");
  if (token && checkInCode) return <CheckIn token={token} code={checkInCode} />;

  if (user.role === "member" && token) {
    return <main className="mx-auto min-h-screen max-w-4xl space-y-4 px-4 py-6 text-ink">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm font-semibold text-primary-700">Congregación Cristo Vive</p><h1 className="font-display text-3xl font-bold">Mis cursos</h1></div>
        <button className="game-pill game-pill--outline" onClick={() => void logout()}>Cerrar sesión</button>
      </header>
      <MyTraining token={token} />
      <MyServiceShifts token={token} />
    </main>;
  }

  return <AuthenticatedApp />;
}

function FinanceWorkspace({ token, view }: { token: string; view: "ledger" | "inventory" | "report" | "campuses" }) {
  const campuses = useQuery(api.churchFinance.campuses, { token });
  const [selected, setSelected] = useState("");
  if (!campuses) return <p role="status">Cargando sedes…</p>;
  if (campuses.length === 0) return <p>No tienes acceso financiero a ninguna sede.</p>;
  const active = campuses.find(campus => campus.campusId === selected) ?? campuses[0];
  return <div className="space-y-4">
    <label className="block max-w-sm text-sm font-semibold">Sede<select className="mt-1 block w-full rounded-lg border border-ink/20 bg-card px-3 py-2" value={view === "campuses" ? selected : active.campusId} onChange={event => setSelected(event.target.value)}>{view === "campuses" && <option value="">Todas las sedes autorizadas</option>}{campuses.map(campus => <option key={campus.campusId} value={campus.campusId}>{campus.campusName}</option>)}</select></label>
    {view === "report" || view === "campuses" ? <ChurchFinanceReport token={token} campusId={view === "campuses" && !selected ? undefined : active.campusId} campusName={view === "campuses" && !selected ? "Sedes autorizadas" : active.campusName} byCampus={view === "campuses"} /> : <ChurchFinance key={active.campusId + view} token={token} campusId={active.campusId} campusName={active.campusName} initialTab={view} />}
  </div>;
}

function AuthenticatedApp() {
  const childScan = window.location.hash.startsWith("#infantil?")
    ? new URLSearchParams(window.location.hash.slice("#infantil?".length)) : null;
  const scannedCampus = childScan?.get("sede") ?? "";
  const scannedChild = childScan?.get("persona") ?? "";
  const validChildScan = /^[a-z0-9]{32}$/.test(scannedCampus) && /^[a-z0-9]{32}$/.test(scannedChild);
  const [currentRoute, setCurrentRoute] = useState(validChildScan ? "infantil" : "dashboard");
  const [currentProfileId, setCurrentProfileId] = useState<string | null>(null);
  const [dark, setDark] = useState(() => localStorage.getItem(DARK_KEY) === "true");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem(DARK_KEY, String(dark));
  }, [dark]);

  const { token } = useAuth();
  const { scope } = useScope();
  const campuses = useQuery(api.people.campuses, token ? { token } : "skip");
  const trainingCampuses = useQuery(api.training.campuses, token ? { token } : "skip");
  const [churchCampusId, setChurchCampusId] = useState(validChildScan ? scannedCampus : "");
  const churchCampus = campuses?.find(campus => campus.campusId === churchCampusId)
    ?? campuses?.find(campus => campus.campusId === scope.campusId) ?? campuses?.[0];
  const trainingCampus = trainingCampuses?.find(campus => campus.campusId === churchCampusId)
    ?? trainingCampuses?.find(campus => campus.campusId === scope.campusId) ?? trainingCampuses?.[0];
  const campusPicker = (options: NonNullable<typeof campuses>, activeId: string) => <label className="mb-4 block max-w-sm text-sm font-semibold">Sede<select className="mt-1 block w-full rounded-lg border border-ink/20 bg-card px-3 py-2" value={activeId} onChange={event => setChurchCampusId(event.target.value)}>{options.map(campus => <option key={campus.campusId} value={campus.campusId}>{campus.campusName}</option>)}</select></label>;
  const allTeens = useQuery(api.teens.list, token ? { token } : {});
  
  const teens = useMemo(() => {
    if (!allTeens) return undefined;
    return allTeens.filter(t => {
      if (scope.campusId && t.campusId !== scope.campusId) return false;
      if (scope.ministryId && t.ministryId !== scope.ministryId) return false;
      if (scope.groupId && t.groupId !== scope.groupId) return false;
      return true;
    });
  }, [allTeens, scope]);
  const attendanceMap = useAttendanceMap();

  const navigate = useCallback((route: string, profileId?: string | null) => {
    setCurrentRoute(route);
    setCurrentProfileId(profileId ?? null);
  }, []);

  if (teens === undefined || attendanceMap === undefined) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-paper">
        <div className="text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-ink/5 animate-pulse mb-3" />
          <p className="text-sm text-ink/50">Cargando...</p>
        </div>
      </div>
    );
  }

  const profileTeen = currentProfileId
    ? (currentRoute === "personas" ? allTeens : teens)?.find((t) => t._id === currentProfileId)
    : null;

  const renderView = () => {
    if (profileTeen) {
      return (
        <Profile
          teen={profileTeen}
          attendanceMap={attendanceMap}
          onBack={() => {
            setCurrentProfileId(null);
          }}
          onDeleted={() => {
            setCurrentProfileId(null);
            setCurrentRoute("jovenes");
          }}
        />
      );
    }
    switch (currentRoute) {
      case "personas":
        return churchCampus && token && campuses ? <>{campusPicker(campuses, churchCampus.campusId)}<ChurchDirectory key={churchCampus.campusId} {...churchCampus} token={token} onOpenTeen={(id) => navigate("personas", id)} /></> :
          <p className="p-4 text-sm">El directorio no está habilitado para tu cuenta.</p>;
      case "calendario":
        return churchCampus && token && campuses ? <>{campusPicker(campuses, churchCampus.campusId)}<ChurchCalendar key={churchCampus.campusId} {...churchCampus} token={token} onOpenAttendance={() => navigate("asistencia")} /></> :
          <p className="p-4 text-sm">El calendario no está habilitado para tu cuenta.</p>;
      case "formacion":
        return trainingCampus && token && trainingCampuses ? <>{campusPicker(trainingCampuses, trainingCampus.campusId)}<ChurchTraining key={trainingCampus.campusId} {...trainingCampus} token={token} /></> :
          <p className="p-4 text-sm">Formación no está habilitada para tu cuenta.</p>;
      case "dashboard":
        return (
          <Dashboard
            teens={teens}
            attendanceMap={attendanceMap}
            onOpenProfile={(id) => navigate(currentRoute, id)}
            onNavigate={navigate}
          />
        );
      case "finanzas":
      case "cuentas-saldos":
        return token ? <FinanceWorkspace token={token} view="ledger" /> : null;
      case "inventario":
        return token ? <FinanceWorkspace token={token} view="inventory" /> : null;
      case "informes-finanzas":
      case "informes-sedes":
        return token ? <FinanceWorkspace token={token} view={currentRoute === "informes-sedes" ? "campuses" : "report"} /> : null;
      case "infantil":
        return churchCampus && token && campuses ? <>{campusPicker(campuses, churchCampus.campusId)}<ChildrenMinistry key={churchCampus.campusId} {...churchCampus} token={token} initialPersonId={validChildScan && churchCampus.campusId === scannedCampus ? scannedChild as Id<"people"> : undefined} /></> : <p>Módulo no disponible en esta sede.</p>;
      case "asistencia":
        return (
          <Asistencia
            teens={teens}
            attendanceMap={attendanceMap}
            onOpenProfile={(id) => navigate(currentRoute, id)}
            onNavigate={navigate}
          />
        );
      case "jovenes":
        return (
          <Jovenes
            teens={teens}
            attendanceMap={attendanceMap}
            onOpenProfile={(id) => navigate(currentRoute, id)}
          />
        );
      case "reportes":
        return <ReportsPanel teens={teens} attendanceMap={attendanceMap} onOpenProfile={(id) => navigate(currentRoute, id)} />;
      case "campana":
      case "seguimiento":
        return <Seguimiento onOpenProfile={(id) => navigate(currentRoute, id)} />;
      case "ia":
        return <ReportsPanel teens={teens} attendanceMap={attendanceMap} onOpenProfile={(id) => navigate(currentRoute, id)} initialTab="ia" />;
      case "ajustes":
      case "administracion":
        return <Administracion teens={teens} attendanceMap={attendanceMap} dark={dark} setDark={setDark} />;
      case "accesos":
        return <Administracion teens={teens} attendanceMap={attendanceMap} dark={dark} setDark={setDark} />;
      case "auditoria":
        return <Administracion teens={teens} attendanceMap={attendanceMap} dark={dark} setDark={setDark} />;
      default:
        return null;
    }
  };

  return (
    <Layout currentRoute={currentRoute} onNavigate={navigate} dark={dark} setDark={setDark} showChurchDirectory={Boolean(campuses?.length)} showTraining={Boolean(trainingCampuses?.length)}>
      {currentRoute === "dashboard" && token && <MyServiceShifts token={token} />}
      {renderView()}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ScopeProvider>
        <AppContent />
      </ScopeProvider>
    </AuthProvider>
  );
}
