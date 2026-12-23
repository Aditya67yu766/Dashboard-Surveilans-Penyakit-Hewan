"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { apiListInvestigations, INVESTIGATIONS_CHANGE_EVENT } from "@/lib/api";
import type { Investigation } from "@/lib/investigations";

export type InvestigationsStore = {
  investigations: Investigation[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

type State = { investigations: Investigation[]; loading: boolean; error: string | null };

const InvestigationsContext = createContext<InvestigationsStore | null>(null);

/**
 * Menyimpan daftar investigasi di satu provider untuk seluruh halaman
 * terautentikasi. Data awal dikirim dari server (SSR) sehingga halaman tidak
 * perlu menunggu waterfall fetch API setelah hidrasi.
 */
export function InvestigationsProvider({
  initialInvestigations,
  children,
}: {
  initialInvestigations?: Investigation[];
  children: React.ReactNode;
}) {
  const [state, setState] = useState<State>(() =>
    initialInvestigations
      ? { investigations: initialInvestigations, loading: false, error: null }
      : { investigations: [], loading: true, error: null },
  );
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setState((current) => ({ ...current, loading: true }));
    try {
      const data = await apiListInvestigations();
      if (id !== requestId.current) return;
      setState({ investigations: data, error: null, loading: false });
    } catch (err) {
      if (id !== requestId.current) return;
      setState({
        error: err instanceof Error ? err.message : "Gagal memuat investigasi.",
        investigations: [],
        loading: false,
      });
    }
  }, []);

  useEffect(() => {
    const initialTimer = initialInvestigations ? null : window.setTimeout(() => void load(), 0);
    const onChange = () => {
      void load();
    };
    window.addEventListener(INVESTIGATIONS_CHANGE_EVENT, onChange);
    return () => {
      if (initialTimer !== null) window.clearTimeout(initialTimer);
      window.removeEventListener(INVESTIGATIONS_CHANGE_EVENT, onChange);
    };
  }, [initialInvestigations, load]);

  const refresh = useCallback(() => {
    void load();
  }, [load]);

  const value = useMemo<InvestigationsStore>(
    () => ({
      investigations: state.investigations,
      loading: state.loading,
      error: state.error,
      refresh,
    }),
    [state, refresh],
  );

  return <InvestigationsContext.Provider value={value}>{children}</InvestigationsContext.Provider>;
}

export function useInvestigationsStore(): InvestigationsStore {
  const context = useContext(InvestigationsContext);
  if (!context) {
    throw new Error("useInvestigationsStore harus digunakan di dalam InvestigationsProvider.");
  }
  return context;
}

export function useInvestigations(): Investigation[] {
  return useInvestigationsStore().investigations;
}

export function useHasHydrated() {
  return useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
}
