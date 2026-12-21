import mongoose from 'mongoose';
import { AccountModel, TransactionModel } from '@/models';
import type { BsDate } from '@/lib/bsDate';

export interface BalanceInputs {
  openingBalance: number;
  income: number;
  expense: number;
  transfersIn: number;
  transfersOut: number;
}

/** Shared account balance formula. All values are integer paisa. */
export function computeAccountBalance(input: BalanceInputs): number {
  return input.openingBalance + input.income - input.expense + input.transfersIn - input.transfersOut;
}

export function sumHoldings(accounts: BalanceInputs[]): number {
  return accounts.reduce((sum, account) => sum + computeAccountBalance(account), 0);
}

export interface AccountHolding extends BalanceInputs {
  accountId: string;
  name: string;
  color: string;
  balance: number;
}

export async function getHoldings(userId: string, asOf?: BsDate) {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const dateMatch = asOf ? { $or: [
    { 'bs.y': { $lt: asOf.y } },
    { 'bs.y': asOf.y, 'bs.m': { $lt: asOf.m } },
    { 'bs.y': asOf.y, 'bs.m': asOf.m, 'bs.d': { $lte: asOf.d } },
  ] } : {};
  const [accounts, sourceRows, incomingRows] = await Promise.all([
    AccountModel.find({ userId: userObjectId, archived: false }).select('_id name color openingBalance').lean(),
    TransactionModel.aggregate<{ _id: { accountId: mongoose.Types.ObjectId; type: string }; total: number }>([
      { $match: { userId: userObjectId, ...dateMatch } },
      { $group: { _id: { accountId: '$accountId', type: '$type' }, total: { $sum: '$amount' } } },
    ]),
    TransactionModel.aggregate<{ _id: mongoose.Types.ObjectId; total: number }>([
      { $match: { userId: userObjectId, type: 'transfer', toAccountId: { $ne: null }, ...dateMatch } },
      { $group: { _id: '$toAccountId', total: { $sum: '$amount' } } },
    ]),
  ]);
  const keyed = new Map<string, BalanceInputs>();
  for (const row of sourceRows) {
    const id = String(row._id.accountId);
    const current = keyed.get(id) ?? { openingBalance: 0, income: 0, expense: 0, transfersIn: 0, transfersOut: 0 };
    if (row._id.type === 'income') current.income = row.total;
    if (row._id.type === 'expense') current.expense = row.total;
    if (row._id.type === 'transfer') current.transfersOut = row.total;
    keyed.set(id, current);
  }
  for (const row of incomingRows) {
    const current = keyed.get(String(row._id)) ?? { openingBalance: 0, income: 0, expense: 0, transfersIn: 0, transfersOut: 0 };
    current.transfersIn = row.total;
    keyed.set(String(row._id), current);
  }
  const breakdown: AccountHolding[] = accounts.map((account) => {
    const values = keyed.get(String(account._id)) ?? { income: 0, expense: 0, transfersIn: 0, transfersOut: 0 };
    const input = { ...values, openingBalance: account.openingBalance };
    return { accountId: String(account._id), name: account.name, color: account.color, ...input, balance: computeAccountBalance(input) };
  });
  return { totalHoldings: breakdown.reduce((total, account) => total + account.balance, 0), accounts: breakdown };
}
