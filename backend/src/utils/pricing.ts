import { env } from '../config/env';

/**
 * Monthly price breakdown for a solar energy share subscription.
 */
export interface MonthlyPriceBreakdown {
  monthlyKwh: number;
  ratePerKwh: number;
  baseAmount: number;
  platformFee: number;
  tax: number;
  totalAmount: number;
  providerEarnings: number;
  commissionPercent: number;
  taxPercent: number;
}

/**
 * Calculate the full monthly price breakdown for a subscription.
 *
 * @param monthlyKwh - energy share per month in kWh
 * @param pricePerKwh - listing's rate per kWh
 * @param monthlyPrice - optional flat monthly subscription price; when set it
 *                       overrides the per-kWh computation for the base amount
 * @param commissionOverride - optional override for platform commission %
 * @param taxOverride - optional override for tax %
 */
export function calculateMonthlyPrice(
  monthlyKwh: number,
  pricePerKwh: number,
  monthlyPrice?: number,
  commissionOverride?: number,
  taxOverride?: number
): MonthlyPriceBreakdown {
  if (monthlyKwh <= 0) {
    throw new Error('Monthly energy share must be greater than zero');
  }

  const commissionPercent = commissionOverride ?? env.platformCommissionPercent;
  const taxPercent = taxOverride ?? env.taxPercent;

  const baseAmount = roundToTwo(
    monthlyPrice !== undefined ? monthlyPrice : monthlyKwh * pricePerKwh
  );
  const platformFee = roundToTwo(baseAmount * (commissionPercent / 100));
  const tax = roundToTwo(baseAmount * (taxPercent / 100));
  const totalAmount = roundToTwo(baseAmount + platformFee + tax);
  const providerEarnings = roundToTwo(Math.max(0, baseAmount - platformFee));

  return {
    monthlyKwh,
    ratePerKwh: pricePerKwh,
    baseAmount,
    platformFee,
    tax,
    totalAmount,
    providerEarnings,
    commissionPercent,
    taxPercent,
  };
}

function roundToTwo(num: number): number {
  return Math.round(num * 100) / 100;
}
