import type { AppState } from '../types';
import { isSupabaseConfigured, supabase } from './supabase';

export const STORAGE_KEY = 'profitsathi_app_state_v1';
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Clean persistence adapter so localStorage demo/local storage can seamlessly
 * sync to or be replaced by Supabase PostgreSQL in production.
 */
export interface StorageRepository {
  mode: 'supabase' | 'local';
  loadState(): AppState | null;
  saveState(state: AppState): void;
  clearState(): void;
  syncBusinessSnapshotToSupabase(state: AppState): Promise<{ ok: boolean; message: string }>;
}

export const storageRepository: StorageRepository = {
  mode: isSupabaseConfigured ? 'supabase' : 'local',

  loadState(): AppState | null {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AppState;
      if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== CURRENT_SCHEMA_VERSION) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },

  saveState(state: AppState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota exceeded in private browsing
    }
  },

  clearState(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  },

  async syncBusinessSnapshotToSupabase(state: AppState): Promise<{ ok: boolean; message: string }> {
    if (!supabase) {
      return {
        ok: false,
        message: 'Supabase credentials are not configured. Running in persistent Local Demo Mode.',
      };
    }

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        return {
          ok: false,
          message: 'Sign in with a Supabase account to sync cloud tables.',
        };
      }
      const activeBiz = state.businesses.find((b) => b.id === state.activeBusinessId);
      if (!activeBiz) {
        return { ok: false, message: 'No active business found.' };
      }

      const { error } = await supabase.from('businesses').upsert({
        id: activeBiz.id,
        owner_id: sessionData.session.user.id,
        name: activeBiz.name,
        owner_name: activeBiz.ownerName,
        business_type: activeBiz.businessType,
        phone: activeBiz.phone,
        email: activeBiz.email,
        address: activeBiz.address,
        pan_vat_number: activeBiz.panVatNumber ?? null,
        currency: activeBiz.currency,
      });

      if (error) {
        return { ok: false, message: error.message };
      }
      return { ok: true, message: 'Synced business profile with Supabase PostgreSQL.' };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to sync with Supabase.',
      };
    }
  },
};
