import { solarRepository } from '../repositories/solarRepository';
import { subscriptionRepository } from '../repositories/subscriptionRepository';
import { payoutRepository } from '../repositories/payoutRepository';
import { favoriteRepository } from '../repositories/favoriteRepository';
import { notificationRepository } from '../repositories/notificationRepository';
import { Subscription } from '../models/Subscription';
import { SolarListing } from '../models/SolarListing';
import { Notification } from '../models/Notification';
import { ValidationError } from '../utils/errors';

export interface ProviderDashboardData {
  totalListings: number;
  activeListings: number;
  totalSubscriptions: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
  cancelledSubscriptions: number;
  totalEarnings: number;
  pendingEarnings: number;
  averageRating: number;
  recentSubscriptions: Subscription[];
  recentNotifications: Notification[];
}

export interface ProviderListingSummaryItem {
  listingId: string;
  title: string;
  status: string;
  capacityKw: number;
  pricePerKwh: number;
  subscriptionCount: number;
  earnings: number;
  rating: number;
  reviewCount: number;
}

export interface EarningsBreakdownItem {
  date: string;
  subscriptions: number;
  gross: number;
  fees: number;
  net: number;
}

export interface ProviderEarningsData {
  period: string;
  grossRevenue: number;
  platformFees: number;
  netEarnings: number;
  totalSubscriptions: number;
  activeSubscriptions: number;
  averageSubscriptionValue: number;
  breakdown: EarningsBreakdownItem[];
}

export interface CustomerDashboardData {
  activeSubscriptions: Subscription[];
  pastDueSubscriptions: Subscription[];
  upcomingBilling: Subscription[];
  totalSubscriptions: number;
  cancelledSubscriptions: number;
  favoriteCount: number;
  unreadNotifications: number;
  recentSubscriptions: Subscription[];
  recentNotifications: Notification[];
}

