import { z } from 'zod';
import { BS_MAX_YEAR, BS_MIN_YEAR, daysInBsMonth, isValidBs } from './bsDate';

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/, 'Invalid hex color');

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ID');

const paisaIntSchema = z
  .number({ invalid_type_error: 'Amount must be a number' })
  .int('Amount must be integer paisa')
  .min(0, 'Amount cannot be negative')
  .max(999_999_999_999, 'Amount is too large');

const positivePaisaSchema = z
  .number({ invalid_type_error: 'Amount must be a number' })
  .int('Amount must be integer paisa')
  .min(1, 'Amount must be greater than zero')
  .max(999_999_999_999, 'Amount is too large');

export const bsYearMonthSchema = z.object({
  y: z.number().int().min(BS_MIN_YEAR).max(BS_MAX_YEAR),
  m: z.number().int().min(1).max(12),
});

export const bsDateSchema = z
  .object({
    y: z.number().int().min(BS_MIN_YEAR).max(BS_MAX_YEAR),
    m: z.number().int().min(1).max(12),
    d: z.number().int().min(1).max(32),
  })
  .refine((val) => isValidBs(val), {
    message: 'Invalid Bikram Sambat date for the selected year and month',
  });

// --- Auth ---
export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const preferencesSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']).optional(),
  language: z.enum(['en', 'ne']).optional(),
  numerals: z.enum(['latin', 'devanagari']).optional(),
  currencySymbol: z.enum(['रू', 'Rs.', 'NPR']).optional(),
  weekStart: z.enum(['sunday', 'monday', 'saturday']).optional(),
  monthStartView: z.enum(['daily', 'cumulative']).optional(),
  hideAmounts: z.boolean().optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  preferences: preferencesSchema.optional(),
  onboardingDismissed: z.boolean().optional(),
});

// --- Account ---
export const accountTypeSchema = z.enum(['cash', 'bank', 'wallet', 'other']);

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Account name is required').max(60),
  type: accountTypeSchema,
  openingBalance: z.number().int().min(-999_999_999_999).max(999_999_999_999).default(0),
  color: hexColorSchema.default('#0f766e'),
  archived: z.boolean().optional(),
});

export const updateAccountSchema = createAccountSchema.partial().extend({
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

// --- Category ---
export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(60),
  nameNe: z.string().trim().max(60).optional().default(''),
  color: hexColorSchema.default('#0f766e'),
  icon: z.string().trim().min(1).max(40).default('Tag'),
  sortOrder: z.number().int().min(0).max(10000).optional(),
  archived: z.boolean().optional(),
});

export const updateCategorySchema = createCategorySchema.partial();

// --- Income Source ---
export const incomeSourceTypeSchema = z.enum(['salary', 'business', 'freelance', 'rent', 'other']);

export const createIncomeSourceSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  type: incomeSourceTypeSchema.default('salary'),
  amount: positivePaisaSchema,
  creditDay: z.number().int().min(1).max(32),
  accountId: objectIdSchema,
  startBs: bsYearMonthSchema,
  endBs: bsYearMonthSchema.nullable().optional(),
  isActive: z.boolean().default(true),
  notes: z.string().trim().max(300).optional().default(''),
});

export const updateIncomeSourceSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  type: incomeSourceTypeSchema.optional(),
  amount: positivePaisaSchema.optional(),
  creditDay: z.number().int().min(1).max(32).optional(),
  accountId: objectIdSchema.optional(),
  startBs: bsYearMonthSchema.optional(),
  endBs: bsYearMonthSchema.nullable().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(300).optional(),
  restoreSkippedMonth: bsYearMonthSchema.optional(),
});

// --- Transaction ---
export const transactionTypeSchema = z.enum(['expense', 'income', 'transfer']);

export const createTransactionSchema = z
  .object({
    type: transactionTypeSchema,
    amount: positivePaisaSchema,
    bs: bsDateSchema,
    accountId: objectIdSchema,
    toAccountId: objectIdSchema.nullable().optional(),
    categoryId: objectIdSchema.nullable().optional(),
    incomeSourceId: objectIdSchema.nullable().optional(),
    note: z.string().trim().max(300).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'expense' && !data.categoryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoryId'],
        message: 'Category is required for expenses',
      });
    }
    if (data.type === 'transfer') {
      if (!data.toAccountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['toAccountId'],
          message: 'Destination account is required for transfers',
        });
      } else if (data.toAccountId === data.accountId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['toAccountId'],
          message: 'Destination account must be different from source account',
        });
      }
    }
  });

export const updateTransactionSchema = z
  .object({
    type: transactionTypeSchema.optional(),
    amount: positivePaisaSchema.optional(),
    bs: bsDateSchema.optional(),
    accountId: objectIdSchema.optional(),
    toAccountId: objectIdSchema.nullable().optional(),
    categoryId: objectIdSchema.nullable().optional(),
    incomeSourceId: objectIdSchema.nullable().optional(),
    note: z.string().trim().max(300).optional(),
  });

// --- Budget ---
export const dayOverrideSchema = z.object({
  day: z.number().int().min(1).max(32),
  amount: paisaIntSchema,
});

export const upsertBudgetSchema = z
  .object({
    categoryId: objectIdSchema,
    y: z.number().int().optional(),
    m: z.number().int().optional(),
    bs: bsYearMonthSchema.optional(),
    monthlyLimit: paisaIntSchema.nullable().optional().default(null),
    dailyLimit: paisaIntSchema.nullable().optional().default(null),
    dayOverrides: z.array(dayOverrideSchema).max(32).default([]),
    repeatMonthly: z.boolean().default(true),
  })
  .superRefine((value, ctx) => {
    const ym = value.bs ?? (value.y !== undefined && value.m !== undefined ? { y: value.y, m: value.m } : null);
    if (!ym) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['y'], message: 'BS year and month are required' });
      return;
    }
    try {
      const maxDay = daysInBsMonth(ym.y, ym.m);
      const seen = new Set<number>();
      for (const [index, override] of value.dayOverrides.entries()) {
        if (override.day > maxDay) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dayOverrides', index, 'day'], message: `Override day must be at most ${maxDay}` });
        }
        if (seen.has(override.day)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['dayOverrides', index, 'day'], message: 'Override days must be unique' });
        }
        seen.add(override.day);
      }
    } catch (error) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['bs'], message: error instanceof Error ? error.message : 'Invalid BS month' });
    }
    if (value.monthlyLimit === null && value.dailyLimit === null && value.dayOverrides.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['monthlyLimit'], message: 'Set a daily limit, monthly limit, or at least one day override' });
    }
  })
  .transform(({ y, m, bs, ...value }) => ({ ...value, bs: bs ?? { y: y!, m: m! } }));

export const copyBudgetsSchema = z.object({
  from: bsYearMonthSchema,
  to: bsYearMonthSchema,
  overwrite: z.boolean().default(false),
});

// Helper to parse ?y=&m= query params
export function parseYearMonthParams(
  searchParams: URLSearchParams,
  fallback: { y: number; m: number }
): { y: number; m: number } {
  const rawY = searchParams.get('y');
  const rawM = searchParams.get('m');
  const y = rawY ? Number(rawY) : fallback.y;
  const m = rawM ? Number(rawM) : fallback.m;
  return bsYearMonthSchema.parse({ y, m });
}
