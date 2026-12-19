import { NextRequest } from 'next/server';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { todayBs } from '@/lib/bsDate';
import { parseYearMonthParams } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { BudgetModel, CategoryModel, IncomeSourceModel, UserModel } from '@/models';
import { ensureIncomeCredits } from '@/services/income';
import { ensureBudgetsForMonth } from '@/services/budget';
import { getAccountsWithBalances } from '@/services/account';
import mongoose from 'mongoose';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const today = todayBs();
    const targetYm = parseYearMonthParams(req.nextUrl.searchParams, { y: today.y, m: today.m });

    await connectDB();

    const user = await UserModel.findById(session.userId).lean();
    if (!user) {
      return jsonError('NOT_FOUND', 'User not found.', 404);
    }

    // Run idempotent background-less catch-ups
    const [incomeSync] = await Promise.all([
      ensureIncomeCredits(session.userId),
      ensureBudgetsForMonth(session.userId, targetYm.y, targetYm.m),
    ]);

    const uid = new mongoose.Types.ObjectId(session.userId);
    const [accounts, categories, incomeSourcesCount, budgetsCount] = await Promise.all([
      getAccountsWithBalances(session.userId, { includeArchived: false }),
      CategoryModel.find({ userId: uid, archived: false })
        .sort({ sortOrder: 1, createdAt: 1 })
        .lean(),
      IncomeSourceModel.countDocuments({ userId: uid }),
      BudgetModel.countDocuments({ userId: uid }),
    ]);

    return jsonOk({
      todayBs: today,
      selectedMonth: targetYm,
      incomeSync,
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        preferences: user.preferences,
        onboardingDismissed: user.onboardingDismissed,
      },
      accounts,
      categories: categories.map((c) => ({
        _id: String(c._id),
        name: c.name,
        nameNe: c.nameNe ?? '',
        type: c.type,
        color: c.color,
        icon: c.icon,
        sortOrder: c.sortOrder,
        archived: c.archived,
      })),
      onboardingStatus: {
        hasAccount: accounts.length > 0,
        hasIncomeSource: incomeSourcesCount > 0,
        hasCategory: categories.length > 0,
        hasBudget: budgetsCount > 0,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
