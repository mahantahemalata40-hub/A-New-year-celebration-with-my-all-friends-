import { useState, type FormEvent } from 'react';
import { Check, Copy, Eye, Flame, RotateCcw, Send, Share2 } from 'lucide-react';

export interface SavedWish {
  id: string;
  text: string;
  createdAt: string;
}

interface GreetingCardProps {
  recipientName: string;
  onRecipientChange: (name: string) => void;
  wishes: SavedWish[];
  onAddWish: (text: string) => void;
  onLaunchFinale: () => void;
  onReplayCountdown: () => void;
  onCloseToSky: () => void;
}

interface BlessingChapter {
  id: string;
  label: string;
  heading: string;
  message: string;
  quote: string;
}

const CHAPTERS: BlessingChapter[] = [
  {
    id: 'joy',
    label: 'Love & Joy',
    heading: 'May every morning glow a little brighter',
    message:
      'As midnight turns the page to 2027, may your days be filled with unhurried laughter, warm company around your table, and moments so good you pause just to hold them a second longer.',
    quote: '“The finest years are built from small, unforgettable kindnesses.”',
  },
  {
    id: 'dreams',
    label: 'Bold Dreams',
    heading: 'Here is to the chapters waiting to be written',
    message:
      'Leave behind every quiet doubt from yesterday. Let 2027 be the year you say yes to the journeys that excite you, the ideas that keep you awake, and the courage to begin before you feel ready.',
    quote: '“Every constellation starts with a single spark of light.”',
  },
  {
    id: 'peace',
    label: 'Peace & Health',
    heading: 'Steady steps, gentle mornings, lasting strength',
    message:
      'May you carry calm through busy seasons, restful nights after full days, and vibrant health that lets you savor every season ahead — spring blossoms, summer skies, and quiet winter evenings.',
    quote: '“Peace is not waiting for the storm to pass; it is the lantern you hold within.”',
  },
];

function CornerFlourish({ className }: { className?: string }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M1 12V3a2 2 0 0 1 2-2h9" stroke="rgba(242, 200, 91, 0.55)" strokeWidth="1" />
      <path d="M5 9V5h4" stroke="rgba(255, 240, 196, 0.45)" strokeWidth="1" />
    </svg>
  );
}

