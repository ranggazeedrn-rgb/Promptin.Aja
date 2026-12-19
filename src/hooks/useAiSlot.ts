import { useCallback, useEffect, useState } from 'react';
import { fetchAiSlots } from '../services/api';
import type { PublicAiSlotDto } from '../types';
import { useAuth } from './useAuth';

export const DEFAULT_PUBLIC_SLOTS: PublicAiSlotDto[] = [
  {
    id: 'ringkas',
    label: 'Ringkas',
    description: 'Cepat untuk klarifikasi & ide awal',
    tier: 'free',
    order: 1,
    locked: false,
    supportsThinking: false
  },
  {
    id: 'cepat',
    label: 'Cepat',
    description: 'Ringan untuk draf & iterasi singkat',
    tier: 'free',
    order: 2,
    locked: false,
    supportsThinking: false
  },
  {
    id: 'standar',
    label: 'Standar',
    description: 'Seimbang untuk PRD 10 bagian',
    tier: 'free',
    order: 3,
    locked: false,
    supportsThinking: false
  },
  {
    id: 'arsitek',
    label: 'Arsitek',
    description: 'Detail tinggi untuk PRD & panduan agent',
    tier: 'pro',
    order: 4,
    locked: true,
    supportsThinking: false
  },
  {
    id: 'frontier',
    label: 'Frontier',
    description: 'Terbaik untuk DESIGN.md & Live Canvas',
    tier: 'pro',
    order: 5,
    locked: true,
    supportsThinking: false
  }
];

const STORAGE_KEY = 'promptin_active_model_slot';

export function useAiSlot() {
  const { user, authReady } = useAuth();
  const [slots, setSlots] = useState<PublicAiSlotDto[]>(DEFAULT_PUBLIC_SLOTS);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedSlotId, setSelectedSlotIdState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return 'ringkas';
  });

  const loadSlots = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetchAiSlots();
      if (res?.slots && Array.isArray(res.slots) && res.slots.length > 0) {
        setSlots(res.slots);
      }
      setIsAdmin(Boolean(res?.isAdmin));
      setIsPro(Boolean(res?.isPro || res?.isAdmin));
    } catch {
      // Keep fallback locked state on network failure; never unlock on client without server check
      setIsAdmin(false);
      setIsPro(false);
    } finally {
      setLoading(false);
    }
  }, []);

  // Re-fetch slots whenever auth state changes (e.g., admin signs in or signs out)
  useEffect(() => {
    if (!authReady) return;
    void loadSlots();
  }, [authReady, loadSlots, user?.uid, user?.email, user?.emailVerified]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        setSelectedSlotIdState(e.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setSelectedSlotId = useCallback((slotId: string) => {
    setSelectedSlotIdState(slotId);
    try {
      localStorage.setItem(STORAGE_KEY, slotId);
      window.dispatchEvent(new Event('promptin_slot_change'));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const handleSlotChange = () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved && saved !== selectedSlotId) {
          setSelectedSlotIdState(saved);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('promptin_slot_change', handleSlotChange);
    return () => window.removeEventListener('promptin_slot_change', handleSlotChange);
  }, [selectedSlotId]);

  const activeSlot =
    slots.find((s) => s.id === selectedSlotId) || slots[0] || DEFAULT_PUBLIC_SLOTS[0];

  return {
    slots,
    activeSlot,
    selectedSlotId,
    setSelectedSlotId,
    loadSlots,
    loading,
    isAdmin,
    isPro
  };
}
