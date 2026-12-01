"use client";

import { useSyncExternalStore } from "react";
import { apiListInvestigations, INVESTIGATIONS_CHANGE_EVENT } from "@/lib/api";
import type { Investigation } from "@/lib/investigations";

export type InvestigationsStore = {
  investigations: Investigation[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

type State = { investigations: Investigation[]; loading: boolean; error: string | null };

const SERVER_STATE: State = { investigations: [], loading: true, error: null };

let state: State = { investigations: [], loading: true, error: null };
const listeners = new Set<() => void>();
let started = false;

function emit() {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  emit();
}

async function load() {
  setState({ loading: true });
  try {
    const data = await apiListInvestigations();
    setState({ investigations: data, error: null, loading: false });
  } catch (err) {
    setState({ error: err instanceof Error ? err.message : "Gagal memuat investigasi.", investigations: [], loading: false });
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onChange = () => {
    void load();
  };
  if (!started) {
    started = true;
    void load();
  }
  window.addEventListener(INVESTIGATIONS_CHANGE_EVENT, onChange);
  return () => {
    listeners.delete(listener);
    window.removeEventListener(INVESTIGATIONS_CHANGE_EVENT, onChange);
    if (listeners.size === 0) started = false;
  };
}

function getSnapshot(): State {
  return state;
}

function getServerSnapshot(): State {
  return SERVER_STATE;
}

export function useInvestigationsStore(): InvestigationsStore {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return {
    investigations: snapshot.investigations,
    loading: snapshot.loading,
    error: snapshot.error,
    refresh: () => {
      void load();
    },
  };
}

export function useInvestigations(): Investigation[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot).investigations;
}

export function useHasHydrated() {
  return useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );
}
