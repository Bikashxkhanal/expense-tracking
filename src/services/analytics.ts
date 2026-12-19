import mongoose from 'mongoose';
import { addBsMonths, daysInBsMonth } from '@/lib/bsDate';
import { BudgetModel, CategoryModel, TransactionModel } from '@/models';
import { computeBudgetAllocation, getBudgetStatus, type BudgetStatus } from './budget';

export interface SummaryResult {
  y: number;
  m: number;
  totalIncome: number;
  totalExpense: number;
  net: number;
  totalAllocated: number;
  remainingBudget: number;
  previous: {
    y: number;
    m: number;
    totalIncome: number;
    totalExpense: number;
    net: number;
    totalAllocated: number;
    remainingBudget: number;
  };
}

function baseTxMatch(
  userId: string,
  extra: Record<string, unknown>,
  accountId?: string
): Record<string, unknown> {
  const match: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
    ...extra,
  };
  if (accountId) {
    match.accountId = new mongoose.Types.ObjectId(accountId);
  }
  return match;
}

async function getMonthTotals(
  userId: string,
  y: number,
  m: number,
  accountId?: string
): Promise<{
  totalIncome: number;
  totalExpense: number;
  net: number;
  totalAllocated: number;
  remainingBudget: number;
}> {
  const uid = new mongoose.Types.ObjectId(userId);
  const [txAgg, budgets, activeCategories] = await Promise.all([
    TransactionModel.aggregate<{ _id: string; total: number }>([
      {
        $match: baseTxMatch(
          userId,
          { 'bs.y': y, 'bs.m': m, type: { $in: ['income', 'expense'] } },
          accountId
        ),
      },
      { $group: { _id: '$type', total: { $sum: '$amount' } } },
    ]),
    BudgetModel.find({ userId: uid, 'bs.y': y, 'bs.m': m }).lean(),
    CategoryModel.find({ userId: uid, archived: false }).select('_id').lean(),
  ]);

  let totalIncome = 0;
  let totalExpense = 0;
  for (const row of txAgg) {
    if (row._id === 'income') totalIncome = row.total;
    if (row._id === 'expense') totalExpense = row.total;
  }

  const activeIds = new Set(activeCategories.map((c) => String(c._id)));
  let totalAllocated = 0;
  for (const b of budgets) {
    if (!activeIds.has(String(b.categoryId))) continue;
    const comp = computeBudgetAllocation(
      {
        monthlyLimit: b.monthlyLimit,
        dailyLimit: b.dailyLimit,
        dayOverrides: b.dayOverrides,
      },
      y,
      m
    );
    totalAllocated += comp.monthlyAllocated;
  }

  return {
    totalIncome,
    totalExpense,
    net: totalIncome - totalExpense,
    totalAllocated,
    remainingBudget: totalAllocated - totalExpense,
  };
}

export async function getAnalyticsSummary(
  userId: string,
  y: number,
  m: number,
  accountId?: string
): Promise<SummaryResult> {
  const prev = addBsMonths({ y, m }, -1);
  const [current, previous] = await Promise.all([
    getMonthTotals(userId, y, m, accountId),
    getMonthTotals(userId, prev.y, prev.m, accountId),
  ]);

  return {
    y,
    m,
    ...current,
    previous: {
      y: prev.y,
      m: prev.m,
      ...previous,
    },
  };
}

export interface DailyLinePoint {
  day: number;
  allocated: number;
  spent: number;
  cumulativeAllocated: number;
  cumulativeSpent: number;
  overspent: boolean;
}

