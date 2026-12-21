import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Modo real: liga quando o build recebe o endereço do projeto e a chave publicável.
 * A chave publicável é pública por natureza; quem protege os dados são as regras (RLS) do banco.
 * Sem essas variáveis o app roda no laboratório, com dados sintéticos.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const LIVE = Boolean(url && key) && import.meta.env.MODE !== 'test';
export const supabase: SupabaseClient | null = LIVE ? createClient(url!, key!) : null;

export function db() {
  if (!supabase) throw new Error('Supabase não configurado');
  return supabase;
}
