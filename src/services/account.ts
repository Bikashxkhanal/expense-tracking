import mongoose from 'mongoose';
import { AccountModel, TransactionModel } from '@/models';
import { computeAccountBalance } from './balance';

export interface AccountWithBalance {
  _id: string;
  name: string;
  type: 'cash' | 'bank' | 'wallet' | 'other';
  openingBalance: number;
  color: string;
  sortOrder: number;
  archived: boolean;
  incomeTotal: number;
  expenseTotal: number;
  transfersIn: number;
  transfersOut: number;
  balance: number;
  createdAt: Date;
}

/**
 * Compute balances for all accounts of a user on the fly (never stored on Account):
 *   balance = openingBalance + income - expense + transfersIn - transfersOut
 */
export async function getAccountsWithBalances(
  userId: string,
  options: { includeArchived?: boolean } = {}
): Promise<AccountWithBalance[]> {
  const uid = new mongoose.Types.ObjectId(userId);
  const filter: Record<string, unknown> = { userId: uid };
  if (!options.includeArchived) {
    filter.archived = false;
  }

  const [accounts, sourceAgg, transferInAgg] = await Promise.all([
    AccountModel.find(filter).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    TransactionModel.aggregate<{
      _id: { accountId: mongoose.Types.ObjectId; type: string };
      total: number;
    }>([
      { $match: { userId: uid } },
      {
        $group: {
          _id: { accountId: '$accountId', type: '$type' },
          total: { $sum: '$amount' },
        },
      },
    ]),
    TransactionModel.aggregate<{ _id: mongoose.Types.ObjectId; total: number }>([
      { $match: { userId: uid, type: 'transfer', toAccountId: { $ne: null } } },
      {
        $group: {
          _id: '$toAccountId',
          total: { $sum: '$amount' },
        },
      },
    ]),
  ]);

  const incomeMap = new Map<string, number>();
  const expenseMap = new Map<string, number>();
  const transferOutMap = new Map<string, number>();
  const transferInMap = new Map<string, number>();

  for (const row of sourceAgg) {
    const aid = String(row._id.accountId);
    if (row._id.type === 'income') incomeMap.set(aid, row.total);
    else if (row._id.type === 'expense') expenseMap.set(aid, row.total);
    else if (row._id.type === 'transfer') transferOutMap.set(aid, row.total);
  }
  for (const row of transferInAgg) {
    transferInMap.set(String(row._id), row.total);
  }

  return accounts.map((acc) => {
    const aid = String(acc._id);
    const incomeTotal = incomeMap.get(aid) ?? 0;
    const expenseTotal = expenseMap.get(aid) ?? 0;
    const transfersOut = transferOutMap.get(aid) ?? 0;
    const transfersIn = transferInMap.get(aid) ?? 0;
    const balance = computeAccountBalance({ openingBalance: acc.openingBalance, income: incomeTotal, expense: expenseTotal, transfersIn, transfersOut });

    return {
      _id: aid,
      name: acc.name,
      type: acc.type,
      openingBalance: acc.openingBalance,
      color: acc.color,
      sortOrder: acc.sortOrder,
      archived: acc.archived,
      incomeTotal,
      expenseTotal,
      transfersIn,
      transfersOut,
      balance,
      createdAt: acc.createdAt,
    };
  });
}
