import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { randomHex, sha256Hex } from '../engine/provablyFair';
import { useSimulatorStore, type SimulatorSnapshot } from './useSimulatorStore';

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  createdAt: number;
}

interface StoredAccount extends UserProfile {
  salt: string;
  passwordHash: string;
}

const PROFILE_PREFIX = 'stake-sim-profile:';

function readProfileSnapshot(userId: string): Partial<SimulatorSnapshot> | null {
  try {
    const raw = localStorage.getItem(PROFILE_PREFIX + userId);
    return raw ? (JSON.parse(raw) as Partial<SimulatorSnapshot>) : null;
  } catch {
    return null;
  }
}

function writeProfileSnapshot(userId: string, snap: SimulatorSnapshot) {
  try {
    localStorage.setItem(PROFILE_PREFIX + userId, JSON.stringify(snap));
  } catch {
    // ignore storage quota errors
  }
}

interface AuthState {
  currentUser: UserProfile | null;
  accounts: StoredAccount[];

  register: (params: { username: string; email: string; password: string; keepGuestProgress?: boolean }) => {
    ok: boolean;
    error?: string;
  };
  login: (params: { identifier: string; password: string }) => { ok: boolean; error?: string };
  logout: () => void;
  syncCurrentUserProgress: () => void;
  exportAccountJson: () => string;
  importAccountJson: (raw: string) => { ok: boolean; error?: string };
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      currentUser: null,
      accounts: [],

      register: ({ username, email, password, keepGuestProgress = true }) => {
        const uname = username.trim();
        const em = email.trim().toLowerCase();
        if (uname.length < 3) return { ok: false, error: 'Username must be at least 3 characters.' };
        if (password.length < 4) return { ok: false, error: 'Password must be at least 4 characters.' };

        const { accounts, currentUser } = get();
        if (accounts.some((a) => a.username.toLowerCase() === uname.toLowerCase())) {
          return { ok: false, error: 'That username is already registered on this device.' };
        }
        if (em && accounts.some((a) => a.email === em)) {
          return { ok: false, error: 'That email is already registered on this device.' };
        }

        if (currentUser) {
          writeProfileSnapshot(currentUser.id, useSimulatorStore.getState().getSerializableSnapshot());
        }

        const id = `usr_${Date.now()}_${randomHex(4)}`;
        const salt = randomHex(8);
        const passwordHash = sha256Hex(`${salt}:${password}`);
        const newAcc: StoredAccount = {
          id,
          username: uname,
          email: em,
          createdAt: Date.now(),
          salt,
          passwordHash,
        };

        if (keepGuestProgress) {
          writeProfileSnapshot(id, useSimulatorStore.getState().getSerializableSnapshot());
        } else {
          useSimulatorStore.getState().resetSession();
          writeProfileSnapshot(id, useSimulatorStore.getState().getSerializableSnapshot());
        }

        const profile: UserProfile = {
          id: newAcc.id,
          username: newAcc.username,
          email: newAcc.email,
          createdAt: newAcc.createdAt,
        };
        set({ accounts: [...accounts, newAcc], currentUser: profile });
        return { ok: true };
      },

      login: ({ identifier, password }) => {
        const idNorm = identifier.trim().toLowerCase();
        const { accounts, currentUser } = get();
        const found = accounts.find(
          (a) => a.username.toLowerCase() === idNorm || (a.email && a.email === idNorm)
        );
        if (!found) return { ok: false, error: 'No matching account found on this device.' };
        const checkHash = sha256Hex(`${found.salt}:${password}`);
        if (checkHash !== found.passwordHash) return { ok: false, error: 'Incorrect password.' };

        if (currentUser && currentUser.id !== found.id) {
          writeProfileSnapshot(currentUser.id, useSimulatorStore.getState().getSerializableSnapshot());
        }

        const savedSnap = readProfileSnapshot(found.id);
        if (savedSnap) {
          useSimulatorStore.getState().applyAccountSnapshot(savedSnap);
        }

        set({
          currentUser: {
            id: found.id,
            username: found.username,
            email: found.email,
            createdAt: found.createdAt,
          },
        });
        return { ok: true };
      },

      logout: () => {
        const { currentUser } = get();
        if (currentUser) {
          writeProfileSnapshot(currentUser.id, useSimulatorStore.getState().getSerializableSnapshot());
        }
        set({ currentUser: null });
        useSimulatorStore.getState().resetSession();
      },

      syncCurrentUserProgress: () => {
        const { currentUser } = get();
        if (!currentUser) return;
        writeProfileSnapshot(currentUser.id, useSimulatorStore.getState().getSerializableSnapshot());
      },

      exportAccountJson: () => {
        const { currentUser } = get();
        const snap = useSimulatorStore.getState().getSerializableSnapshot();
        return JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            profile: currentUser,
            snapshot: snap,
          },
          null,
          2
        );
      },

      importAccountJson: (raw) => {
        try {
          const parsed = JSON.parse(raw) as { snapshot?: Partial<SimulatorSnapshot> };
          if (!parsed || !parsed.snapshot) return { ok: false, error: 'Invalid account backup JSON.' };
          useSimulatorStore.getState().applyAccountSnapshot(parsed.snapshot);
          const { currentUser } = get();
          if (currentUser) {
            writeProfileSnapshot(currentUser.id, useSimulatorStore.getState().getSerializableSnapshot());
          }
          return { ok: true };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      },
    }),
    {
      name: 'stake-sim-auth-v1',
    }
  )
);

// Auto-sync signed-in account snapshot on simulator state updates (throttled)
let syncTimer: ReturnType<typeof setTimeout> | null = null;
useSimulatorStore.subscribe(() => {
  const user = useAuthStore.getState().currentUser;
  if (!user) return;
  if (syncTimer) return;
  syncTimer = setTimeout(() => {
    syncTimer = null;
    useAuthStore.getState().syncCurrentUserProgress();
  }, 500);
});
