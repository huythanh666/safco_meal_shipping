import { InitialMenuPayload, QuickOrderClient } from '@/components/QuickOrderClient';
import { API_BASE } from '@/lib/api';
import { Branch, Category, Food } from '@/lib/types';

export const revalidate = 60;

async function fetchInitialMenu(): Promise<InitialMenuPayload | null> {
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

    if (!Array.isArray(foodsRes?.items) || foodsRes.items.length === 0) {
      return null;
    }

    return {
      categories,
      foods: foodsRes.items,
      branches,
    };
  } catch {
    return null;
  }
}

export default async function SingleScreenOrderHomePage() {
  const initialData = await fetchInitialMenu();
  return <QuickOrderClient initialData={initialData} />;
}
