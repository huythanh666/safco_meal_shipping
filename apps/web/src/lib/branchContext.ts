import { Branch } from './types';

const LOCKED_BRANCH_KEY = 'safco_locked_branch_v1';

export function saveLockedBranch(branch: Branch): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(LOCKED_BRANCH_KEY, JSON.stringify(branch));
  } catch {
    // Ignore storage errors
  }
}

export function readLockedBranch(): Branch | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(LOCKED_BRANCH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Branch;
    return parsed?.id && parsed?.code ? parsed : null;
  } catch {
    return null;
  }
}

export function clearLockedBranch(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(LOCKED_BRANCH_KEY);
  } catch {
    // Ignore storage errors
  }
}
