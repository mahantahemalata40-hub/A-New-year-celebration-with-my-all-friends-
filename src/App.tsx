import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
} from 'lucide-react';
import FireworksScene, { type FireworksController } from './components/FireworksScene';
import CountdownClock from './components/CountdownClock';
import GreetingCard, { type SavedWish } from './components/GreetingCard';
import GoldenConfetti from './components/GoldenConfetti';
import FloatingBalloons from './components/FloatingBalloons';
import { celebrationAudio } from './audio/celebrationAudio';

type Stage = 'hero' | 'countdown' | 'greeting' | 'sky';

const STORAGE_NAME_KEY = 'ny2027_recipient_name';
const STORAGE_WISHES_KEY = 'ny2027_saved_wishes';

function loadSavedWishes(): SavedWish[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_WISHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 12);
  } catch {
    return [];
  }
}

export default function App() {
  const [stage, setStage] = useState<Stage>('hero');
  const [countdownStep, setCountdownStep] = useState<number | string>(3);
  const [musicOn, setMusicOn] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);
  const [balloonBurstKey, setBalloonBurstKey] = useState(0);
  const [dockOpen, setDockOpen] = useState(true);
  const [recipientName, setRecipientName] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_NAME_KEY) || '';
    } catch {
      return '';
    }
  });
  const [wishes, setWishes] = useState<SavedWish[]>(() => loadSavedWishes());
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);

  const controllerRef = useRef<FireworksController | null>(null);
  const sequenceTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_NAME_KEY, recipientName);
    } catch {
      // ignore storage errors
    }
  }, [recipientName]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_WISHES_KEY, JSON.stringify(wishes));
    } catch {
      // ignore storage errors
    }
  }, [wishes]);

  useEffect(() => {
    return () => {
      sequenceTimersRef.current.forEach((id) => window.clearTimeout(id));
      celebrationAudio.dispose();
    };
  }, []);

  const handleControllerReady = useCallback((controller: FireworksController | null) => {
    controllerRef.current = controller;
  }, []);

  const handleFireworkBurst = useCallback((pan: number, intensity: number) => {
    celebrationAudio.playFireworkBurst(pan, intensity);
  }, []);

  const clearSequenceTimers = useCallback(() => {
    sequenceTimersRef.current.forEach((id) => window.clearTimeout(id));
    sequenceTimersRef.current = [];
  }, []);

  const toggleMusic = useCallback(async () => {
    const enabled = await celebrationAudio.toggle();
    setMusicOn(enabled);
  }, []);

  const startSurpriseCountdown = useCallback(async () => {
    clearSequenceTimers();

    // Gently start background music on user gesture if currently off
    if (!celebrationAudio.isEnabled()) {
      const enabled = await celebrationAudio.enable();
      setMusicOn(enabled);
    }

    setStage('countdown');
    setCountdownStep(3);
    celebrationAudio.playCountdownTick(3);
    controllerRef.current?.launchRandom(false);

    const t1 = window.setTimeout(() => {
      setCountdownStep(2);
      celebrationAudio.playCountdownTick(2);
      controllerRef.current?.launchRandom(true);
    }, 950);

    const t2 = window.setTimeout(() => {
      setCountdownStep(1);
      celebrationAudio.playCountdownTick(1);
      controllerRef.current?.launchRandom(true);
    }, 1900);

    const t3 = window.setTimeout(() => {
      setCountdownStep('2027');
      celebrationAudio.playGrandReveal();
      controllerRef.current?.triggerFinale();
      controllerRef.current?.releaseLantern(5);
      setConfettiKey((k) => k + 1);
      setBalloonBurstKey((k) => k + 1);
    }, 2850);

    const t4 = window.setTimeout(() => {
      setStage('greeting');
    }, 4200);

    sequenceTimersRef.current.push(t1, t2, t3, t4);
  }, [clearSequenceTimers]);

  const handleLaunchFinale = useCallback(async () => {
    if (!celebrationAudio.isEnabled()) {
      const enabled = await celebrationAudio.enable();
      setMusicOn(enabled);
    }
    celebrationAudio.playGrandReveal();
    controllerRef.current?.triggerFinale();
    setConfettiKey((k) => k + 1);
    setBalloonBurstKey((k) => k + 1);
  }, []);

  const handleReleaseLantern = useCallback(async () => {
    if (!celebrationAudio.isEnabled()) {
      const enabled = await celebrationAudio.enable();
      setMusicOn(enabled);
    }
    celebrationAudio.playLanternRelease();
    controllerRef.current?.releaseLantern(3);
  }, []);

  const handleReleaseBalloons = useCallback(() => {
    setBalloonBurstKey((k) => k + 1);
    setConfettiKey((k) => k + 1);
  }, []);

  const handleAddWish = useCallback(async (text: string) => {
    const newWish: SavedWish = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setWishes((prev) => [newWish, ...prev].slice(0, 12));
    celebrationAudio.playLanternRelease();
    controllerRef.current?.releaseLantern(2);
  }, []);

  const handleSkyClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      // Only launch firework when clicking open sky, not UI controls or card content
      const target = e.target as HTMLElement;
      if (target.closest('button, input, form, a, [role="tablist"], .surface-panel, .surface-dock')) {
        return;
      }
      setHintVisible(false);
      controllerRef.current?.launchBurstAtScreen(e.clientX, e.clientY);
    },
    []
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'm' || e.key === 'M') {
        toggleMusic();
      } else if (e.key === ' ') {
        e.preventDefault();
        controllerRef.current?.launchRandom(true);
      } else if (e.key === 'h' || e.key === 'H') {
        if (stage === 'sky') {
          setDockOpen((prev) => !prev);
        }
      } else if (e.key === 'Escape' && stage === 'greeting') {
        setStage('sky');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, toggleMusic]);

  const skyIntensity =
    stage === 'countdown' || stage === 'greeting' ? 'finale' : stage === 'sky' ? 'celebration' : 'celebration';
  const balloonsActive = stage === 'greeting' || stage === 'sky';
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareText = recipientName.trim()
    ? `Happy New Year 2027, ${recipientName.trim()}! Open your fireworks surprise here: ${shareUrl}`
    : `Happy New Year 2027! Open this glowing fireworks & music surprise: ${shareUrl}`;
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <main
      onClick={handleSkyClick}
      className="relative min-h-[100dvh] w-full flex flex-col justify-between overflow-hidden bg-[#02040a] text-[#f4f1ea] cursor-crosshair"
    >
      {/* Full-bleed Three.js 3D Night Sky & Fireworks Engine */}
      <FireworksScene
        onControllerReady={handleControllerReady}
        onFireworkBurst={handleFireworkBurst}
        intensity={skyIntensity}
        reducedMotion={reducedMotion}
      />

      {/* Floating Metallic Celebration Balloons */}
      <FloatingBalloons
        active={balloonsActive}
        burstKey={balloonBurstKey}
        reducedMotion={reducedMotion}
      />

      {/* Celebratory Golden Confetti Burst */}
      <GoldenConfetti triggerKey={confettiKey} />

      {/* Minimal Top Bar */}
      <header className="relative z-20 flex items-center justify-between gap-4 px-5 sm:px-8 py-4 sm:py-5 pointer-events-none">
        <button
          type="button"
          onClick={() => {
            clearSequenceTimers();
            setStage('hero');
          }}
          className="pointer-events-auto font-display text-xs sm:text-base tracking-[0.16em] text-[#fae39e]/90 hover:text-[#fff6da] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f2c85b]"
        >
          Happy New Year 2027
        </button>

        <button
          type="button"
          onClick={toggleMusic}
          aria-pressed={musicOn}
          aria-label={musicOn ? 'Pause celebration music' : 'Play celebration music'}
          className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-medium text-[#f6efd9] bg-[#080e20]/75 border border-[#f2c85b]/25 hover:border-[#f2c85b]/60 hover:bg-[#101a38]/85 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c85b]"
        >
          {musicOn ? (
            <>
              <Pause className="w-3.5 h-3.5 text-[#f2c85b] fill-[#f2c85b]" />
              <span>Pause Music</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 text-[#fae39e] fill-[#fae39e]" />
              <span>Play Music</span>
            </>
          )}
        </button>
      </header>

      {/* Center Stage */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 pointer-events-none">
        {stage === 'hero' && (
          <div className="flex flex-col items-center text-center max-w-4xl mx-auto">
            <p className="cinematic-rise text-xs sm:text-sm tracking-[0.24em] text-[#fae39e]/85 mb-3 sm:mb-4">
              A Midnight Celebration
            </p>

            <h1
              className="cinematic-rise flex flex-col items-center select-none"
              style={{ textWrap: 'balance' }}
            >
              <span className="font-display gold-title text-3xl sm:text-5xl md:text-6xl font-normal tracking-[0.12em] leading-tight">
                Happy New Year
              </span>
              <span className="font-display gold-year text-7xl sm:text-8xl md:text-[10rem] font-bold tracking-[0.06em] leading-[0.95] mt-1 sm:mt-2 float-subtle">
                2027
              </span>
            </h1>

            <p className="cinematic-rise-delayed mt-4 sm:mt-6 max-w-lg text-sm sm:text-base leading-relaxed text-[#ece6d8]/82">
              Step into a brighter year filled with wonder, laughter, and new beginnings beneath the stars.
            </p>

            <div className="cinematic-rise-delayed mt-5 sm:mt-7 pointer-events-auto">
              <CountdownClock />
            </div>

            <div className="cinematic-rise-delayed mt-7 sm:mt-9 pointer-events-auto">
              <button
                type="button"
                onClick={startSurpriseCountdown}
                className="cta-surprise inline-flex items-center justify-center gap-2.5 px-7 sm:px-9 py-3.5 sm:py-4 rounded-full text-sm sm:text-base font-semibold tracking-wide whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#fff0c4]"
              >
                <span>Open Your Surprise 🎁</span>
              </button>
            </div>
          </div>
        )}

        {stage === 'countdown' && (
          <div
            className="flex flex-col items-center justify-center text-center select-none"
            aria-live="assertive"
          >
            <p className="text-xs sm:text-sm tracking-[0.26em] text-[#fae39e]/80 mb-3">
              {countdownStep === '2027' ? 'Welcome To' : 'Midnight Countdown'}
            </p>
            <span
              key={String(countdownStep)}
              className={`countdown-num font-display font-bold leading-none ${
                countdownStep === '2027'
                  ? 'gold-year text-7xl sm:text-9xl md:text-[11rem] tracking-[0.06em]'
                  : 'gold-title text-[8.5rem] sm:text-[12rem] md:text-[14rem]'
              }`}
            >
              {countdownStep}
            </span>
          </div>
        )}

        {stage === 'greeting' && (
          <div className="pointer-events-auto w-full flex items-center justify-center">
            <GreetingCard
              recipientName={recipientName}
              onRecipientChange={setRecipientName}
              wishes={wishes}
              onAddWish={handleAddWish}
              onLaunchFinale={handleLaunchFinale}
              onReplayCountdown={startSurpriseCountdown}
              onCloseToSky={() => setStage('sky')}
            />
          </div>
        )}

        {stage === 'sky' && (
          <div className="flex flex-col items-center justify-center text-center select-none mt-auto mb-auto opacity-85 pointer-events-none">
            <h2 className="font-display gold-title text-2xl sm:text-4xl tracking-[0.14em]">
              Happy New Year 2027
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#e8dfcb]/65">
              Tap anywhere in the sky to launch fireworks
            </p>
          </div>
        )}
      </div>

      {/* Quiet Footer Hint or Collapsible Bottom Dock */}
      {stage === 'hero' && (
        <footer className="relative z-20 px-5 pb-5 sm:pb-6 text-center pointer-events-none">
          <p
            className={`text-xs text-[#dfd7c3]/58 transition-opacity duration-500 ${
              hintVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            Click anywhere in the night sky to launch fireworks
          </p>
        </footer>
      )}

      {stage === 'sky' && (
        <div className="relative z-20 flex flex-col items-center pb-5 px-4 pointer-events-none">
          <button
            type="button"
            onClick={() => setDockOpen((prev) => !prev)}
            className="pointer-events-auto mb-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-[#efe6d0]/80 bg-[#060b18]/80 border border-white/12 hover:border-[#f2c85b]/40 transition-colors cursor-pointer"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Controls</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Controls</span>
              </>
            )}
          </button>

          {dockOpen && (
            <nav
              aria-label="Celebration controls"
              className="pointer-events-auto surface-dock flex flex-wrap items-center justify-center gap-2 rounded-2xl px-3 py-2.5 max-w-[min(760px,94vw)]"
            >
              <button
                type="button"
                onClick={() => setStage('greeting')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium bg-[#f2c85b] text-[#171104] hover:bg-[#fae092] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>Open Greeting</span>
              </button>

              <button
                type="button"
                onClick={handleLaunchFinale}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium text-[#fff2cc] bg-white/8 hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 text-[#f2c85b]" />
                <span>Launch Finale</span>
              </button>

              <button
                type="button"
                onClick={handleReleaseLantern}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium text-[#f5eedc] bg-white/8 hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#fae39e]" />
                <span>Release Lantern</span>
              </button>

              <button
                type="button"
                onClick={handleReleaseBalloons}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium text-[#f5eedc] bg-white/8 hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Balloons &amp; Confetti</span>
              </button>

              <button
                type="button"
                onClick={startSurpriseCountdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium text-[#f5eedc] bg-white/8 hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay Countdown</span>
              </button>

              <a
                href={whatsappShareHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium bg-[#1f8a4c] text-white hover:bg-[#25a059] transition-colors whitespace-nowrap shrink-0"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </nav>
          )}
        </div>
      )}

      {stage === 'countdown' && <div className="h-6" aria-hidden="true" />}
      {stage === 'greeting' && <div className="h-2" aria-hidden="true" />}
    </main>
  );
}
