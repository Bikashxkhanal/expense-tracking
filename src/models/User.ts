import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface UserPreferences {
  theme: 'light' | 'dark' | 'system';
  language: 'en' | 'ne';
  numerals: 'latin' | 'devanagari';
  currencySymbol: 'रू' | 'Rs.' | 'NPR';
  weekStart: 'sunday' | 'monday' | 'saturday';
  monthStartView: 'daily' | 'cumulative';
  hideAmounts: boolean;
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  passwordHash: string;
  name: string;
  preferences: UserPreferences;
  onboardingDismissed: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PreferencesSchema = new Schema<UserPreferences>(
  {
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    language: { type: String, enum: ['en', 'ne'], default: 'en' },
    numerals: { type: String, enum: ['latin', 'devanagari'], default: 'latin' },
    currencySymbol: { type: String, enum: ['रू', 'Rs.', 'NPR'], default: 'Rs.' },
    weekStart: { type: String, enum: ['sunday', 'monday', 'saturday'], default: 'sunday' },
    monthStartView: { type: String, enum: ['daily', 'cumulative'], default: 'daily' },
    hideAmounts: { type: Boolean, default: false },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true },
    preferences: { type: PreferencesSchema, default: () => ({}) },
    onboardingDismissed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
