import { io } from 'socket.io-client';
import { useEffect, useState } from 'react';
import type { View } from '../shared/engine';

export const socket = io({ autoConnect: true });
export type Reply = { ok?: true; error?: string; room?: string; token?: string };
export const call = (ev: string, p: object) => new Promise<Reply>(r => socket.emit(ev, p, r));
let lastSeq: number | undefined;
/** Orders carry the state they were made against, so a stale tap cannot land on a newer table. */
export const act = (type: string, p: object = {}) => call('act', { type, seq: lastSeq, ...p });

// The token is the only thing stored: no role, card or note ever touches browser storage.
export const tokenFor = (room: string) => localStorage.getItem(`abyss:${room}`);
export const saveToken = (room: string, t: string) => { localStorage.setItem(`abyss:${room}`, t); localStorage.setItem('abyss:last', room); };
/** The ship this browser last boarded, while its berth is still held. */
export const lastShip = () => { const r = localStorage.getItem('abyss:last'); return r && tokenFor(r) ? r : null; };
export const go = (path: string) => { history.pushState(null, '', path); dispatchEvent(new PopStateEvent('popstate')); };

export function usePath() {
  const [p, set] = useState(location.pathname);
  useEffect(() => { const f = () => set(location.pathname); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  return p;
}

/** Attaches this tab to a room as a berth (token) or as the read-only chart table. */
export function useRoom(room: string, mode: 'tv' | 'seat') {
  const [view, setView] = useState<View | null>(null);
  const [online, setOnline] = useState(socket.connected);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState(() => tokenFor(room));

  useEffect(() => {
    const attach = async () => {
      setOnline(true);
      if (mode === 'tv') { const r = await call('watch', { room }); setError(r.error ?? null); return; }
      if (!token) return;
      const r = await call('resume', { room, token });
      if (r.error) { localStorage.removeItem(`abyss:${room}`); setToken(null); setError(r.error); }
    };
    const onState = (v: View) => { lastSeq = v.seq; setView(v); };
    const down = () => setOnline(false);
    socket.on('state', onState);
    socket.on('connect', attach);
    socket.on('disconnect', down);
    if (socket.connected) attach();
    return () => { socket.off('state', onState); socket.off('connect', attach); socket.off('disconnect', down); };
  }, [room, mode, token]);

  const join = async (name: string) => {
    const r = await call('join', { room, name });
    if (r.token) { saveToken(r.room!, r.token); setToken(r.token); setError(null); }
    return r;
  };
  return { view, online, error, token, join };
}
