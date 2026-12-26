import { useEffect, useState } from 'react';

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  arrived: boolean;
}

const TARGET_TIMESTAMP = new Date('2027-01-01T00:00:00').getTime();

function computeTimeLeft(): TimeLeft {
  const diff = TARGET_TIMESTAMP - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, arrived: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, arrived: false };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export default function CountdownClock() {
  const [timeLeft, setTimeLeft] = useState<TimeLeft>(() => computeTimeLeft());

  useEffect(() => {
    const id = window.setInterval(() => {
      setTimeLeft(computeTimeLeft());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  if (timeLeft.arrived) {
    return (
      <p className="text-sm sm:text-base tracking-wide text-[#fae39e]/90 font-normal">
        Welcome to January 1, 2027 · A brand new chapter begins tonight
      </p>
    );
  }

  const units = [
    { label: 'Days', value: pad2(timeLeft.days) },
    { label: 'Hours', value: pad2(timeLeft.hours) },
    { label: 'Minutes', value: pad2(timeLeft.minutes) },
    { label: 'Seconds', value: pad2(timeLeft.seconds) },
  ];

  return (
    <div
      className="inline-flex items-center gap-4 sm:gap-7 py-2"
      aria-label="Countdown to January 1, 2027"
    >
      {units.map((unit, idx) => (
        <div key={unit.label} className="flex items-center gap-4 sm:gap-7">
          <div className="flex flex-col items-center min-w-[46px] sm:min-w-[60px]">
            <span
              className="font-mono tabular-nums text-2xl sm:text-3xl font-medium text-[#fff4d4] leading-none"
              style={{ textShadow: '0 0 18px rgba(242, 200, 91, 0.32)' }}
            >
              {unit.value}
            </span>
            <span className="mt-1.5 text-[11px] sm:text-xs text-[#e5dcc5]/65 tracking-wider">
              {unit.label}
            </span>
          </div>
          {idx < units.length - 1 && (
            <span
              className="h-7 w-px bg-gradient-to-b from-transparent via-[#f2c85b]/35 to-transparent"
              aria-hidden="true"
            />
          )}
        </div>
      ))}
    </div>
  );
}