export async function getAnalyticsDailyLine(
  userId: string,
  y: number,
  m: number,
  accountId?: string
): Promise<{ y: number; m: number; daysInMonth: number; points: DailyLinePoint[] }> {
  const uid = new mongoose.Types.ObjectId(userId);
  const daysInMonth = daysInBsMonth(y, m);

  const [budgets, activeCategories, dailySpendAgg] = await Promise.all([
    BudgetModel.find({ userId: uid, 'bs.y': y, 'bs.m': m }).lean(),
    CategoryModel.find({ userId: uid, archived: false }).select('_id').lean(),
    TransactionModel.aggregate<{ _id: number; total: number }>([
      {
        $match: baseTxMatch(userId, { 'bs.y': y, 'bs.m': m, type: 'expense' }, accountId),
      },
      { $group: { _id: '$bs.d', total: { $sum: '$amount' } } },
    ]),
  ]);

  const activeIds = new Set(activeCategories.map((c) => String(c._id)));
  const allocatedByDay = new Array<number>(daysInMonth).fill(0);

  for (const b of budgets) {
    if (!activeIds.has(String(b.categoryId))) continue;
    const comp = computeBudgetAllocation(
      {
        monthlyLimit: b.monthlyLimit,
        dailyLimit: b.dailyLimit,
        dayOverrides: b.dayOverrides,
      },
      y,
      m
    );
    for (let i = 0; i < daysInMonth; i++) {
      allocatedByDay[i] += comp.dailyAllocations[i] ?? 0;
    }
  }

  const spentMap = new Map(dailySpendAgg.map((r) => [r._id, r.total]));

  const points: DailyLinePoint[] = [];
  let cumAllocated = 0;
  let cumSpent = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    const allocated = allocatedByDay[d - 1] ?? 0;
    const spent = spentMap.get(d) ?? 0;
    cumAllocated += allocated;
    cumSpent += spent;
    points.push({
      day: d,
      allocated,
      spent,
      cumulativeAllocated: cumAllocated,
      cumulativeSpent: cumSpent,
      overspent: spent > allocated && spent > 0,
    });
  }

  return { y, m, daysInMonth, points };
}

export interface CategoryDayRow {
  categoryId: string;
  name: string;
  nameNe: string;
  color: string;
  icon: string;
  allocated: number;
  spent: number;
  status: BudgetStatus;
}

