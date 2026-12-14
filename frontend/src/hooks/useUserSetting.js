import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { readUserSetting, saveUserSetting, userSettingKey } from '../utils/userSettings';

// Uma preferência de quem está usando, guardada neste navegador por usuário (prefix + id). Muda junto nas outras
// abas abertas. update recebe o valor novo ou uma função do valor atual; o resultado passa pelo sanitize.
export default function useUserSetting(prefix, sanitize) {
  const { user } = useAuth();
  const key = userSettingKey(prefix, user?.id);
  const [state, setState] = useState(() => ({ key, value: readUserSetting(key, sanitize) }));
  const value = state.key === key ? state.value : readUserSetting(key, sanitize);

  useEffect(() => {
    const sync = event => {
      if (event.key === key) setState({ key, value: readUserSetting(key, sanitize) });
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key, sanitize]);

  const update = useCallback(next => {
    setState(current => {
      const base = current.key === key ? current.value : readUserSetting(key, sanitize);
      const value = sanitize(typeof next === 'function' ? next(base) : next);
      saveUserSetting(key, value);
      return { key, value };
    });
  }, [key, sanitize]);

  return [value, update];
}
