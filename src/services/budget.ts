import mongoose from 'mongoose';
import { compareBsYearMonth, daysInBsMonth, type BsYearMonth } from '@/lib/bsDate';
import { BudgetModel, CategoryModel, TransactionModel } from '@/models';
import {
  computeBudgetAllocation,
  getBudgetStatus,
  type BudgetDayOverride,
  type BudgetSpec,
  type BudgetComputation,
} from './budget-client';

export type BudgetStatus = 'ok' | 'warning' | 'over';
export type { BudgetDayOverride, BudgetSpec, BudgetComputation };
export { computeBudgetAllocation };
export { getBudgetStatus };
export {
  buildMonthSchedule,
  getDailyAllocation,
  getMonthAllocation,
  previewBudget,
} from './budget-client';

export function getAllocatedForDay(
  spec: BudgetSpec,
  y: number,
  m: number,
  d: number
): number {
  const daysCount = daysInBsMonth(y, m);
  if (d < 1 || d > daysCount) return 0;
  const comp = computeBudgetAllocation(spec, y, m);
  return comp.dailyAllocations[d - 1] ?? 0;
}

/**
 * Idempotently copy forward repeating budgets into BS month (y, m) for each category
 * that does not yet have a budget document for (y, m).
 * Looks at the latest earlier budget per category; only copies if that budget has repeatMonthly = true.
 */
export async function ensureBudgetsForMonth(
  userId: string,
  y: number,
  m: number
): Promise<number> {
  const uid = new mongoose.Types.ObjectId(userId);
  const target: BsYearMonth = { y, m };

  const [existingForMonth, priorBudgets] = await Promise.all([
    BudgetModel.find({ userId: uid, 'bs.y': y, 'bs.m': m })
      .select('categoryId')
      .lean(),
    BudgetModel.find({
      userId: uid,
      $or: [
        { 'bs.y': { $lt: y } },
        { 'bs.y': y, 'bs.m': { $lt: m } },
      ],
    })
      .sort({ 'bs.y': -1, 'bs.m': -1 })
      .lean(),
  ]);

  const existingCategoryIds = new Set(existingForMonth.map((b) => String(b.categoryId)));
  const latestByCategory = new Map<string, (typeof priorBudgets)[number]>();

  for (const b of priorBudgets) {
    const cid = String(b.categoryId);
    if (existingCategoryIds.has(cid) || latestByCategory.has(cid)) continue;
    if (compareBsYearMonth(b.bs, target) < 0) {
      latestByCategory.set(cid, b);
    }
  }

  let createdCount = 0;
  for (const [, latest] of latestByCategory) {
    if (!latest.repeatMonthly) continue;
    try {
      await BudgetModel.create({
        userId: uid,
        categoryId: latest.categoryId,
        bs: { y, m },
        monthlyLimit: latest.monthlyLimit,
        dailyLimit: latest.dailyLimit,
        dayOverrides: [], // overrides are specific to the original month (e.g. Dashain)
        repeatMonthly: true,
      });
      createdCount += 1;
    } catch (err: unknown) {
      // Ignore duplicate key error from concurrent calls
      if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 11000) {
        continue;
      }
      throw err;
    }
  }

  return createdCount;
}

export interface CategoryBudgetRow {
  categoryId: string;
  name: string;
  nameNe: string;
  color: string;
  icon: string;
  archived: boolean;
  sortOrder: number;
  budgetId: string | null;
  monthlyLimit: number | null;
  dailyLimit: number | null;
  dayOverrides: BudgetDayOverride[];
  repeatMonthly: boolean;
  allocated: number;
  monthAllocated: number;
  sumOfDailyAllocations: number;
  dailyExceedsMonthly: boolean;
  hasBudget: boolean;
  warning: boolean;
  dailyAllocations: number[];
  spent: number;
  remaining: number;
  status: BudgetStatus;
}

