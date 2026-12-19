import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { addBsMonths, bsToAd, daysInBsMonth, todayBs } from '../src/lib/bsDate';
import {
  AccountModel,
  BudgetModel,
  CategoryModel,
  IncomeSourceModel,
  TransactionModel,
  UserModel,
} from '../src/models';
import { ensureIncomeCredits } from '../src/services/income';

function loadEnvLocal(): void {
  for (const filename of ['.env.local', '.env']) {
    const envPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

async function seed() {
  loadEnvLocal();
  const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/paisa-tracker';
  console.log(`Connecting to ${uri}...`);
  await mongoose.connect(uri);

  const demoEmail = 'demo@paisatracker.np';
  let existing = await UserModel.findOne({ email: demoEmail });
  if (existing) {
    console.log('Resetting existing demo user data...');
    const uid = existing._id;
    await Promise.all([
      TransactionModel.deleteMany({ userId: uid }),
      BudgetModel.deleteMany({ userId: uid }),
      IncomeSourceModel.deleteMany({ userId: uid }),
      CategoryModel.deleteMany({ userId: uid }),
      AccountModel.deleteMany({ userId: uid }),
      UserModel.deleteOne({ _id: uid }),
    ]);
  }

  const passwordHash = await bcrypt.hash('Demo1234!', 10);
  const user = await UserModel.create({
    name: 'Aarav Shrestha',
    email: demoEmail,
    passwordHash,
    onboardingDismissed: true,
    preferences: {
      theme: 'system',
      language: 'en',
      numerals: 'latin',
      currencySymbol: 'Rs.',
      weekStart: 'sunday',
      monthStartView: 'daily',
    },
  });

  const uid = user._id;
  const today = todayBs();
  const m0 = { y: today.y, m: today.m }; // current BS month
  const m1 = addBsMonths(m0, -1); // 1 month ago
  const m2 = addBsMonths(m0, -2); // 2 months ago
  const months = [m2, m1, m0];

  // Accounts
  const [cash, bank, wallet] = await AccountModel.insertMany([
    { userId: uid, name: 'Cash', type: 'cash', openingBalance: 8500_00, color: '#0f766e', sortOrder: 0 },
    { userId: uid, name: 'Nabil Bank', type: 'bank', openingBalance: 125000_00, color: '#2563eb', sortOrder: 1 },
    { userId: uid, name: 'eSewa', type: 'wallet', openingBalance: 12000_00, color: '#16a34a', sortOrder: 2 },
  ]);

  // 5 custom categories with mix of daily & monthly budgets
  const [food, transport, rent, bills, shopping] = await CategoryModel.insertMany([
    { userId: uid, name: 'Food', nameNe: 'खाना', type: 'expense', color: '#ea580c', icon: 'Utensils', sortOrder: 0 },
    { userId: uid, name: 'Transport', nameNe: 'यातायात', type: 'expense', color: '#0284c7', icon: 'Bus', sortOrder: 1 },
    { userId: uid, name: 'Rent', nameNe: 'भाडा', type: 'expense', color: '#4f46e5', icon: 'Home', sortOrder: 2 },
    { userId: uid, name: 'Bills', nameNe: 'बिलहरू', type: 'expense', color: '#d97706', icon: 'Zap', sortOrder: 3 },
    { userId: uid, name: 'Shopping', nameNe: 'किनमेल', type: 'expense', color: '#c026d3', icon: 'ShoppingBag', sortOrder: 4 },
  ]);

  // 2 recurring income sources (Salary on day 1, Freelance on day 15) starting 2 months ago
  await IncomeSourceModel.insertMany([
    {
      userId: uid,
      name: 'Salary',
      type: 'salary',
      amount: 85000_00,
      creditDay: 1,
      accountId: bank._id,
      startBs: m2,
      endBs: null,
      isActive: true,
      notes: 'Monthly office salary',
    },
    {
      userId: uid,
      name: 'Freelance',
      type: 'freelance',
      amount: 25000_00,
      creditDay: 15,
      accountId: bank._id,
      startBs: m2,
      endBs: null,
      isActive: true,
      notes: 'UI consulting retainer',
    },
  ]);

  // Auto-credit income for the 3 BS months using the real idempotent service
  const creditResult = await ensureIncomeCredits(String(uid));
  console.log('Auto-credited income:', creditResult);

  // Budgets across all 3 BS months (mix of daily, monthly, and one per-day festival override)
  const budgetDocs = [];
  for (const ym of months) {
    budgetDocs.push(
      {
        userId: uid,
        categoryId: food._id,
        bs: ym,
        dailyLimit: 600_00, // Rs. 600/day
        monthlyLimit: null,
        dayOverrides:
          ym.y === m0.y && ym.m === m0.m
            ? [{ day: Math.min(10, daysInBsMonth(ym.y, ym.m)), amount: 2500_00 }] // Festival override!
            : [],
        repeatMonthly: true,
      },
      {
        userId: uid,
        categoryId: transport._id,
        bs: ym,
        dailyLimit: 250_00,
        monthlyLimit: null,
        dayOverrides: [],
        repeatMonthly: true,
      },
      {
        userId: uid,
        categoryId: rent._id,
        bs: ym,
        dailyLimit: null,
        monthlyLimit: 22000_00,
        dayOverrides: [],
        repeatMonthly: true,
      },
      {
        userId: uid,
        categoryId: bills._id,
        bs: ym,
        dailyLimit: null,
        monthlyLimit: 6000_00,
        dayOverrides: [],
        repeatMonthly: true,
      },
      {
        userId: uid,
        categoryId: shopping._id,
        bs: ym,
        dailyLimit: null,
        monthlyLimit: 10000_00,
        dayOverrides: [],
        repeatMonthly: true,
      }
    );
  }
  await BudgetModel.insertMany(budgetDocs);

  // Generate realistic expenses for each of the 3 BS months
  const txDocs: Record<string, unknown>[] = [];
  const foodNotes = ['Lunch at Bhatti', 'Momo & tea', 'Tarkari bazaar', 'Groceries', 'Coffee with friends', 'Dinner'];
  const transportNotes = ['Pathao ride', 'Microbus fare', 'Petrol refill', 'InDrive to office', 'Parking'];
  const shoppingNotes = ['Clothes', 'Books', 'Kitchen items', 'Skincare', 'Phone case'];

  for (let mIdx = 0; mIdx < months.length; mIdx++) {
    const ym = months[mIdx];
    const maxDay =
      ym.y === m0.y && ym.m === m0.m ? today.d : daysInBsMonth(ym.y, ym.m);

    // Rent on day 2
    if (maxDay >= 2) {
      txDocs.push({
        userId: uid,
        type: 'expense',
        amount: 22000_00,
        bs: { y: ym.y, m: ym.m, d: 2 },
        adDate: bsToAd({ y: ym.y, m: ym.m, d: 2 }),
        accountId: bank._id,
        categoryId: rent._id,
        note: 'Monthly room rent',
        autoGenerated: false,
      });
    }

    // Bills on day 5 (Internet + Electricity)
    if (maxDay >= 5) {
      txDocs.push({
        userId: uid,
        type: 'expense',
        amount: 1650_00,
        bs: { y: ym.y, m: ym.m, d: 5 },
        adDate: bsToAd({ y: ym.y, m: ym.m, d: 5 }),
        accountId: wallet._id,
        categoryId: bills._id,
        note: 'WorldLink WiFi',
        autoGenerated: false,
      });
      txDocs.push({
        userId: uid,
        type: 'expense',
        amount: 2100_00 + mIdx * 350_00,
        bs: { y: ym.y, m: ym.m, d: 5 },
        adDate: bsToAd({ y: ym.y, m: ym.m, d: 5 }),
        accountId: wallet._id,
        categoryId: bills._id,
        note: 'NEA Electricity bill',
        autoGenerated: false,
      });
    }

    // One transfer from Bank to eSewa
    if (maxDay >= 3) {
      txDocs.push({
        userId: uid,
        type: 'transfer',
        amount: 10000_00,
        bs: { y: ym.y, m: ym.m, d: 3 },
        adDate: bsToAd({ y: ym.y, m: ym.m, d: 3 }),
        accountId: bank._id,
        toAccountId: wallet._id,
        note: 'Load eSewa wallet',
        autoGenerated: false,
      });
    }

    // Daily food & transport expenses
    for (let d = 1; d <= maxDay; d++) {
      const bsDate = { y: ym.y, m: ym.m, d };
      const adDate = bsToAd(bsDate);
      const isSpikeDay = d === 4 || d === 10 || d === 18;
      const foodAmount = isSpikeDay
        ? 1850_00
        : (350 + ((d * 97 + mIdx * 43) % 380)) * 100;

      txDocs.push({
        userId: uid,
        type: 'expense',
        amount: foodAmount,
        bs: bsDate,
        adDate,
        accountId: d % 3 === 0 ? wallet._id : cash._id,
        categoryId: food._id,
        note: isSpikeDay ? 'Family dinner / gathering' : foodNotes[(d + mIdx) % foodNotes.length],
        autoGenerated: false,
      });

      if (d % 2 === 0 || d === maxDay) {
        txDocs.push({
          userId: uid,
          type: 'expense',
          amount: (150 + ((d * 53) % 240)) * 100,
          bs: bsDate,
          adDate,
          accountId: cash._id,
          categoryId: transport._id,
          note: transportNotes[(d + mIdx) % transportNotes.length],
          autoGenerated: false,
        });
      }

      if (d === 7 || d === 14 || d === 22) {
        txDocs.push({
          userId: uid,
          type: 'expense',
          amount: (2400 + ((d * 211 + mIdx * 500) % 2600)) * 100,
          bs: bsDate,
          adDate,
          accountId: d === 14 ? bank._id : wallet._id,
          categoryId: shopping._id,
          note: shoppingNotes[(d + mIdx) % shoppingNotes.length],
          autoGenerated: false,
        });
      }
    }
  }

  // One-off bonus income in previous month
  txDocs.push({
    userId: uid,
    type: 'income',
    amount: 15000_00,
    bs: { y: m1.y, m: m1.m, d: 12 },
    adDate: bsToAd({ y: m1.y, m: m1.m, d: 12 }),
    accountId: bank._id,
    note: 'Festival bonus',
    autoGenerated: false,
  });

  await TransactionModel.insertMany(txDocs);

  console.log(`Seed complete! Created ${txDocs.length} transactions + auto-credits.`);
  console.log(`Demo login: ${demoEmail} / Demo1234!`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
