import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ZONE_LABEL, createDevice, seedDevices, type Device, type DeviceInput, type Maintenance, type Zone } from '../domain/devices';
import { rtspPath } from '../domain/rtsp';
import { LIVE, db } from '../lib/supabase';
import { toDevice, type DeviceRow } from '../live/mappers';
import { useAuth } from './auth';
import { useRegistry } from './registry';

interface DevicesValue {
  devices: Device[];
  add: (input: DeviceInput, actor: string) => Device;
  setMaintenance: (id: string, m: Maintenance | null, actor: string) => void;
  log: (id: string, text: string, actor: string) => void;
  setZones: (id: string, zones: Zone[], actor: string) => void;
}

const Ctx = createContext<DevicesValue | null>(null);

export function DevicesProvider({ children }: { children: React.ReactNode }) {
  return LIVE ? <LiveDevicesProvider>{children}</LiveDevicesProvider> : <LabDevicesProvider>{children}</LabDevicesProvider>;
}

/** Laboratório: telemetria sintética. */
function LabDevicesProvider({ children }: { children: React.ReactNode }) {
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

const zonesText = (zones: Zone[]) => Object.entries(zones.reduce<Record<string, number>>((a, z) => ({ ...a, [ZONE_LABEL[z.kind]]: (a[ZONE_LABEL[z.kind]] ?? 0) + 1 }), {}))
  .map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ');

/**
 * Câmeras do banco. A saúde chega pelo agente da unidade (edge-ingest) e aparece aqui em tempo real.
 * Manutenção e anotações ainda ficam só nesta tela.
 */
function LiveDevicesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { reload: reloadRegistry } = useRegistry();
  const [devices, setDevices] = useState<Device[]>([]);

  useEffect(() => {
    if (!user) { setDevices([]); return; }
    let alive = true;
    void db().from('devices').select('*').order('code').then(({ data }) => { if (alive) setDevices(((data ?? []) as DeviceRow[]).map(toDevice)); });
    const ch = db().channel('devices')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices' }, (p) => {
        if (p.eventType === 'DELETE') { setDevices((cur) => cur.filter((d) => d.id !== (p.old as { id: string }).id)); return; }
        const next = toDevice(p.new as DeviceRow);
        setDevices((cur) => {
          const old = cur.find((d) => d.id === next.id);
          if (!old) return [...cur, next];
          // Mantém o que só existe nesta tela (anotações, manutenção) e o histórico por hora já visto.
          return cur.map((d) => (d.id === next.id ? { ...next, history: old.history, maintenance: old.maintenance, hours: [...old.hours.slice(1), next.health] } : d));
        });
      })
      .subscribe();
    return () => { alive = false; void db().removeChannel(ch); };
  }, [user]);

  const add = useCallback((input: DeviceInput, actor: string) => {
    const d = { ...createDevice(input, actor, Date.now()), id: crypto.randomUUID() };
    setDevices((cur) => [...cur, d]);
    const c = input.conn;
    void db().from('devices').insert({
      id: d.id, unit_id: input.unitId, environment_id: input.envId || null, code: input.code, kind: 'CAMERA', vendor: d.vendor, model: d.model,
      source: input.source, recorder_id: null, channel: input.channel ?? 1, fps_target: input.fpsTarget,
      host: c?.host.trim() ?? null, rtsp_port: c?.rtspPort ?? null, stream: c?.stream ?? 'sub', credential_ref: c?.credentialRef ?? null,
      rtsp_path: c ? rtspPath({ preset: c.preset, host: c.host, rtspPort: c.rtspPort, channel: input.channel ?? 1, stream: c.stream, customPath: c.customPath }) : null,
    }).then(({ error }) => {
      if (error) {
        console.error(`Câmera não salva: ${error.message}`);
        setDevices((cur) => cur.filter((x) => x.id !== d.id));
      }
      void reloadRegistry();
    });
    return d;
  }, [reloadRegistry]);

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
    setDevices((cur) => cur.map((d) => (d.id === id ? { ...d, zones, history: [...d.history, { at: Date.now(), actor, text: `Zonas revisadas: ${zonesText(zones) || 'nenhuma'}` }] } : d)));
    void db().from('devices').update({ zones }).eq('id', id).then(({ error }) => { if (error) console.error(`Zonas não salvas: ${error.message}`); });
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