export class DashboardService {
  /**
   * Provider dashboard metrics aggregated from authoritative database records.
   */
  async getProviderDashboard(providerId: string): Promise<ProviderDashboardData> {
    const [listings, subscriptions, payouts, recentNotifications] = await Promise.all([
      solarRepository.findByProviderId(providerId),
      subscriptionRepository.findByProviderId(providerId),
      payoutRepository.findByProviderId(providerId),
      notificationRepository.findByUserId(providerId, 5),
    ]);

    const visibleListings = listings.filter((l) => l.status !== 'DELETED');
    const activeListings = visibleListings.filter((l) => l.status === 'ACTIVE' || l.status === 'AVAILABLE');
    const activeSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'ACTIVE');
    const pastDueSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'PAST_DUE');
    const cancelledSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'CANCELLED');

    // Total earnings from subscriptions with a paid current period
    const paidSubscriptions = subscriptions.filter(
      (s) => s.paymentStatus === 'PAID' && s.subscriptionStatus !== 'CANCELLED'
    );
    const totalEarnings = paidSubscriptions.reduce((sum, s) => sum + (s.providerEarnings || 0), 0);

    // Completed payouts
    const totalPaidOut = payouts
      .filter((p) => p.status === 'COMPLETED')
      .reduce((sum, p) => sum + p.amount, 0);

    const pendingEarnings = Math.max(0, Math.round((totalEarnings - totalPaidOut) * 100) / 100);

    // Average provider rating
    const ratedListings = visibleListings.filter((l) => l.reviewCount > 0);
    const averageRating =
      ratedListings.length > 0
        ? Math.round((ratedListings.reduce((sum, l) => sum + l.rating, 0) / ratedListings.length) * 10) / 10
        : 0;

    const recentSubscriptions = [...subscriptions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);

    return {
      totalListings: visibleListings.length,
      activeListings: activeListings.length,
      totalSubscriptions: subscriptions.length,
      activeSubscriptions: activeSubscriptions.length,
      pastDueSubscriptions: pastDueSubscriptions.length,
      cancelledSubscriptions: cancelledSubscriptions.length,
      totalEarnings: Math.round(totalEarnings * 100) / 100,
      pendingEarnings,
      averageRating,
      recentSubscriptions,
      recentNotifications,
    };
  }

  /**
   * Listing-level performance summary for a provider's solar listings.
   */
  async getProviderListingsSummary(providerId: string): Promise<ProviderListingSummaryItem[]> {
    const [allListings, subscriptions] = await Promise.all([
      solarRepository.findByProviderId(providerId),
      subscriptionRepository.findByProviderId(providerId),
    ]);
    const listings = allListings.filter((l) => l.status !== 'DELETED');

    return listings.map((listing) => {
      const listingSubscriptions = subscriptions.filter((s) => s.listingId === listing.listingId);
      const earnings = listingSubscriptions
        .filter((s) => s.paymentStatus === 'PAID' && s.subscriptionStatus !== 'CANCELLED')
        .reduce((sum, s) => sum + (s.providerEarnings || 0), 0);

      return {
        listingId: listing.listingId,
        title: listing.title,
        status: listing.status,
        capacityKw: listing.capacityKw,
        pricePerKwh: listing.pricePerKwh,
        subscriptionCount: listingSubscriptions.filter((s) => s.subscriptionStatus !== 'CANCELLED').length,
        earnings: Math.round(earnings * 100) / 100,
        rating: listing.rating,
        reviewCount: listing.reviewCount,
      };
    });
  }

  /**
   * Provider earnings analytics over specified time range.
   */
  async getProviderEarningsAnalytics(providerId: string, period = '30d'): Promise<ProviderEarningsData> {
    const subscriptions = await subscriptionRepository.findByProviderId(providerId);

    const now = new Date();
    let cutoffDate: Date | null = null;

    switch (period) {
      case 'today': {
        cutoffDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        break;
      }
      case '7d':
      case 'week': {
        cutoffDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      }
      case '30d':
      case 'month': {
        cutoffDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      }
      case '90d': {
        cutoffDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      }
      case '12m': {
        cutoffDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        break;
      }
      case 'all': {
        cutoffDate = null;
        break;
      }
      default:
        throw new ValidationError(`Invalid time period: ${period}. Supported: 7d, 30d, 90d, 12m, today, week, month, all`);
    }

    const eligibleSubscriptions = subscriptions.filter((s) => {
      if (s.paymentStatus !== 'PAID') return false;
      if (s.subscriptionStatus === 'CANCELLED') return false;
      if (cutoffDate && new Date(s.createdAt) < cutoffDate) return false;
      return true;
    });

    const grossRevenue = eligibleSubscriptions.reduce((sum, s) => sum + (s.baseAmount || 0), 0);
    const platformFees = eligibleSubscriptions.reduce((sum, s) => sum + (s.platformFee || 0), 0);
    const netEarnings = eligibleSubscriptions.reduce((sum, s) => sum + (s.providerEarnings || 0), 0);

    const activeCount = eligibleSubscriptions.filter((s) => s.subscriptionStatus === 'ACTIVE').length;
    const averageSubscriptionValue =
      eligibleSubscriptions.length > 0
        ? Math.round((netEarnings / eligibleSubscriptions.length) * 100) / 100
        : 0;

    // Monthly breakdown
    const breakdownMap: Record<string, EarningsBreakdownItem> = {};
    for (const s of eligibleSubscriptions) {
      const dateKey = period === '12m' ? s.createdAt.substring(0, 7) : s.createdAt.substring(0, 10);
      if (!breakdownMap[dateKey]) {
        breakdownMap[dateKey] = {
          date: dateKey,
          subscriptions: 0,
          gross: 0,
          fees: 0,
          net: 0,
        };
      }
      breakdownMap[dateKey].subscriptions += 1;
      breakdownMap[dateKey].gross += s.baseAmount || 0;
      breakdownMap[dateKey].fees += s.platformFee || 0;
      breakdownMap[dateKey].net += s.providerEarnings || 0;
    }

    const breakdown = Object.values(breakdownMap).sort((a, b) => a.date.localeCompare(b.date));

    return {
      period,
      grossRevenue: Math.round(grossRevenue * 100) / 100,
      platformFees: Math.round(platformFees * 100) / 100,
      netEarnings: Math.round(netEarnings * 100) / 100,
      totalSubscriptions: eligibleSubscriptions.length,
      activeSubscriptions: activeCount,
      averageSubscriptionValue,
      breakdown,
    };
  }

  /**
   * Customer dashboard with active subscriptions, upcoming billing, favorites, and notifications.
   */
  async getCustomerDashboard(customerId: string): Promise<CustomerDashboardData> {
    const [subscriptions, favorites, unreadCount, recentNotifications] = await Promise.all([
      subscriptionRepository.findByCustomerId(customerId),
      favoriteRepository.findByUserId(customerId),
      notificationRepository.getUnreadCount(customerId),
      notificationRepository.findByUserId(customerId, 5),
    ]);

    const now = new Date().toISOString();
    const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const activeSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'ACTIVE');
    const pastDueSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'PAST_DUE');
    const upcomingBilling = subscriptions
      .filter(
        (s) =>
          (s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'PAST_DUE') &&
          s.nextBillingDate >= now &&
          s.nextBillingDate <= in7Days
      )
      .sort((a, b) => a.nextBillingDate.localeCompare(b.nextBillingDate));
    const cancelledSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'CANCELLED').length;

    const recentSubscriptions = [...subscriptions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);

    return {
      activeSubscriptions,
      pastDueSubscriptions,
      upcomingBilling,
      totalSubscriptions: subscriptions.length,
      cancelledSubscriptions,
      favoriteCount: favorites.length,
      unreadNotifications: unreadCount,
      recentSubscriptions,
      recentNotifications,
    };
  }
}

export const dashboardService = new DashboardService();
