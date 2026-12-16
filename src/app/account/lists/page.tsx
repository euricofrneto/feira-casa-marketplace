import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { listShoppingLists } from '@/lib/accountData';
import ShoppingListsClient from '@/components/account/ShoppingListsClient';

export default async function ListsPage() {
  const user = await getSessionUser();
  if (!user) redirect('/logincliente?next=/account/lists');

  const lists = await listShoppingLists(user.id);

  return (
    <div className="flex flex-col gap-6 font-['Plus_Jakarta_Sans']">
      <div>
        <h1 className="text-[28px] font-black text-[#1b1c19] tracking-tight">Lista de compras</h1>
        <p className="text-sm text-[#707a6b] font-medium">
          Monte listas, marque o que já comprou e coloque o restante no carrinho de uma vez.
        </p>
      </div>
      <ShoppingListsClient lists={lists} />
    </div>
  );
}
