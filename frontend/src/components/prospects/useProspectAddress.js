import { useEffect, useMemo, useState } from 'react';
import { prospectApi } from '../../services/prospectApi';

export default function useProspectAddress({ street, number, city, neighborhood, postalCode }, enabled) {
  const address = useMemo(() => {
    const needsNeighborhood = neighborhood === null;
    const needsPostalCode = postalCode === null && Boolean(number.trim());
    if (!enabled || (!needsNeighborhood && !needsPostalCode) || street.trim().length < 3 || city.trim().length < 3) return null;
    return {
      street: street.trim(), city: city.trim(), state: 'SP',
      ...(number.trim() ? { number: number.trim() } : {}),
      ...(neighborhood?.trim() ? { neighborhood: neighborhood.trim() } : {}),
    };
  }, [enabled, street, number, city, neighborhood, postalCode]);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!address) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await prospectApi('/lookup-postal-code', {
          method: 'POST', body: address, signal: controller.signal,
        });
        if (!controller.signal.aborted) setResult({ address, ...data });
      } catch {
        if (!controller.signal.aborted) setResult({ address, status: 'unavailable' });
      }
    }, 650);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [address]);

  if (!address) return { status: 'idle' };
  return result?.address === address ? result : { status: 'loading' };
}
