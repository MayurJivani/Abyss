/** Set by /auth/club/callback; the Club account is optional. The Club id sits in an httpOnly cookie the page cannot read. */
const club = ((): { name: string } | null => {
  try {
    return JSON.parse(decodeURIComponent(document.cookie.match(/(?:^|; )abyss_club=([^;]*)/)?.[1] ?? ''));
  } catch {
    return null;
  }
})();
const result = new URLSearchParams(location.search).get('club');
if (result) history.replaceState(null, '', location.pathname);
if (result === 'ok' && club?.name) localStorage.setItem('abyss:name', club.name.slice(0, 16));

/** Nil, the Futile Club cat ("face" pose from Club's Cat.astro). */
function Nil() {
  return (
    <svg viewBox="0 0 100 100" className="club-cat" aria-hidden>
      <path fill="#ff2d87" stroke="#f7f1e6" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" d="M18 6 L35 30 Q50 25 65 30 L82 6 L86 40 Q93 52 87 63 L96 66 L85 71 L90 81 L77 79 L71 93 L61 83 L50 96 L39 83 L29 93 L23 79 L10 81 L15 71 L4 66 L13 63 Q7 52 14 40 Z" />
      <path fill="#ffffff" opacity="0.35" d="M22 16 L31 30 Q26 33 23 38 Z" />
      <g fill="none" stroke="#0e0b12" strokeWidth="3.2" strokeLinecap="round">
        <path d="M28 50 Q35 45 42 50" />
        <path d="M42 61 Q46 66 50 62 Q54 66 58 61" />
        <path d="M24 60 L6 57 M24 64 L7 66 M76 60 L94 57 M76 64 L93 66" />
      </g>
      <path fill="#0e0b12" d="M47 56 L53 56 L50 59 Z" />
      <path className="club-star" fill="#0e0b12" d="M65 37 L68 45 L76 45 L70 50 L72 58 L65 53 L58 58 L60 50 L54 45 L62 45 Z" />
    </svg>
  );
}

/** Futile Club sign-in as a letter of marque sealed with Nil in pink wax; once signed in it shows the Club name. */
export function ClubTicket({ join }: { join?: boolean }) {
  const inner = (kicker: string, label: string) => (
    <>
      <span className="club-seal"><Nil /></span>
      <span className="flex flex-col min-w-0">
        <span className="hand text-xl leading-none text-blood" aria-hidden>{kicker}</span>
        <span className="display text-xl leading-tight">{label}</span>
      </span>
    </>
  );
  return (
    <div className="flex flex-col gap-2">
      {club?.name
        ? <div className="club-ticket parchment">{inner('signed aboard', `${club.name} · Futile Club`)}</div>
        : <a className="club-ticket parchment" href={`/auth/club/start?return=${encodeURIComponent(location.pathname)}`}>{inner('letter of marque', `${join ? 'Join' : 'Sign in'} with Futile Club`)}</a>}
      {result === 'failed' && <p role="alert" className="warn text-sm">Futile Club sign-in did not work. You can still play without it.</p>}
    </div>
  );
}
