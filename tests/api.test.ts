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
import { addBsDays, bsToAd, todayBs } from '@/lib/bsDate';
import { getHoldings } from '@/services/balance';
import { getAccountsWithBalances } from '@/services/account';
import {
  getAnalyticsCategoryDay,
  getAnalyticsCategoryMonth,
  getAnalyticsDailyLine,
  getAnalyticsMonthlyTrend,
  getAnalyticsSummary,
  getDistributionBsRange,
  getSpendingDistribution,
  getWeeklyComparison,
  getWeekBounds,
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

  it('computes historical holdings and today daily-line totals with transfers excluded', async () => {
    const user = await UserModel.create({ name:'Balance', email:'balance@example.com', passwordHash:'hashed' });
    const [cash, bank] = await AccountModel.insertMany([
      { userId:user._id, name:'Cash', type:'cash', openingBalance:100_000, color:'#0f766e' },
      { userId:user._id, name:'Bank', type:'bank', openingBalance:50_000, color:'#0284c7' },
    ]);
    const today=todayBs(); const yesterday=addBsDays(today,-1);
    await TransactionModel.insertMany([
      { userId:user._id,type:'income',amount:10_000,bs:yesterday,adDate:bsToAd(yesterday),accountId:cash._id },
      { userId:user._id,type:'expense',amount:2_000,bs:today,adDate:bsToAd(today),accountId:cash._id },
      { userId:user._id,type:'transfer',amount:3_000,bs:today,adDate:bsToAd(today),accountId:cash._id,toAccountId:bank._id },
    ]);
    expect((await getHoldings(String(user._id),yesterday)).totalHoldings).toBe(160_000);
    const current=await getHoldings(String(user._id),today);
    expect(current.totalHoldings).toBe(158_000);
    expect((current.accounts.find(a=>a.name==='Cash')?.balance ?? 0) + (current.accounts.find(a=>a.name==='Bank')?.balance ?? 0)).toBe(158_000);
    const line=await getAnalyticsDailyLine(String(user._id),today.y,today.m);
    expect(line.points[today.d-1].balance).toBe(current.totalHoldings);
    expect(line.points.at(-1)?.balance).toBe(current.totalHoldings);
  });

  it('compares week-to-date fairly and excludes income/transfers from distribution', async () => {
    const user=await UserModel.create({name:'Week',email:'week@example.com',passwordHash:'hashed'});
    const account=await AccountModel.create({userId:user._id,name:'Cash',type:'cash',openingBalance:0,color:'#0f766e'});
    const category=await CategoryModel.create({userId:user._id,name:'Food',type:'expense',color:'#ea580c',icon:'Utensils'});
    const today=todayBs(); const currentWeek=getWeekBounds(today,'sunday');
    const priorStart=addBsDays(currentWeek.start,-7);
    const lastWeek=getDistributionBsRange(today,'lastWeek','sunday');
    await TransactionModel.insertMany([
      {userId:user._id,type:'expense',amount:2_000,bs:currentWeek.start,adDate:bsToAd(currentWeek.start),accountId:account._id,categoryId:category._id},
      {userId:user._id,type:'expense',amount:3_000,bs:priorStart,adDate:bsToAd(priorStart),accountId:account._id,categoryId:category._id},
      {userId:user._id,type:'expense',amount:1_000,bs:lastWeek.end,adDate:bsToAd(lastWeek.end),accountId:account._id,categoryId:category._id},
      {userId:user._id,type:'income',amount:9_000,bs:lastWeek.start,adDate:bsToAd(lastWeek.start),accountId:account._id},
      {userId:user._id,type:'transfer',amount:8_000,bs:lastWeek.start,adDate:bsToAd(lastWeek.start),accountId:account._id,toAccountId:new mongoose.Types.ObjectId()},
    ]);
    const weekly=await getWeeklyComparison(String(user._id),8,'sunday');
    expect(weekly.weeks.at(-1)?.toDate?.totalSpent).toBe(2_000);
    expect(weekly.weeks.at(-2)?.totalSpent).toBe(4_000);
    expect(weekly.weeks.at(-1)?.toDate?.perDay.length).toBeGreaterThanOrEqual(1);
    const distribution=await getSpendingDistribution(String(user._id),'lastWeek','sunday');
    expect(distribution.total).toBe(4_000);
    expect(distribution.categories[0].count).toBe(2);
    expect(distribution.categories[0].categoryId).toBe(String(category._id));
  });

  it('keeps 29-to-32 day BS chart months complete and handles an empty previous week', async () => {
    const user=await UserModel.create({name:'Calendar',email:'calendar@example.com',passwordHash:'hashed'});
    const account=await AccountModel.create({userId:user._id,name:'Cash',type:'cash',openingBalance:0,color:'#0f766e'});
    const category=await CategoryModel.create({userId:user._id,name:'Food',type:'expense',color:'#ea580c',icon:'Utensils'});
    for(const [y,m,days] of [[2081,2,32],[2081,9,29],[2081,12,31],[2082,3,32]] as const) {
      const line=await getAnalyticsDailyLine(String(user._id),y,m);
      expect(line.daysInMonth).toBe(days);
      expect(line.points).toHaveLength(days);
    }
    const current=getWeekBounds(todayBs(),'sunday');
    await TransactionModel.create({userId:user._id,type:'expense',amount:500,bs:current.start,adDate:bsToAd(current.start),accountId:account._id,categoryId:category._id});
    const weekly=await getWeeklyComparison(String(user._id),8,'sunday');
    expect(weekly.weeks.at(-1)?.toDate?.totalSpent).toBe(500);
    expect(weekly.weeks.at(-2)?.totalSpent).toBe(0);

    const priorMonthUser=await UserModel.create({name:'Month',email:'month@example.com',passwordHash:'hashed'});
    const priorMonthAccount=await AccountModel.create({userId:priorMonthUser._id,name:'Wallet',type:'wallet',openingBalance:0,color:'#0f766e'});
    const priorMonthCategory=await CategoryModel.create({userId:priorMonthUser._id,name:'Travel',type:'expense',color:'#0284c7',icon:'Bus'});
    const priorMonthRange=getDistributionBsRange(todayBs(),'lastMonth','sunday');
    await TransactionModel.create({userId:priorMonthUser._id,type:'expense',amount:700,bs:priorMonthRange.start,adDate:bsToAd(priorMonthRange.start),accountId:priorMonthAccount._id,categoryId:priorMonthCategory._id});
    const lastMonth=await getSpendingDistribution(String(priorMonthUser._id),'lastMonth','sunday');
    expect(lastMonth.total).toBe(700);
    expect(lastMonth.categories[0].count).toBe(1);
  });
});
