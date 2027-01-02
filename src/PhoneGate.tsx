import { useState, type ReactNode } from 'react';
import { go } from './net';
import { Emblem } from './art';
import { Divider } from './ui';

// tablets (768px and up) pass; phones in either orientation are stopped
const PHONE = '(max-width: 700px), (max-height: 500px) and (pointer: coarse)';
const KEY = 'abyss:tv-anyway';

/** The TV view on a phone: point the host at a big screen instead, unless they insist. */
export function PhoneGate({ room, children }: { room: string; children: ReactNode }) {
  const [pass, setPass] = useState(() => sessionStorage.getItem(KEY) === '1' || !matchMedia(PHONE).matches);
  if (pass) return children;
  return (
    <main className="tar min-h-dvh grid place-items-center p-6 text-center">
      <div className="panel p-6 w-full max-w-sm flex flex-col items-center gap-4">
        <Emblem className="w-16 text-bone" decorative />
        <div>
          <p className="label !text-gold">the chart needs a big screen</p>
          <h1 className="display text-3xl leading-tight mt-1">This screen is made for a TV or laptop</h1>
          <Divider className="w-44 mt-2 mx-auto block" />
        </div>
        <span className="label">Ship's code</span>
        <span className="display text-6xl leading-none tracking-[.12em] text-gold -mt-2" aria-label={`Room code ${room.split('').join(' ')}`}>{room}</span>
        <p className="text-lg">Open <b>{location.host}</b> on a laptop or TV, choose “Show the chart” and enter code <b>{room}</b>.</p>
        <button className="btn stamp w-full" onClick={() => go(`/${room}`)}>Climb aboard</button>
        <button className="text-sm text-mute underline underline-offset-4 min-h-11 px-3" onClick={() => { sessionStorage.setItem(KEY, '1'); setPass(true); }}>Proceed anyway</button>
      </div>
    </main>
  );
}
