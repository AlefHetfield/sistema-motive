import { useEffect, useState } from 'react';

// Fica true só depois que `active` passa `delay` ms seguidos ligado, e volta a false assim que ele desliga.
// Serve para mostrar explicações de espera só quando a espera é longa de verdade.
export function useDelayedFlag(active, delay) {
  const [elapsed, setElapsed] = useState(false);

  useEffect(() => {
    if (!active) return undefined;
    const timer = setTimeout(() => setElapsed(true), delay);
    return () => {
      clearTimeout(timer);
      setElapsed(false);
    };
  }, [active, delay]);

  return active && elapsed;
}
