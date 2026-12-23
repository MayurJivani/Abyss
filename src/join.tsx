/** The ways aboard besides typing: Knock (room code as near-ultrasonic sound, Beta) and an in-app QR scanner. */
import { useEffect, useRef, useState } from 'react';
import { broadcast, listen } from './vendor/knock';

// 18kHz and up: above most hearing. Firefox resamples the mic to 32kHz and can never receive it.
const CONFIG = { baseHz: 18000, spacingHz: 125, syncHz: 19125, symbolMs: 30, syncSymbols: 3 };
const VOLUME = 0.2;
const CODE = /^[A-Z]{4}$/;

/** Room code from scanned text: a bare code, or this site's own join URL. Anything else is untrusted noise. */
export function roomFrom(raw: string, origin = location.origin): string | null {
  const t = raw.trim().toUpperCase();
  if (CODE.test(t)) return t;
  try {
    const u = new URL(raw.trim());
    const m = /^\/([A-Za-z]{4})\/?$/.exec(u.pathname);
    return u.origin === origin && m ? m[1].toUpperCase() : null;
  } catch { return null; }
}

/** Knock payloads are untrusted too: anyone with a speaker can transmit, and the CRC is no signature. */
export const knockCode = (bytes: Uint8Array) => { const t = new TextDecoder().decode(bytes).trim().toUpperCase(); return CODE.test(t) ? t : null; };

const Beta = () => <span className="font-sans text-[10px] font-bold uppercase tracking-wider border border-current rounded-full px-1.5 opacity-80">Beta</span>;
const Note = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-mute text-center">{children}</p>;

/** Host side. A press, not autostart: an AudioContext needs a user gesture anyway. */
export function KnockAnnounce({ code }: { code: string }) {
  const [on, setOn] = useState(false);
  const [failed, setFailed] = useState(false);
  const tx = useRef<{ stop(): void } | null>(null);
  useEffect(() => () => tx.current?.stop(), []);

  const toggle = async () => {
    if (tx.current) { tx.current.stop(); tx.current = null; return setOn(false); }
    setFailed(false);
    try { tx.current = await broadcast(code, { ...CONFIG, volume: VOLUME }); setOn(true); }
    catch { setFailed(true); }
  };

  return (
    <div className="flex flex-col gap-1">
      <button type="button" className={`btn ${on ? 'btn-gold' : ''}`} onClick={() => void toggle()} aria-pressed={on}>
        {on ? 'Announcing: phones nearby can board' : 'Announce by sound'} <Beta />
      </button>
      <Note>{failed ? 'This device would not play the signal. Share the code instead.' : 'Silent, above hearing. Phones still need the boarding page open.'}</Note>
    </div>
  );
}

type Ear = 'idle' | 'starting' | 'listening' | 'unusable' | 'denied' | 'blocked';
const EAR_LABEL: Record<Ear, string> = {
  idle: 'Listen', starting: 'Starting…', listening: 'Listening: hold near the TV',
  unusable: 'This browser cannot hear it', denied: 'Microphone permission needed', blocked: 'Audio setup failed',
};
const EAR_NOTE: Partial<Record<Ear, string>> = {
  unusable: 'Firefox resamples the microphone too low to hear the signal. Scan or type the code.',
  denied: 'Allow microphone access, or scan or type the code instead.',
  blocked: 'The browser refused the audio processor. Reload, or scan or type the code.',
};

/** Joiner side. Opt-in, since it opens the microphone; stops on the first good code. */
export function KnockListen({ onCode }: { onCode: (code: string) => void }) {
  const [ear, setEar] = useState<Ear>('idle');
  const rx = useRef<{ stop(): void } | null>(null);
  const stop = () => { rx.current?.stop(); rx.current = null; };
  useEffect(() => stop, []);

  const start = async () => {
    if (rx.current) { stop(); return setEar('idle'); }
    setEar('starting');
    try {
      const r = await listen(bytes => { const c = knockCode(bytes); if (c) { stop(); setEar('idle'); onCode(c); } }, CONFIG);
      rx.current = r;
      setEar(r.usable ? 'listening' : 'unusable');
      if (!r.usable) stop();
    } catch (e) {
      // The mic opens before the worklet, so a granted mic can still fail here: only call permission errors permission errors.
      const n = e instanceof Error ? e.name : '';
      setEar(n === 'NotAllowedError' || n === 'NotFoundError' ? 'denied' : 'blocked');
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <button type="button" className={`btn w-full ${ear === 'listening' ? 'btn-gold' : ''}`} onClick={() => void start()} disabled={ear === 'starting'} aria-pressed={ear === 'listening'}>
        {EAR_LABEL[ear]} <Beta />
      </button>
      {EAR_NOTE[ear] && <Note>{EAR_NOTE[ear]}</Note>}
    </div>
  );
}

interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
type DetectorCtor = new (o?: { formats?: string[] }) => Detector;

/** Camera scanner on the browser's own BarcodeDetector; says so plainly where it is missing. */
export function QrScanner({ onScan, onClose }: { onScan: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const hit = useRef(onScan);
  hit.current = onScan;

  useEffect(() => {
    let live = true, frame = 0, stream: MediaStream | null = null;
    const Ctor = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (typeof Ctor !== 'function') { setError('This browser cannot scan QR codes. Type the code instead.'); return; }
    const detector = new Ctor({ formats: ['qr_code'] });

    const tick = async () => {
      if (!live) return;
      const v = video.current;
      if (v && v.readyState === v.HAVE_ENOUGH_DATA) {
        try {
          for (const r of await detector.detect(v)) {
            const code = roomFrom(r.rawValue);
            if (code) { live = false; return hit.current(code); }
          }
        } catch { /* a blurred frame; try the next */ }
      }
      frame = requestAnimationFrame(() => void tick());
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!live || !video.current) return stream.getTracks().forEach(t => t.stop());
        video.current.srcObject = stream;
        await video.current.play();
        void tick();
      } catch (e) {
        setError(e instanceof DOMException && e.name === 'NotAllowedError' ? 'Camera permission denied. Type the code instead.' : 'Could not open the camera. Type the code instead.');
      }
    })();

    return () => { live = false; cancelAnimationFrame(frame); stream?.getTracks().forEach(t => t.stop()); };
  }, []);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="p-1.5 bg-black/50 border-2 border-trim shadow-[0_0_18px_-4px_#F2C66D] rounded-sm w-full max-w-xs aspect-square">
        {error ? <p className="h-full grid place-items-center text-center text-bone p-4">{error}</p>
          : <video ref={video} playsInline muted className="w-full h-full object-cover" aria-label="Camera view for scanning the ship's QR code" />}
      </div>
      <button type="button" className="btn w-full" onClick={onClose}>Cancel</button>
    </div>
  );
}