export async function getAnalyticsCategoryDay(
  userId: string,
  y: number,
  m: number,
  d: number,
  accountId?: string
): Promise<{ y: number; m: number; d: number; items: CategoryDayRow[] }> {
  const uid = new mongoose.Types.ObjectId(userId);
  const [categories, budgets, spendAgg] = await Promise.all([
    CategoryModel.find({ userId: uid, archived: false }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    BudgetModel.find({ userId: uid, 'bs.y': y, 'bs.m': m }).lean(),
    TransactionModel.aggregate<{ _id: mongoose.Types.ObjectId; total: number }>([
      {
        $match: baseTxMatch(
          userId,
          { 'bs.y': y, 'bs.m': m, 'bs.d': d, type: 'expense' },
          accountId
        ),
      },
      { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
    ]),
  ]);

  const budgetMap = new Map(budgets.map((b) => [String(b.categoryId), b]));
  const spendMap = new Map(spendAgg.map((r) => [String(r._id), r.total]));

  const items: CategoryDayRow[] = categories
    .map((cat) => {
      const cid = String(cat._id);
      const b = budgetMap.get(cid);
      const allocated = b
        ? computeBudgetAllocation(
            {
              monthlyLimit: b.monthlyLimit,
              dailyLimit: b.dailyLimit,
              dayOverrides: b.dayOverrides,
            },
            y,
            m
          ).dailyAllocations[d - 1] ?? 0
        : 0;
      const spent = spendMap.get(cid) ?? 0;
      return {
        categoryId: cid,
        name: cat.name,
        nameNe: cat.nameNe ?? '',
        color: cat.color,
        icon: cat.icon,
        allocated,
        spent,
        status: getBudgetStatus(allocated, spent),
      };
    })
    .filter((item) => item.allocated > 0 || item.spent > 0);

  return { y, m, d, items };
}

export interface CategoryMonthRow {
  categoryId: string;
  name: string;
  nameNe: string;
  color: string;
  icon: string;
  allocated: number;
  spent: number;
  remaining: number;
  status: BudgetStatus;
}

export async function getAnalyticsCategoryMonth(
  userId: string,
  y: number,
  m: number,
  accountId?: string
): Promise<{ y: number; m: number; items: CategoryMonthRow[] }> {
  const uid = new mongoose.Types.ObjectId(userId);
  const [categories, budgets, spendAgg] = await Promise.all([
    CategoryModel.find({ userId: uid, archived: false }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    BudgetModel.find({ userId: uid, 'bs.y': y, 'bs.m': m }).lean(),
    TransactionModel.aggregate<{ _id: mongoose.Types.ObjectId; total: number }>([
      {
        $match: baseTxMatch(userId, { 'bs.y': y, 'bs.m': m, type: 'expense' }, accountId),
      },
      { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
    ]),
  ]);

  const budgetMap = new Map(budgets.map((b) => [String(b.categoryId), b]));
  const spendMap = new Map(spendAgg.map((r) => [String(r._id), r.total]));

  const items: CategoryMonthRow[] = categories
    .map((cat) => {
      const cid = String(cat._id);
      const b = budgetMap.get(cid);
      const allocated = b
        ? computeBudgetAllocation(
            {
              monthlyLimit: b.monthlyLimit,
              dailyLimit: b.dailyLimit,
              dayOverrides: b.dayOverrides,
            },
            y,
            m
          ).monthlyAllocated
        : 0;
      const spent = spendMap.get(cid) ?? 0;
      return {
        categoryId: cid,
        name: cat.name,
        nameNe: cat.nameNe ?? '',
        color: cat.color,
        icon: cat.icon,
        allocated,
        spent,
        remaining: allocated - spent,
        status: getBudgetStatus(allocated, spent),
      };
    })
    .filter((item) => item.allocated > 0 || item.spent > 0);

  return { y, m, items };
}

export interface MonthlyTrendPoint {
  m: number;
  income: number;
  allocated: number;
  spent: number;
}

export async function getAnalyticsMonthlyTrend(
  userId: string,
  y: number,
  accountId?: string
): Promise<{ y: number; points: MonthlyTrendPoint[] }> {
  const uid = new mongoose.Types.ObjectId(userId);
  const [txAgg, budgets, activeCategories] = await Promise.all([
    TransactionModel.aggregate<{ _id: { m: number; type: string }; total: number }>([
      {
        $match: baseTxMatch(
          userId,
          { 'bs.y': y, type: { $in: ['income', 'expense'] } },
          accountId
        ),
      },
      {
        $group: {
          _id: { m: '$bs.m', type: '$type' },
          total: { $sum: '$amount' },
        },
      },
    ]),
    BudgetModel.find({ userId: uid, 'bs.y': y }).lean(),
    CategoryModel.find({ userId: uid, archived: false }).select('_id').lean(),
  ]);

  const activeIds = new Set(activeCategories.map((c) => String(c._id)));
  const points: MonthlyTrendPoint[] = Array.from({ length: 12 }, (_, idx) => ({
    m: idx + 1,
    income: 0,
    allocated: 0,
    spent: 0,
  }));

  for (const row of txAgg) {
    const idx = row._id.m - 1;
    if (idx < 0 || idx > 11) continue;
    if (row._id.type === 'income') points[idx].income = row.total;
    if (row._id.type === 'expense') points[idx].spent = row.total;
  }

  for (const b of budgets) {
    if (!activeIds.has(String(b.categoryId))) continue;
    const idx = b.bs.m - 1;
    if (idx < 0 || idx > 11) continue;
    const comp = computeBudgetAllocation(
      {
        monthlyLimit: b.monthlyLimit,
        dailyLimit: b.dailyLimit,
        dayOverrides: b.dayOverrides,
      },
      y,
      b.bs.m
    );
    points[idx].allocated += comp.monthlyAllocated;
  }

  return { y, points };
}
