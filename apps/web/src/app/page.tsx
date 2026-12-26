import { QuickOrderClient } from '@/components/QuickOrderClient';
import { fetchInitialMenuPayload } from '@/lib/serverMenu';

export const revalidate = 60;

export default async function SingleScreenOrderHomePage() {
  const { initialData } = await fetchInitialMenuPayload();
  return <QuickOrderClient initialData={initialData} />;
}
