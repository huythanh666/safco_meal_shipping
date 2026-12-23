import { Branch, Category, Food } from './types';

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api'
).replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('safco_token');
}

async function requestApi<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; headers: Headers }> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!res.ok) {
    const msg =
      (Array.isArray(data?.message) ? data.message.join(', ') : data?.message) ||
      `Lỗi hệ thống (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return { data: data as T, headers: res.headers };
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { returnHeaders?: boolean } = {},
): Promise<T> {
  const { data } = await requestApi<T>(path, options);
  return data;
}

export async function apiFetchWithMeta<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; headers: Headers }> {
  return requestApi<T>(path, options);
}

function isWakeupError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 502 || err.status === 503 || err.status === 504 || err.status === 0;
  }
  return err instanceof TypeError || (err instanceof Error && err.name === 'AbortError');
}

export async function fetchWithWakeupRetry<T>(
  fn: () => Promise<T>,
  opts: {
    maxAttempts?: number;
    delayMs?: number;
    signal?: AbortSignal;
    onRetry?: (attempt: number, maxAttempts: number) => void;
  } = {},
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 18;
  const delayMs = opts.delayMs ?? 3500;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (opts.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isWakeupError(err) || attempt === maxAttempts) {
        throw err;
      }
      opts.onRetry?.(attempt, maxAttempts);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs);
        opts.signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            reject(new DOMException('Aborted', 'AbortError'));
          },
          { once: true },
        );
      });
    }
  }
  throw lastErr;
}

const MENU_CACHE_KEY = 'safco_menu_cache_v1';

export interface MenuSnapshot {
  categories: Category[];
  foods: Food[];
  branches: Branch[];
  updatedAt: number;
}

export function readMenuCache(): MenuSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(MENU_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MenuSnapshot;
    if (!Array.isArray(parsed?.foods) || parsed.foods.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeMenuCache(snapshot: Omit<MenuSnapshot, 'updatedAt'>): void {
  if (typeof window === 'undefined' || snapshot.foods.length === 0) return;
  try {
    localStorage.setItem(
      MENU_CACHE_KEY,
      JSON.stringify({ ...snapshot, updatedAt: Date.now() }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function formatVND(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
