import { QuickOrderClient } from '@/components/QuickOrderClient';
import { fetchInitialMenuPayload } from '@/lib/serverMenu';

export const revalidate = 60;

export default async function BranchDirectOrderPage({
  params,
}: {
  params: Promise<{ branchCode: string }>;
}) {
  const { branchCode } = await params;
  const decodedCode = decodeURIComponent(branchCode || '').trim();
  const { initialData, resolvedBranch } = await fetchInitialMenuPayload(decodedCode);

  return (
    <QuickOrderClient
      initialData={initialData}
      lockedBranch={resolvedBranch}
      requestedBranchCode={decodedCode}
    />
  );
}
