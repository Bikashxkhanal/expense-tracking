import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  AccountModel,
  BudgetModel,
  CategoryModel,
  TransactionModel,
  UserModel,
} from '@/models';
import { bsToAd } from '@/lib/bsDate';
import { getAccountsWithBalances } from '@/services/account';
import {
  getAnalyticsCategoryDay,
  getAnalyticsCategoryMonth,
  getAnalyticsDailyLine,
  getAnalyticsMonthlyTrend,
  getAnalyticsSummary,
} from '@/services/analytics';
import { ensureBudgetsForMonth, getBudgetsWithSpending } from '@/services/budget';

let mongo: MongoMemoryServer;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Promise.all([
    UserModel.init(),
    AccountModel.init(),
    CategoryModel.init(),
    BudgetModel.init(),
    TransactionModel.init(),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    TransactionModel.deleteMany({}),
    BudgetModel.deleteMany({}),
    CategoryModel.deleteMany({}),
    AccountModel.deleteMany({}),
    UserModel.deleteMany({}),
  ]);
});

describe('Account balance & Analytics aggregations (transfers excluded)', () => {
  it('excludes transfers from income/expense analytics while adjusting account balances accurately', async () => {
    const user = await UserModel.create({
      name: 'Analytics User',
      email: 'analytics@example.com',
      passwordHash: 'hashed',
    });
    const uid = String(user._id);

    const [bank, wallet] = await AccountModel.insertMany([
      { userId: user._id, name: 'Bank', type: 'bank', openingBalance: 10000_00, color: '#0f766e' },
      { userId: user._id, name: 'eSewa', type: 'wallet', openingBalance: 1000_00, color: '#16a34a' },
    ]);

    const food = await CategoryModel.create({
      userId: user._id,
      name: 'Food',
      type: 'expense',
      color: '#ea580c',
      icon: 'Utensils',
    });

    await BudgetModel.create({
      userId: user._id,
      categoryId: food._id,
      bs: { y: 2081, m: 1 }, // 31 days
      monthlyLimit: 31000_00, // exactly 1000/day
      dailyLimit: null,
      dayOverrides: [{ day: 5, amount: 2000_00 }],
      repeatMonthly: true,
    });

    await TransactionModel.insertMany([
      {
        userId: user._id,
        type: 'income',
        amount: 50000_00,
        bs: { y: 2081, m: 1, d: 1 },
        adDate: bsToAd({ y: 2081, m: 1, d: 1 }),
        accountId: bank._id,
        note: 'Salary',
      },
      {
        userId: user._id,
        type: 'transfer',
        amount: 15000_00,
        bs: { y: 2081, m: 1, d: 2 },
        adDate: bsToAd({ y: 2081, m: 1, d: 2 }),
        accountId: bank._id,
        toAccountId: wallet._id,
        note: 'Bank -> eSewa',
      },
      {
        userId: user._id,
        type: 'expense',
        amount: 2500_00,
        bs: { y: 2081, m: 1, d: 5 },
        adDate: bsToAd({ y: 2081, m: 1, d: 5 }),
        accountId: wallet._id,
        categoryId: food._id,
        note: 'Dinner',
      },
    ]);

    // Balances reflect transfers properly
    const balances = await getAccountsWithBalances(uid);
    const bankBal = balances.find((a) => a.name === 'Bank')?.balance;
    const walletBal = balances.find((a) => a.name === 'eSewa')?.balance;
    expect(bankBal).toBe(10000_00 + 50000_00 - 15000_00);
    expect(walletBal).toBe(1000_00 + 15000_00 - 2500_00);

    // Summary excludes transfer from income and expense
    const summary = await getAnalyticsSummary(uid, 2081, 1);
    expect(summary.totalIncome).toBe(50000_00);
    expect(summary.totalExpense).toBe(2500_00);
    expect(summary.net).toBe(47500_00);
    expect(summary.totalAllocated).toBe(31000_00);
    expect(summary.remainingBudget).toBe(28500_00);

    // Daily line shows override on day 5 and overspent flag
    const daily = await getAnalyticsDailyLine(uid, 2081, 1);
    expect(daily.daysInMonth).toBe(31);
    expect(daily.points[4].allocated).toBe(2000_00);
    expect(daily.points[4].spent).toBe(2500_00);
    expect(daily.points[4].overspent).toBe(true);

    // Category-day & category-month
    const catDay = await getAnalyticsCategoryDay(uid, 2081, 1, 5);
    expect(catDay.items[0].allocated).toBe(2000_00);
    expect(catDay.items[0].spent).toBe(2500_00);
    expect(catDay.items[0].status).toBe('over');

    const catMonth = await getAnalyticsCategoryMonth(uid, 2081, 1);
    expect(catMonth.items[0].allocated).toBe(31000_00);
    expect(catMonth.items[0].spent).toBe(2500_00);
    expect(catMonth.items[0].status).toBe('ok');

    // Yearly trend excludes transfers
    const trend = await getAnalyticsMonthlyTrend(uid, 2081);
    expect(trend.points.length).toBe(12);
    expect(trend.points[0]).toEqual({
      m: 1,
      income: 50000_00,
      allocated: 31000_00,
      spent: 2500_00,
    });

    // ensureBudgetsForMonth copies repeatMonthly budget forward to month 2
    const copied = await ensureBudgetsForMonth(uid, 2081, 2);
    expect(copied).toBe(1);
    const m2Budgets = await getBudgetsWithSpending(uid, 2081, 2);
    expect(m2Budgets[0].monthlyLimit).toBe(31000_00);
    expect(m2Budgets[0].dayOverrides).toEqual([]); // overrides do not repeat
  });
});
