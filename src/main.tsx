import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import '@fontsource/im-fell-english';
import '@fontsource/im-fell-english/400-italic.css';
import '@fontsource/im-fell-english-sc';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/700.css';
import '@fontsource-variable/caveat';
import './styles.css';
import { usePath } from './net';
import { usePrefs } from './prefs';
import { Landing } from './Landing';
import { PhoneGate } from './PhoneGate';
// the landing page should not wait for the whole game
const Seat = lazy(() => import('./Controller').then(m => ({ default: m.Seat })));
const ConsoleScreen = lazy(() => import('./Console').then(m => ({ default: m.ConsoleScreen })));

function App() {
  const prefs = usePrefs();
  const [room, sub] = usePath().split('/').filter(Boolean);
  const code = room?.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const page = !code ? <Landing /> : sub === 'tv' ? <PhoneGate room={code}><ConsoleScreen room={code} /></PhoneGate> : <Seat room={code} key={code} />;
  return <MotionConfig reducedMotion={prefs.motion === 'reduce' ? 'always' : 'user'}><Suspense>{page}</Suspense></MotionConfig>;
}

createRoot(document.getElementById('root')!).render(<App />);
