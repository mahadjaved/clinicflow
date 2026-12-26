import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { cloneDB, subscribe } from "./services/db.js";
import { LoadingState, ErrorState, Toasts } from "./components/ui.jsx";

const Ctx = createContext(null);
export const AppCtx = Ctx; // exported for test harnesses
export function useApp() { return useContext(Ctx); }

export function AppProvider({ children }) {
  const [db, setDb] = useState(null);
  const [error, setError] = useState(null);
  const [toasts, setToasts] = useState([]);

  // Simulated async load — a real API client would replace this and cloneDB.
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      try {
        const data = cloneDB();
        if (alive) { setDb(data); setError(null); }
      } catch (e) {
        console.error(e);
        if (alive) setError(e?.message || "Failed to load the local mock database.");
      }
    }, 350);
    const unsub = subscribe(() => { try { setDb(cloneDB()); } catch (e) { setError(e?.message || "Data error"); } });
    return () => { alive = false; clearTimeout(t); unsub(); };
  }, []);

  const toast = useCallback((message, kind = "success") => {
    const id = Math.random().toString(36).slice(2);
    setToasts(t => [...t, { id, message, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4200);
  }, []);

  const run = useCallback((fn, successMsg) => {
    try { const r = fn(); if (successMsg) toast(successMsg); return r; }
    catch (e) {
      if (e && e.errors) toast(Object.values(e.errors)[0], "error");
      else toast(e?.message || "Something went wrong", "error");
      throw e;
    }
  }, [toast]);

  const value = { db, toast, run, toasts };

  return (
    <Ctx.Provider value={value}>
      {!db && !error && <LoadingState label="Loading clinic data…" />}
      {error && <ErrorState message={error} onRetry={() => window.location.reload()} />}
      {db && children}
      <Toasts toasts={toasts} />
    </Ctx.Provider>
  );
}
