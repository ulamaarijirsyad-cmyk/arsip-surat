import React, { useEffect, useState } from 'react';

interface CountUpProps {
  value: number;
  durationMs?: number;
  suffix?: string;
}

/**
 * Animasi angka naik halus dari 0 ke nilai target (ease-out cubic).
 */
export const CountUp: React.FC<CountUpProps> = ({ value, durationMs = 650, suffix = '' }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const target = Math.max(0, value);

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    setDisplay(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs]);

  return (
    <>
      {display}
      {suffix}
    </>
  );
};
