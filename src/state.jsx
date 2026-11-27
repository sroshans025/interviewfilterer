import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { api } from "./lib/api.js";
import { kvGet, kvSet } from "./lib/db.js";
import { uid } from "./lib/format.js";

const WORKSPACE_KEY = "workspace:v2";
const SETTINGS_KEY = "if:settings";
const THEME_KEY = "if:theme";
const MAX_ACTIVITY = 60;

export const DEFAULT_SETTINGS = {
  model: "model_a",
  anonymizeByDefault: false,
  companyName: "",
  senderName: "",
  pageSize: 10,
};

const EMPTY_WORKSPACE = {
  jd: "",
  mustHave: [],
  niceToHave: [],
  candidates: [],
  activity: [],
  updatedAt: null,
};

function readJson(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

/* ------------------------------------------------------------- reducer */

function withActivity(state, entry) {
  if (!entry) return state;
  const activity = [{ id: uid(), at: Date.now(), ...entry }, ...state.activity].slice(0, MAX_ACTIVITY);
  return { ...state, activity };
}

function reducer(state, action) {
  switch (action.type) {
    case "hydrate":
      return { ...EMPTY_WORKSPACE, ...action.workspace };
    case "setJob":
      return { ...state, ...action.patch };
    case "addCandidates": {
      const byHash = new Map(state.candidates.map((c) => [c.content_hash, c]));
      for (const c of action.candidates) {
        byHash.set(c.content_hash, {
          ...c,
          decision: byHash.get(c.content_hash)?.decision || c.recommendation,
          notes: byHash.get(c.content_hash)?.notes || "",
          addedAt: Date.now(),
        });
      }
      return withActivity({ ...state, candidates: [...byHash.values()] }, action.activity);
    }
    case "updateCandidate":
      return withActivity(
        { ...state, candidates: state.candidates.map((c) => (c.id === action.id ? { ...c, ...action.patch } : c)) },
        action.activity
      );
    case "bulkUpdate": {
      const ids = new Set(action.ids);
      return withActivity(
        { ...state, candidates: state.candidates.map((c) => (ids.has(c.id) ? { ...c, ...action.patch } : c)) },
        action.activity
      );
    }
    case "removeCandidates": {
      const ids = new Set(action.ids);
      return withActivity({ ...state, candidates: state.candidates.filter((c) => !ids.has(c.id)) }, action.activity);
    }
    case "log":
      return withActivity(state, action.entry);
    case "clear":
      return { ...EMPTY_WORKSPACE, activity: [{ id: uid(), at: Date.now(), kind: "clear", text: "Cleared the workspace" }] };
    default:
      return state;
  }
}

/* ------------------------------------------------------------- context */

const AppContext = createContext(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <AppProvider>");
  return ctx;
}

function useHashRoute() {
  const read = () => (window.location.hash.replace(/^#/, "") || "/").split("?")[0];
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  const navigate = useCallback((to) => {
    if (read() !== to) window.location.hash = to;
  }, []);
  return [route, navigate];
}

export function AppProvider({ children }) {
  const [workspace, dispatch] = useReducer(reducer, EMPTY_WORKSPACE);
  const [hydrated, setHydrated] = useState(false);
  const [settings, setSettingsState] = useState(() => readJson(localStorage, SETTINGS_KEY, DEFAULT_SETTINGS));
  const [secrets, setSecretsState] = useState(() => readJson(sessionStorage, "if:secrets", { apiKey: "", adminToken: "" }));
  const [theme, setThemeState] = useState(() => localStorage.getItem(THEME_KEY) || "system");
  const [anonymized, setAnonymized] = useState(() => {
    const saved = sessionStorage.getItem("if:anon");
    return saved === null ? readJson(localStorage, SETTINGS_KEY, DEFAULT_SETTINGS).anonymizeByDefault : saved === "1";
  });
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState(null);
  const [me, setMe] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [route, navigate] = useHashRoute();
  const [metricsVersion, setMetricsVersion] = useState(0);

  /* hydrate workspace from IndexedDB */
  useEffect(() => {
    kvGet(WORKSPACE_KEY)
      .then((saved) => saved && dispatch({ type: "hydrate", workspace: saved }))
      .finally(() => setHydrated(true));
  }, []);

  /* persist workspace (debounced) */
  const saveTimer = useRef(null);
  useEffect(() => {
    if (!hydrated) return undefined;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      kvSet(WORKSPACE_KEY, { ...workspace, updatedAt: Date.now() }).catch(() => {});
    }, 250);
    return () => clearTimeout(saveTimer.current);
  }, [workspace, hydrated]);

  /* flush the latest workspace immediately when the tab is hidden or closed */
  const latest = useRef(workspace);
  latest.current = workspace;
  useEffect(() => {
    if (!hydrated) return undefined;
    const flush = () => {
      clearTimeout(saveTimer.current);
      kvSet(WORKSPACE_KEY, { ...latest.current, updatedAt: Date.now() }).catch(() => {});
    };
    const onVisibility = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hydrated]);

  /* server config */
  const loadConfig = useCallback(() => {
    setConfigError(null);
    api.config().then(setConfig).catch((err) => setConfigError(err.message));
  }, []);
  useEffect(loadConfig, [loadConfig]);
  useEffect(() => {
    api.me().then(setMe).catch(() => setMe({ auth_enabled: false, authenticated: false, user: null }));
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      window.location.assign("/");
    }
  }, []);

  /* theme */
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && media.matches));
    apply();
    localStorage.setItem(THEME_KEY, theme);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => sessionStorage.setItem("if:anon", anonymized ? "1" : "0"), [anonymized]);

  const setSettings = useCallback((patch) => {
    setSettingsState((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const setSecrets = useCallback((patch) => {
    setSecretsState((prev) => {
      const next = { ...prev, ...patch };
      sessionStorage.setItem("if:secrets", JSON.stringify(next));
      return next;
    });
  }, []);

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (message, type = "success", opts = {}) => {
      const id = uid();
      setToasts((t) => [...t.slice(-1), { id, message, type, ...opts }]);
      setTimeout(() => dismissToast(id), opts.duration || (type === "error" ? 7000 : 4500));
      return id;
    },
    [dismissToast]
  );

  const value = useMemo(
    () => ({
      workspace,
      dispatch,
      hydrated,
      settings,
      setSettings,
      secrets,
      setSecrets,
      theme,
      setTheme: setThemeState,
      anonymized,
      setAnonymized,
      config,
      configError,
      reloadConfig: loadConfig,
      me,
      signOut,
      toasts,
      toast,
      dismissToast,
      route,
      navigate,
      metricsVersion,
      bumpMetrics: () => setMetricsVersion((v) => v + 1),
    }),
    [workspace, hydrated, settings, setSettings, secrets, setSecrets, theme, anonymized, config, configError, loadConfig, me, signOut, toasts, toast, dismissToast, route, navigate, metricsVersion]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
