import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import HeartScene from './scene/HeartScene';
import Messages from './components/Messages';
import { messages } from './messages';
import { afterReading } from './scene/journey';
import { useAmbientSound } from './hooks/useAmbientSound';
import { EqualizerIcon, OrbitIcon, SoundIcon } from './components/Icons';

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event) => setReduced(event.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

class SceneBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('The 3D garden could not start:', error);
    this.props.onFailure?.();
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          className="scene-fallback"
          role="img"
          aria-label="An illustration of a heart formed from red spider lilies with a blue crown."
        >
          <svg viewBox="0 0 420 480" aria-hidden="true">
            <defs>
              <radialGradient id="fb-red" cx="45%" cy="62%" r="62%">
                <stop offset="0%" stopColor="#ff3350" />
                <stop offset="52%" stopColor="#b10e31" />
                <stop offset="100%" stopColor="#350616" />
              </radialGradient>
              <radialGradient id="fb-purple" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#a357ff" />
                <stop offset="100%" stopColor="#3a147c" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="fb-blue" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#6ec4ff" />
                <stop offset="60%" stopColor="#2358ff" />
                <stop offset="100%" stopColor="#102a8f" stopOpacity="0" />
              </radialGradient>
              <filter id="fb-soft">
                <feGaussianBlur stdDeviation="2.2" />
              </filter>
            </defs>
            <g filter="url(#fb-soft)">
              <path
                d="M210 438C132 378 76 318 70 248c-5-62 36-108 86-108 27 0 46 14 54 36 8-22 27-36 54-36 50 0 91 46 86 108-6 70-62 130-140 190Z"
                fill="url(#fb-red)"
              />
              <ellipse cx="278" cy="176" rx="86" ry="82" fill="url(#fb-purple)" />
              <ellipse cx="130" cy="172" rx="58" ry="56" fill="url(#fb-purple)" opacity="0.8" />
              <ellipse cx="205" cy="98" rx="92" ry="50" fill="url(#fb-blue)" />
              <g stroke="#8bc8ff" strokeWidth="1.5" strokeLinecap="round" opacity="0.9">
                <path d="M162 92 110 26M178 88 144 10M196 86 186 4M213 86 228 7M228 90 268 16M243 96 314 34" />
              </g>
              <g fill="#ffe6b5">
                <circle cx="110" cy="26" r="2.6" />
                <circle cx="144" cy="10" r="2.6" />
                <circle cx="186" cy="4" r="2.6" />
                <circle cx="228" cy="7" r="2.6" />
                <circle cx="268" cy="16" r="2.6" />
                <circle cx="314" cy="34" r="2.6" />
              </g>
            </g>
          </svg>
          <p>Your browser could not start WebGL, so here is a quiet illustration instead.</p>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [sceneReady, setSceneReady] = useState(false);
  const [inside, setInside] = useState(false);
  const [progress, setProgress] = useState({
    slots: messages.map((_, i) => i),
    read: 0,
    phase: 'front', // then 'falling', 'reading', perhaps 'skipped', and 'front' again
  });
  const spotRefs = useRef([]);
  const reducedMotion = usePrefersReducedMotion();
  const { soundOn, toggleSound } = useAmbientSound();

  const readyRef = useRef(false);
  const readyTimerRef = useRef(null);

  const handleReady = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    readyTimerRef.current = window.setTimeout(() => setSceneReady(true), 420);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(readyTimerRef.current);
    },
    [],
  );

  // closing a message sends us deeper; after the last one the loop starts over
  const handleRead = (lily) => {
    const next = { ...progress, ...afterReading(progress, lily) };
    const last = next.read === messages.length;
    setProgress(reducedMotion && last ? { ...next, read: 0, phase: 'front' } : next);
    setInside(reducedMotion && !last);
  };
  const handleInside = useCallback(() => {
    setInside(true);
    setProgress((now) => ({ ...now, phase: 'reading' }));
  }, []);
  const handleLoop = useCallback(() => {
    setInside(false);
    setProgress((now) => ({ ...now, read: 0, phase: 'front' }));
  }, []);
  // in from the front; once among the lilies, out past the ones still unread
  const handleDoubleTap = () => {
    if (progress.phase === 'front') {
      if (reducedMotion) handleInside();
      else setProgress({ ...progress, phase: 'falling' });
    } else if (progress.phase === 'reading') {
      if (reducedMotion) {
        handleLoop();
      } else {
        setInside(false);
        setProgress({ ...progress, phase: 'skipped' });
      }
    }
  };
  const reading = progress.phase === 'reading' && progress.read < messages.length;

  return (
    <div className={`app${sceneReady ? ' is-ready' : ''}`}>
      <SceneBoundary onFailure={handleReady}>
        <HeartScene
          reducedMotion={reducedMotion}
          onReady={handleReady}
          inside={inside}
          progress={progress}
          onInside={handleInside}
          onLoop={handleLoop}
          onDoubleTap={handleDoubleTap}
          spotRefs={spotRefs}
        />
      </SceneBoundary>

      <div className="ambient-overlay" aria-hidden="true" />

      <Messages inside={inside} progress={progress} spotRefs={spotRefs} onRead={handleRead} />

      <footer className="bottombar">
        {reading && (
          <div className="hint" role="status">
            Tap a glowing lily · {progress.read} of {messages.length} read
          </div>
        )}
        {progress.phase === 'front' && (
          <div className="hint">
            <OrbitIcon />
            <span>Hold and drag to look around</span>
            <span className="hint-sep" aria-hidden="true">
              /
            </span>
            <span>Double-tap to enter</span>
          </div>
        )}

        <div className="dock-actions">
          {/* the keyboard's way in; it shows itself when focused */}
          {progress.phase === 'front' && (
            <button type="button" className="sound-btn focus-only" onClick={handleDoubleTap}>
              Enter the heart
            </button>
          )}
          {reading && (
            <button type="button" className="sound-btn" onClick={handleDoubleTap}>
              Skip messages
            </button>
          )}
          <button
            type="button"
            className={`sound-btn${soundOn ? ' is-on' : ''}`}
            onClick={toggleSound}
            aria-pressed={soundOn}
          >
            {soundOn ? <EqualizerIcon /> : <SoundIcon />}
            <span>{soundOn ? 'Heartbeat on' : 'Hear the heartbeat'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