export async function getBudgetsWithSpending(
  userId: string,
  y: number,
  m: number,
  options: { accountId?: string; includeArchived?: boolean } = {}
): Promise<CategoryBudgetRow[]> {
  const uid = new mongoose.Types.ObjectId(userId);
  const categoryFilter: Record<string, unknown> = { userId: uid };
  if (!options.includeArchived) {
    categoryFilter.archived = false;
  }

  const txMatch: Record<string, unknown> = {
    userId: uid,
    type: 'expense',
    'bs.y': y,
    'bs.m': m,
  };
  if (options.accountId) {
    txMatch.accountId = new mongoose.Types.ObjectId(options.accountId);
  }

  const [categories, budgets, spendAgg] = await Promise.all([
    CategoryModel.find(categoryFilter).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    BudgetModel.find({ userId: uid, 'bs.y': y, 'bs.m': m }).lean(),
    TransactionModel.aggregate<{ _id: mongoose.Types.ObjectId; total: number }>([
      { $match: txMatch },
      { $group: { _id: '$categoryId', total: { $sum: '$amount' } } },
    ]),
  ]);

  const budgetMap = new Map(budgets.map((b) => [String(b.categoryId), b]));
  const spendMap = new Map(spendAgg.map((s) => [String(s._id), s.total]));

  return categories.map((cat) => {
    const cid = String(cat._id);
    const budget = budgetMap.get(cid);
    const spec: BudgetSpec = {
      monthlyLimit: budget?.monthlyLimit ?? null,
      dailyLimit: budget?.dailyLimit ?? null,
      dayOverrides: budget?.dayOverrides ?? [],
    };
    const comp = computeBudgetAllocation(spec, y, m);
    const spent = spendMap.get(cid) ?? 0;
    const allocated = comp.monthlyAllocated;
    const remaining = allocated - spent;

    return {
      categoryId: cid,
      name: cat.name,
      nameNe: cat.nameNe ?? '',
      color: cat.color,
      icon: cat.icon,
      archived: cat.archived,
      sortOrder: cat.sortOrder,
      budgetId: budget ? String(budget._id) : null,
      monthlyLimit: budget?.monthlyLimit ?? null,
      dailyLimit: budget?.dailyLimit ?? null,
      dayOverrides: budget?.dayOverrides ?? [],
      repeatMonthly: budget?.repeatMonthly ?? true,
      allocated,
      monthAllocated: allocated,
      sumOfDailyAllocations: comp.sumOfDailyAllocations,
      dailyExceedsMonthly: comp.dailyExceedsMonthly,
      hasBudget:
        budget !== undefined &&
        (budget.monthlyLimit !== null || budget.dailyLimit !== null || budget.dayOverrides.length > 0),
      warning: comp.dailyExceedsMonthly,
      dailyAllocations: comp.dailyAllocations,
      spent,
      remaining,
      status: getBudgetStatus(allocated, spent),
    };
  });
}

export async function copyBudgetsBetweenMonths(
  userId: string,
  from: BsYearMonth,
  to: BsYearMonth,
  overwrite = false
): Promise<number> {
  const uid = new mongoose.Types.ObjectId(userId);
  const sourceBudgets = await BudgetModel.find({
    userId: uid,
    'bs.y': from.y,
    'bs.m': from.m,
  }).lean();

  if (sourceBudgets.length === 0) return 0;

  let copied = 0;
  for (const sb of sourceBudgets) {
    const existing = await BudgetModel.exists({
      userId: uid,
      categoryId: sb.categoryId,
      'bs.y': to.y,
      'bs.m': to.m,
    });
    if (existing && !overwrite) continue;
    await BudgetModel.findOneAndUpdate(
      { userId: uid, categoryId: sb.categoryId, 'bs.y': to.y, 'bs.m': to.m },
      {
        $set: {
          monthlyLimit: sb.monthlyLimit,
          dailyLimit: sb.dailyLimit,
          repeatMonthly: sb.repeatMonthly,
          dayOverrides: [],
        },
      },
      { upsert: true, new: true }
    );
    copied += 1;
  }

  return copied;
}
