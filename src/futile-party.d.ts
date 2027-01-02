/** https://club.futile.studio/party.js; absent when Club is unreachable, a no-op outside a party. */
interface Window {
  FutileParty?: {
    active: boolean; isHost: boolean; name: string | null; code: string | null;
    room(code: string): void;
    caps(list: string[]): void;
    on(cmd: string, fn: (arg?: unknown) => void): void;
    results(rows: { name: string; score: number; team?: string; role?: string }[], o?: { rounds?: number; highlights?: string[]; over?: boolean }): void;
    back(): void;
  };
}
