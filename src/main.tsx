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
import { Seat } from './Controller';
import { ConsoleScreen } from './Console';

function App() {
  const prefs = usePrefs();
  const [room, sub] = usePath().split('/').filter(Boolean);
  const code = room?.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const page = !code ? <Landing /> : sub === 'tv' ? <ConsoleScreen room={code} /> : <Seat room={code} key={code} />;
  return <MotionConfig reducedMotion={prefs.motion === 'reduce' ? 'always' : 'user'}>{page}</MotionConfig>;
}

createRoot(document.getElementById('root')!).render(<App />);
