import { requireUser } from '@/lib/auth';
import { fetchSavedCardsAction } from '@/actions/wallet';
import { getPurchaseHistoryAction } from '@/actions/purchase';
import WalletClient from './WalletClient';

export default async function WalletPage() {
  const user = await requireUser();
  const [cardsRes, historyRes] = await Promise.all([
    fetchSavedCardsAction(),
    getPurchaseHistoryAction(user.id)
  ]);

  const initialCards = cardsRes.success ? cardsRes.data : [];
  const paymentHistory = historyRes.success ? (historyRes.orders ?? []) : [];

  return <WalletClient initialCards={initialCards} paymentHistory={paymentHistory} />;
}