export default function GreetingCard({
  recipientName,
  onRecipientChange,
  wishes,
  onAddWish,
  onLaunchFinale,
  onReplayCountdown,
  onCloseToSky,
}: GreetingCardProps) {
  const [activeChapterId, setActiveChapterId] = useState<string>(CHAPTERS[0].id);
  const [wishDraft, setWishDraft] = useState('');
  const [justReleased, setJustReleased] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeChapter = CHAPTERS.find((c) => c.id === activeChapterId) ?? CHAPTERS[0];
  const displayName = recipientName.trim();
  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareMessage = displayName
    ? `Happy New Year 2027, ${displayName}! Open your glowing fireworks surprise here: ${shareUrl}`
    : `Happy New Year 2027! Open this glowing fireworks & music surprise: ${shareUrl}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;

  const handleCopyGreeting = async () => {
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmitWish = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = wishDraft.trim();
    if (!cleaned) return;
    onAddWish(cleaned);
    setWishDraft('');
    setJustReleased(true);
    window.setTimeout(() => setJustReleased(false), 2400);
  };

  return (
    <section
      aria-label="New Year 2027 greeting message"
      className="relative z-20 w-full max-w-2xl mx-auto px-4 sm:px-6 my-auto py-16"
    >
      <div className="surface-panel cinematic-rise relative rounded-2xl p-6 sm:p-10 text-center max-h-[82dvh] overflow-y-auto wish-scroll">
        {/* Subtle golden hairline corner ornaments */}
        <CornerFlourish className="absolute top-3 left-3 pointer-events-none" />
        <CornerFlourish className="absolute top-3 right-3 rotate-90 pointer-events-none" />
        <CornerFlourish className="absolute bottom-3 left-3 -rotate-90 pointer-events-none" />
        <CornerFlourish className="absolute bottom-3 right-3 rotate-180 pointer-events-none" />

        {/* Quiet unboxed kicker */}
        <div className="flex items-center justify-center gap-2 text-xs text-[#f2c85b]/80 tracking-wider">
          <span>January 1, 2027</span>
          <span aria-hidden="true">·</span>
          <span>Midnight Keepsake</span>
        </div>

        {/* Personalized greeting title */}
        <h2
          className="font-display gold-title mt-3 text-3xl sm:text-4xl font-semibold tracking-wide leading-tight"
          style={{ textWrap: 'balance' }}
        >
          {displayName ? `Happy New Year, ${displayName}` : 'Wishing You a Golden 2027'}
        </h2>

        {/* Optional recipient personalization input */}
        <div className="mt-3 flex items-center justify-center">
          <label htmlFor="recipient-name" className="sr-only">
            Personalize this greeting with a name
          </label>
          <input
            id="recipient-name"
            type="text"
            maxLength={32}
            value={recipientName}
            onChange={(e) => onRecipientChange(e.target.value)}
            placeholder="Add a name to personalize this note..."
            className="w-64 sm:w-72 bg-transparent border-b border-[#f2c85b]/25 focus:border-[#f2c85b]/75 text-center text-sm text-[#f4f1ea] placeholder:text-[#d8d0bc]/45 py-1.5 outline-none transition-colors"
          />
        </div>

        {/* Interactive chapter segmented control */}
        <div
          role="tablist"
          aria-label="New Year blessings"
          className="mt-6 inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-lg bg-[#0b1227]/90 border border-[#f2c85b]/15"
        >
          {CHAPTERS.map((chapter) => {
            const active = chapter.id === activeChapterId;
            return (
              <button
                key={chapter.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveChapterId(chapter.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c85b] ${
                  active
                    ? 'bg-[#f2c85b]/20 text-[#fff3cf] border border-[#f2c85b]/35'
                    : 'text-[#dcd4c1]/75 hover:text-[#fff3cf] border border-transparent'
                }`}
              >
                {chapter.label}
              </button>
            );
          })}
        </div>

        {/* Blessing prose */}
        <div key={activeChapter.id} className="mt-6 cinematic-rise max-w-xl mx-auto">
          <h3 className="font-display text-lg sm:text-xl text-[#fff0c4] font-normal">
            {activeChapter.heading}
          </h3>
          <p className="mt-3 text-[15px] sm:text-base leading-relaxed text-[#ece6d7]/88">
            {activeChapter.message}
          </p>
          <p className="mt-4 text-sm italic text-[#f2c85b]/80">
            {activeChapter.quote}
          </p>
          <p className="mt-3 text-xs tracking-wide text-[#e5dcc5]/60">
            With warmest wishes for a bright and joyful 2027
          </p>
        </div>

        {/* Hairline divider */}
        <div
          className="my-7 h-px w-full max-w-md mx-auto bg-gradient-to-r from-transparent via-[#f2c85b]/30 to-transparent"
          aria-hidden="true"
        />

        {/* Interactive Sky Lantern Wish Composer */}
        <div className="max-w-md mx-auto">
          <p className="text-xs text-[#e6dec9]/75 mb-3">
            Release a glowing sky lantern with your wish for 2027
          </p>
          <form onSubmit={handleSubmitWish} className="flex items-stretch gap-2">
            <label htmlFor="wish-input" className="sr-only">
              Write your wish for 2027
            </label>
            <input
              id="wish-input"
              type="text"
              maxLength={90}
              value={wishDraft}
              onChange={(e) => setWishDraft(e.target.value)}
              placeholder="Write a wish for the year ahead..."
              className="flex-1 min-w-0 rounded-lg bg-[#0d152c] border border-white/12 focus:border-[#f2c85b]/60 px-3.5 py-2.5 text-sm text-[#f7f3e8] placeholder:text-[#cfc8b6]/45 outline-none transition-colors"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium bg-[#f2c85b] text-[#171104] hover:bg-[#fae092] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c85b]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Release</span>
            </button>
          </form>

          {justReleased && (
            <p className="mt-2.5 text-xs text-[#fae39e]" role="status">
              Your wish lantern is rising into the 2027 night sky.
            </p>
          )}

          {wishes.length > 0 && (
            <div className="mt-4 pt-3 border-t border-white/10 text-left space-y-2 max-h-28 overflow-y-auto wish-scroll">
              <p className="text-[11px] text-[#e6dec9]/60">
                Released Lanterns · {wishes.length}
              </p>
              {wishes.slice(0, 5).map((wish) => (
                <div
                  key={wish.id}
                  className="flex items-baseline justify-between gap-3 text-xs text-[#f2ecdd]/88"
                >
                  <span className="truncate">{wish.text}</span>
                  <span className="text-[11px] text-[#d5ccb7]/50 whitespace-nowrap shrink-0">
                    {wish.createdAt}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Share Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#1f8a4c] text-white hover:bg-[#25a059] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ade80]"
          >
            <Share2 className="w-4 h-4" />
            <span>Share on WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCopyGreeting}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-white/8 border border-white/15 text-[#f4f1ea] hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c85b]"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#8ff7cc]" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Message</span>
              </>
            )}
          </button>
        </div>

        {/* Bottom action buttons */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLaunchFinale}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#f2c85b]/16 border border-[#f2c85b]/45 text-[#fff2cc] hover:bg-[#f2c85b]/28 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c85b]"
          >
            <Flame className="w-4 h-4 text-[#f2c85b]" />
            <span>Launch Finale</span>
          </button>

          <button
            type="button"
            onClick={onReplayCountdown}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-white/6 border border-white/15 text-[#efe9dc] hover:bg-white/12 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c85b]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Replay Countdown</span>
          </button>

          <button
            type="button"
            onClick={onCloseToSky}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-[#e8dfca]/80 hover:text-[#fff4d4] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2c85b]"
          >
            <Eye className="w-4 h-4" />
            <span>Watch Sky</span>
          </button>
        </div>
      </div>
    </section>
  );
}
