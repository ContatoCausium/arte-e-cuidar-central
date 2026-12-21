import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { ZONE_LABEL, createDevice, seedDevices, type Device, type DeviceInput, type Maintenance, type Zone } from '../domain/devices';

interface DevicesValue {
  devices: Device[];
  add: (input: DeviceInput, actor: string) => Device;
  setMaintenance: (id: string, m: Maintenance | null, actor: string) => void;
  log: (id: string, text: string, actor: string) => void;
  setZones: (id: string, zones: Zone[], actor: string) => void;
}

const Ctx = createContext<DevicesValue | null>(null);

/** Estado local até o Supabase: telemetria virá do edge por heartbeat, aqui é sintética. */
export function DevicesProvider({ children }: { children: React.ReactNode }) {
  const [devices, setDevices] = useState<Device[]>(() => seedDevices());
  const add = useCallback((input: DeviceInput, actor: string) => {
    const d = createDevice(input, actor, Date.now());
    setDevices((cur) => [...cur, d]);
    return d;
  }, []);
  const setMaintenance = useCallback((id: string, m: Maintenance | null, actor: string) => {
    setDevices((cur) => cur.map((d) => (d.id === id ? {
      ...d, maintenance: m,
      history: [...d.history, { at: Date.now(), actor, text: m ? `Manutenção programada: ${m.reason}` : 'Manutenção encerrada' }],
    } : d)));
  }, []);
  const log = useCallback((id: string, text: string, actor: string) => {
    setDevices((cur) => cur.map((d) => (d.id === id ? { ...d, history: [...d.history, { at: Date.now(), actor, text }] } : d)));
  }, []);
  const setZones = useCallback((id: string, zones: Zone[], actor: string) => {
    const counts = Object.entries(zones.reduce<Record<string, number>>((a, z) => ({ ...a, [ZONE_LABEL[z.kind]]: (a[ZONE_LABEL[z.kind]] ?? 0) + 1 }), {}))
      .map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ');
    setDevices((cur) => cur.map((d) => (d.id === id ? { ...d, zones, history: [...d.history, { at: Date.now(), actor, text: `Zonas revisadas: ${counts || 'nenhuma'}` }] } : d)));
  }, []);
  const value = useMemo(() => ({ devices, add, setMaintenance, log, setZones }), [devices, add, setMaintenance, log, setZones]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDevices() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useDevices fora do DevicesProvider');
  return v;
}
