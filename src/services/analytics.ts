import mongoose from 'mongoose';
import { addBsDays, addBsMonths, adToBs, bsToAd, daysInBsMonth, getBsWeekday, todayBs, type BsDate } from '@/lib/bsDate';
import { BudgetModel, CategoryModel, TransactionModel } from '@/models';
import { computeBudgetAllocation, getBudgetStatus, type BudgetStatus } from './budget';
import { getHoldings } from './balance';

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
  income: number;
  balance: number;
  balanceBelowRemainingBudget: boolean;
}

export async function getAnalyticsDailyLine(
  userId: string,
  y: number,
  m: number,
  accountId?: string
): Promise<{ y: number; m: number; daysInMonth: number; points: DailyLinePoint[] }> {
  const uid = new mongoose.Types.ObjectId(userId);
  const daysInMonth = daysInBsMonth(y, m);
  const currentDate = todayBs();
  const dayCap = y === currentDate.y && m === currentDate.m ? currentDate.d : daysInMonth;

  const previousMonth = addBsMonths({ y, m }, -1);
  const [budgets, activeCategories, dailySpendAgg, dailyIncomeAgg, openingHoldings] = await Promise.all([
    BudgetModel.find({ userId: uid, 'bs.y': y, 'bs.m': m }).lean(),
    CategoryModel.find({ userId: uid, archived: false }).select('_id').lean(),
    TransactionModel.aggregate<{ _id: number; total: number }>([
      {
        $match: baseTxMatch(userId, { 'bs.y': y, 'bs.m': m, 'bs.d': { $lte: dayCap }, type: 'expense' }, accountId),
      },
      { $group: { _id: '$bs.d', total: { $sum: '$amount' } } },
    ]),
    TransactionModel.aggregate<{ _id: number; total: number }>([
      { $match: baseTxMatch(userId, { 'bs.y': y, 'bs.m': m, 'bs.d': { $lte: dayCap }, type: 'income' }) },
      { $group: { _id: '$bs.d', total: { $sum: '$amount' } } },
    ]),
    getHoldings(userId, { y: previousMonth.y, m: previousMonth.m, d: daysInBsMonth(previousMonth.y, previousMonth.m) }),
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
  const incomeMap = new Map(dailyIncomeAgg.map((r) => [r._id, r.total]));

  const points: DailyLinePoint[] = [];
  let cumAllocated = 0;
  let cumSpent = 0;
  let balance = openingHoldings.totalHoldings;

  for (let d = 1; d <= daysInMonth; d++) {
    const allocated = allocatedByDay[d - 1] ?? 0;
    const spent = spentMap.get(d) ?? 0;
    const income = incomeMap.get(d) ?? 0;
    balance += income - spent;
    cumAllocated += allocated;
    cumSpent += spent;
    points.push({
      day: d,
      allocated,
      spent,
      cumulativeAllocated: cumAllocated,
      cumulativeSpent: cumSpent,
      overspent: spent > allocated && spent > 0,
      income,
      balance,
      balanceBelowRemainingBudget: balance < cumAllocated - cumSpent,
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

export type WeekStart = 'sunday' | 'monday' | 'saturday';
const WEEKDAY_INDEX: Record<WeekStart, number> = { sunday: 0, monday: 1, saturday: 6 };
const DAY_MS = 86_400_000;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export function getWeekBounds(today: BsDate, weekStart: WeekStart): { start: BsDate; end: BsDate } {
  const offset = (getBsWeekday(today) - WEEKDAY_INDEX[weekStart] + 7) % 7;
  const start = addBsDays(today, -offset);
  return { start, end: addBsDays(start, 6) };
}

export function getDistributionBsRange(today: BsDate, range: DistributionRange, weekStart: WeekStart): { start: BsDate; end: BsDate } {
  if (range.endsWith('Week')) {
    const current = getWeekBounds(today, weekStart).start;
    const start = range === 'lastWeek' ? addBsDays(current, -7) : current;
    return { start, end: range === 'lastWeek' ? addBsDays(start, 6) : today };
  }
  if (range === 'lastMonth') {
    const previous = addBsMonths(today, -1);
    return { start: { ...previous, d: 1 }, end: { ...previous, d: daysInBsMonth(previous.y, previous.m) } };
  }
  return { start: { y: today.y, m: today.m, d: 1 }, end: today };
}

export async function getWeeklyComparison(userId: string, weeks = 8, weekStart: WeekStart = 'sunday') {
  const today = todayBs();
  const todayAd = bsToAd(today);
  const currentStartBs = getWeekBounds(today, weekStart).start;
  const currentStart = bsToAd(currentStartBs);
  const earliest = new Date(currentStart.getTime() - (weeks - 1) * 7 * DAY_MS);
  const rows = await TransactionModel.aggregate<{ _id: { date: Date; categoryId: mongoose.Types.ObjectId | null }; total: number }>([
    { $match: { userId: new mongoose.Types.ObjectId(userId), type: 'expense', adDate: { $gte: earliest, $lt: new Date(todayAd.getTime() + DAY_MS) } } },
    { $group: { _id: { date: '$adDate', categoryId: '$categoryId' }, total: { $sum: '$amount' } } },
  ]);
  const daily = new Map<string, number>();
  const categoriesByDate = new Map<string, Map<string, number>>();
  const categoryByWeek = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const dateKey = isoDay(row._id.date);
    daily.set(dateKey, (daily.get(dateKey) ?? 0) + row.total);
    const weekKey = Math.floor((new Date(`${dateKey}T00:00:00Z`).getTime() - earliest.getTime()) / (7 * DAY_MS));
    const catId = row._id.categoryId ? String(row._id.categoryId) : 'uncategorized';
    const dateCategories = categoriesByDate.get(dateKey) ?? new Map<string, number>();
    dateCategories.set(catId, (dateCategories.get(catId) ?? 0) + row.total);
    categoriesByDate.set(dateKey, dateCategories);
    const cats = categoryByWeek.get(String(weekKey)) ?? new Map<string, number>();
    cats.set(catId, (cats.get(catId) ?? 0) + row.total);
    categoryByWeek.set(String(weekKey), cats);
  }
  const results = Array.from({ length: weeks }, (_, index) => {
    const start = new Date(earliest.getTime() + index * 7 * DAY_MS);
    const end = new Date(start.getTime() + 6 * DAY_MS);
    const perDay = Array.from({ length: 7 }, (_, day) => daily.get(isoDay(new Date(start.getTime() + day * DAY_MS))) ?? 0);
    const total = perDay.reduce((a, b) => a + b, 0);
    const cats = Object.fromEntries(categoryByWeek.get(String(index)) ?? []);
    const isCurrent = index === weeks - 1;
    const elapsed = isCurrent ? Math.min(7, Math.floor((todayAd.getTime() - start.getTime()) / DAY_MS) + 1) : 7;
    const toDateCategories: Record<string,number> = {};
    if (isCurrent) for (let day=0; day<elapsed; day++) for (const [id,amount] of categoriesByDate.get(isoDay(new Date(start.getTime()+day*DAY_MS))) ?? []) toDateCategories[id]=(toDateCategories[id]??0)+amount;
    return { weekStart: { ad: isoDay(start), bs: adToBs(start) }, weekEnd: { ad: isoDay(end), bs: adToBs(end) }, totalSpent: total, perDay, categories: cats, ...(isCurrent ? { toDate: { totalSpent: perDay.slice(0, elapsed).reduce((a,b) => a+b, 0), perDay: perDay.slice(0, elapsed), categories: toDateCategories } } : {}) };
  });
  return { weekStart, weeks: results };
}

export type DistributionRange = 'lastWeek' | 'thisWeek' | 'lastMonth' | 'thisMonth';
export async function getSpendingDistribution(userId: string, range: DistributionRange, weekStart: WeekStart = 'sunday') {
  const today = todayBs();
  const { start, end } = getDistributionBsRange(today, range, weekStart);
  const from = bsToAd(start);
  const until = new Date(bsToAd(end).getTime() + DAY_MS);
  const rows = await TransactionModel.aggregate<{ _id: mongoose.Types.ObjectId | null; spent: number; count: number }>([
    { $match: { userId: new mongoose.Types.ObjectId(userId), type: 'expense', adDate: { $gte: from, $lt: until } } },
    { $group: { _id: '$categoryId', spent: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  const total = rows.reduce((sum, row) => sum + row.spent, 0);
  return { range, start: { bs: start, ad: isoDay(from) }, end: { bs: end, ad: isoDay(new Date(until.getTime() - DAY_MS)) }, total, categories: rows.map((row) => ({ categoryId: row._id ? String(row._id) : null, spent: row.spent, count: row.count, percent: total ? row.spent / total * 100 : 0 })) };
}
