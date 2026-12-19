import { NextRequest } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { daysInBsMonth, todayBs } from '@/lib/bsDate';
import { parseYearMonthParams, upsertBudgetSchema } from '@/lib/validators';
import { handleApiError, jsonError, jsonOk } from '@/lib/apiResponse';
import { isValidObjectId } from '@/lib/utils';
import { BudgetModel, CategoryModel } from '@/models';
import {
  computeBudgetAllocation,
  ensureBudgetsForMonth,
  getBudgetsWithSpending,
} from '@/services/budget';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const today = todayBs();
    const ym = parseYearMonthParams(req.nextUrl.searchParams, { y: today.y, m: today.m });
    const rawAccountId = req.nextUrl.searchParams.get('accountId') ?? undefined;
    const accountId = rawAccountId && isValidObjectId(rawAccountId) ? rawAccountId : undefined;
    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';

    await connectDB();
    await ensureBudgetsForMonth(session.userId, ym.y, ym.m);
    const budgets = await getBudgetsWithSpending(session.userId, ym.y, ym.m, {
      accountId,
      includeArchived,
    });

    return jsonOk({
      y: ym.y,
      m: ym.m,
      daysInMonth: daysInBsMonth(ym.y, ym.m),
      budgets,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireAuth(req);
    const body = await req.json();
    const parsed = upsertBudgetSchema.parse(body);

    await connectDB();
    const uid = new mongoose.Types.ObjectId(session.userId);
    const cid = new mongoose.Types.ObjectId(parsed.categoryId);

    const category = await CategoryModel.findOne({ _id: cid, userId: uid, archived: false }).lean();
    if (!category) {
      return jsonError('NOT_FOUND', 'Category not found.', 404);
    }

    const cleanOverrides = [...parsed.dayOverrides].sort((a, b) => a.day - b.day);

    const budget = await BudgetModel.findOneAndUpdate(
      { userId: uid, categoryId: cid, 'bs.y': parsed.bs.y, 'bs.m': parsed.bs.m },
      {
        $set: {
          monthlyLimit: parsed.monthlyLimit,
          dailyLimit: parsed.dailyLimit,
          dayOverrides: cleanOverrides,
          repeatMonthly: parsed.repeatMonthly,
        },
      },
      { upsert: true, new: true }
    ).lean();

    const comp = computeBudgetAllocation(
      {
        monthlyLimit: budget.monthlyLimit,
        dailyLimit: budget.dailyLimit,
        dayOverrides: budget.dayOverrides,
      },
      parsed.bs.y,
      parsed.bs.m
    );

    return jsonOk({
      budget: {
        _id: String(budget._id),
        categoryId: String(budget.categoryId),
        bs: budget.bs,
        monthlyLimit: budget.monthlyLimit,
        dailyLimit: budget.dailyLimit,
        dayOverrides: budget.dayOverrides,
        repeatMonthly: budget.repeatMonthly,
        allocated: comp.monthlyAllocated,
        dailyExceedsMonthly: comp.dailyExceedsMonthly,
        hasBudget: true,
        warning: comp.dailyExceedsMonthly,
        monthAllocated: comp.monthlyAllocated,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
