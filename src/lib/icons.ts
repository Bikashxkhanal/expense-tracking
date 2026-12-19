import {
  Utensils,
  Car,
  Home,
  Zap,
  GraduationCap,
  HeartPulse,
  ShoppingBag,
  Film,
  PiggyBank,
  Coffee,
  Smartphone,
  Wifi,
  Plane,
  Gift,
  Briefcase,
  Music,
  BookOpen,
  Dumbbell,
  Droplets,
  Flame,
  Shirt,
  Bus,
  Fuel,
  Baby,
  Dog,
  Wrench,
  Tag,
  Wallet,
  CreditCard,
  Coins,
  type LucideIcon,
} from 'lucide-react';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Utensils,
  Car,
  Home,
  Zap,
  GraduationCap,
  HeartPulse,
  ShoppingBag,
  Film,
  PiggyBank,
  Coffee,
  Smartphone,
  Wifi,
  Plane,
  Gift,
  Briefcase,
  Music,
  BookOpen,
  Dumbbell,
  Droplets,
  Flame,
  Shirt,
  Bus,
  Fuel,
  Baby,
  Dog,
  Wrench,
  Tag,
  Wallet,
  CreditCard,
  Coins,
};

export const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICONS);

export function getCategoryIcon(iconName?: string | null): LucideIcon {
  if (!iconName) return Tag;
  return CATEGORY_ICONS[iconName] ?? Tag;
}

export const COLOR_PALETTE = [
  '#0f766e', // teal (primary accent family)
  '#0284c7', // sky
  '#2563eb', // blue
  '#4f46e5', // indigo
  '#7c3aed', // violet
  '#c026d3', // fuchsia
  '#e11d48', // rose
  '#dc2626', // red
  '#ea580c', // orange
  '#d97706', // amber
  '#65a30d', // lime
  '#16a34a', // green
  '#0d9488', // teal-600
  '#475569', // slate
] as const;

export const SUGGESTED_CATEGORIES = [
  { name: 'Food', nameNe: 'खाना', icon: 'Utensils', color: '#ea580c' },
  { name: 'Transport', nameNe: 'यातायात', icon: 'Bus', color: '#0284c7' },
  { name: 'Rent', nameNe: 'भाडा', icon: 'Home', color: '#4f46e5' },
  { name: 'Bills', nameNe: 'बिलहरू', icon: 'Zap', color: '#d97706' },
  { name: 'Education', nameNe: 'शिक्षा', icon: 'GraduationCap', color: '#2563eb' },
  { name: 'Health', nameNe: 'स्वास्थ्य', icon: 'HeartPulse', color: '#e11d48' },
  { name: 'Shopping', nameNe: 'किनमेल', icon: 'ShoppingBag', color: '#c026d3' },
  { name: 'Entertainment', nameNe: 'मनोरञ्जन', icon: 'Film', color: '#7c3aed' },
  { name: 'Savings', nameNe: 'बचत', icon: 'PiggyBank', color: '#16a34a' },
] as const;
