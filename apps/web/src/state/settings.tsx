import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { applySettings, seedSettings, type Settings, type SettingsAction } from '../domain/settings';

interface SettingsValue { settings: Settings; run: (a: SettingsAction, actor: string) => void }
const Ctx = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children, initial }: { children: React.ReactNode; initial?: Settings }) {
  const [settings, setSettings] = useState<Settings>(() => initial ?? seedSettings());
  const run = useCallback((a: SettingsAction, actor: string) => {
    setSettings(applySettings(settings, { ...a, actor, at: Date.now() })); // erro de validação sobe para a tela
  }, [settings]);
  const value = useMemo(() => ({ settings, run }), [settings, run]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

const FALLBACK: SettingsValue = { settings: seedSettings(0), run: () => {} };
// eslint-disable-next-line react-refresh/only-export-components
export function useSettings() { return useContext(Ctx) ?? FALLBACK; }
