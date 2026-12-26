import { API_BASE } from '@/lib/api';
import { InitialMenuPayload } from '@/components/QuickOrderClient';
import { Branch, Category, Food } from '@/lib/types';

export async function fetchInitialMenuPayload(
  branchCodeOrId?: string,
): Promise<{ initialData: InitialMenuPayload | null; resolvedBranch: Branch | null }> {
  try {
    const fetchJson = async <T,>(path: string): Promise<T> => {
      const res = await fetch(`${API_BASE}${path}`, {
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    };

    const [categories, foodsRes, branches] = await Promise.all([
      fetchJson<Category[]>('/menu/categories'),
      fetchJson<{ items: Food[] }>('/menu/foods?limit=100'),
      fetchJson<Branch[]>('/branches'),
    ]);

    const normalizedTarget = branchCodeOrId?.trim().toLowerCase();
    const resolvedBranch = normalizedTarget
      ? branches.find(
          (b) =>
            b.code.toLowerCase() === normalizedTarget ||
            b.id.toLowerCase() === normalizedTarget,
        ) || null
      : null;

    if (!Array.isArray(foodsRes?.items) || foodsRes.items.length === 0) {
      return { initialData: null, resolvedBranch };
    }

    return {
      initialData: {
        categories,
        foods: foodsRes.items,
        branches,
      },
      resolvedBranch,
    };
  } catch {
    return { initialData: null, resolvedBranch: null };
  }
}
