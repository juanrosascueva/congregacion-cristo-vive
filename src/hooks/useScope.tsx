import { useState, useEffect, createContext, useContext, useCallback, useMemo } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useAuth } from "./useAuth";

export interface ActiveScope {
  campusId?: string;
  campusName?: string;
  ministryId?: string;
  ministryName?: string;
  groupId?: string;
  groupName?: string;
}

interface ScopeContextValue {
  scope: ActiveScope;
  setScope: (scope: ActiveScope) => void;
  canViewAll: boolean;
  scopeLabel: string;
}

const ScopeContext = createContext<ScopeContextValue>(null!);

export function useScope() {
  return useContext(ScopeContext);
}

const SCOPE_KEY = "cristovive_active_scope";

function loadScope(): ActiveScope {
  try {
    const data = localStorage.getItem(SCOPE_KEY);
    if (data) return JSON.parse(data);
  } catch {}
  return {};
}

function saveScope(scope: ActiveScope) {
  localStorage.setItem(SCOPE_KEY, JSON.stringify(scope));
}

export function ScopeProvider({ children }: { children: React.ReactNode }) {
  const { user, token } = useAuth();
  const [scope, setScopeState] = useState<ActiveScope>(loadScope);

  const campuses = useQuery(api.campus.list, user && token ? { token } : "skip");
  const validCampus = !scope.campusId || campuses?.some((campus) => campus._id === scope.campusId) === true;
  // ponytail: discard stale local campus IDs instead of migrating them; a migration is only needed if campus IDs are intentionally remapped.
  const activeScope = campuses === undefined || !validCampus ? {} : scope;

  useEffect(() => {
    if (campuses !== undefined && scope.campusId && !validCampus) {
      setScopeState({});
      saveScope({});
    }
  }, [campuses, scope.campusId, validCampus]);

  const ministries = useQuery(
    api.ministry.list,
    user && token && activeScope.campusId ? { token, campusId: activeScope.campusId as any } : "skip"
  );
  const groups = useQuery(
    api.group.list,
    user && token && activeScope.ministryId ? { token, ministryId: activeScope.ministryId as any } : "skip"
  );

  const setScope = useCallback((newScope: ActiveScope) => {
    setScopeState(newScope);
    saveScope(newScope);
  }, []);

  const canViewAll = user?.role === "pastor" || !activeScope.campusId;

  const scopeLabel = useMemo(() => {
    if (!activeScope.campusId) return "Toda la iglesia";
    let label = activeScope.campusName || "Sede";
    if (activeScope.ministryName) label += ` / ${activeScope.ministryName}`;
    if (activeScope.groupName) label += ` / ${activeScope.groupName}`;
    return label;
  }, [activeScope]);

  const value = useMemo(() => ({
    scope: activeScope,
    setScope,
    canViewAll,
    scopeLabel,
  }), [activeScope, setScope, canViewAll, scopeLabel]);

  return (
    <ScopeContext.Provider value={value}>
      {children}
    </ScopeContext.Provider>
  );
}
