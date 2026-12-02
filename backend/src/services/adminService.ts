import { userRepository } from '../repositories/userRepository';
import { solarRepository } from '../repositories/solarRepository';
import { subscriptionRepository } from '../repositories/subscriptionRepository';
import { payoutRepository } from '../repositories/payoutRepository';
import { disputeRepository } from '../repositories/disputeRepository';
import { reportRepository } from '../repositories/reportRepository';
import { paymentRepository } from '../repositories/paymentRepository';
import { User, UserRole, UserStatus } from '../models/User';
import { SolarListing, ListingStatus } from '../models/SolarListing';
import { Subscription, SubscriptionStatus } from '../models/Subscription';
import { Dispute, DisputeStatus } from '../models/Dispute';
import { Report, ReportStatus } from '../models/Report';
import { Payment } from '../models/Payment';
import { NotFoundError } from '../utils/errors';

/** Strip credentials before returning user records to API clients. */
function publicUser(user: User): User {
  const { passwordHash, ...rest } = user;
  return rest as User;
}

export interface AdminAnalyticsData {
  totalUsers: number;
  totalCustomers: number;
  totalProviders: number;
  totalListings: number;
  activeListings: number;
  totalSubscriptions: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
  cancelledSubscriptions: number;
  pendingSubscriptions: number;
  totalRevenue: number;
  platformEarnings: number;
  totalProviderPayouts: number;
  pendingDisputes: number;
  openReports: number;
  averageRating: number;
  subscriptionsToday: number;
  revenueToday: number;
}

export interface AdminActivityData {
  recentSubscriptions: Subscription[];
  recentUsers: User[];
  recentListings: SolarListing[];
  recentDisputes: Dispute[];
  recentReports: Report[];
  recentPayments: Payment[];
}

export class AdminService {
  /**
   * Platform-wide aggregated analytics and operational metrics.
   */
  async getAnalytics(): Promise<AdminAnalyticsData> {
    const [users, listings, subscriptions, payouts, disputes, reports] = await Promise.all([
      userRepository.list(200),
      solarRepository.listAll(200),
      subscriptionRepository.listAll(200),
      payoutRepository.listAll(200),
      disputeRepository.findByStatus('OPEN'),
      reportRepository.findByStatus('PENDING'),
    ]);

    const totalUsers = users.length;
    const totalCustomers = users.filter((u) => u.role === 'CUSTOMER').length;
    const totalProviders = users.filter((u) => u.role === 'PROVIDER').length;

    const totalListings = listings.length;
    const activeListings = listings.filter((l) => l.status === 'ACTIVE' || l.status === 'AVAILABLE').length;

    const totalSubscriptions = subscriptions.length;
    const activeSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'ACTIVE').length;
    const pastDueSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'PAST_DUE').length;
    const cancelledSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'CANCELLED').length;
    const pendingSubscriptions = subscriptions.filter((s) => s.subscriptionStatus === 'PENDING').length;

    const paidSubscriptions = subscriptions.filter((s) => s.paymentStatus === 'PAID');
    const totalRevenue = paidSubscriptions.reduce((sum, s) => sum + (s.totalAmount || 0), 0);
    const platformEarnings = paidSubscriptions.reduce((sum, s) => sum + (s.platformFee || 0), 0);

    const totalProviderPayouts = payouts
      .filter((p) => p.status === 'COMPLETED')
      .reduce((sum, p) => sum + p.amount, 0);

    const ratedListings = listings.filter((l) => l.reviewCount > 0);
    const averageRating =
      ratedListings.length > 0
        ? Math.round((ratedListings.reduce((sum, l) => sum + l.rating, 0) / ratedListings.length) * 10) / 10
        : 0;

    const todayStr = new Date().toISOString().substring(0, 10);
    const subscriptionsToday = subscriptions.filter((s) => s.createdAt.startsWith(todayStr)).length;
    const revenueToday = paidSubscriptions
      .filter((s) => s.createdAt.startsWith(todayStr))
      .reduce((sum, s) => sum + (s.totalAmount || 0), 0);

    return {
      totalUsers,
      totalCustomers,
      totalProviders,
      totalListings,
      activeListings,
      totalSubscriptions,
      activeSubscriptions,
      pastDueSubscriptions,
      cancelledSubscriptions,
      pendingSubscriptions,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      platformEarnings: Math.round(platformEarnings * 100) / 100,
      totalProviderPayouts: Math.round(totalProviderPayouts * 100) / 100,
      pendingDisputes: disputes.length,
      openReports: reports.length,
      averageRating,
      subscriptionsToday,
      revenueToday: Math.round(revenueToday * 100) / 100,
    };
  }

  /**
   * Recent activity across all platform entities.
   */
  async getActivity(limit = 10): Promise<AdminActivityData> {
    const [subscriptions, users, listings, openDisputes, underReviewDisputes, reports, payments] =
      await Promise.all([
        subscriptionRepository.listAll(100),
        userRepository.list(100),
        solarRepository.listAll(100),
        disputeRepository.findByStatus('OPEN'),
        disputeRepository.findByStatus('UNDER_REVIEW'),
        reportRepository.findByStatus('PENDING'),
        paymentRepository.listAll(100),
      ]);

    const recentSubscriptions = [...subscriptions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);

    const recentUsers = [...users]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map(publicUser);

    const recentListings = [...listings]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);

    const allDisputes = [...openDisputes, ...underReviewDisputes]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);

    const recentReports = [...reports]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);

    const recentPayments = [...payments]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);

    return {
      recentSubscriptions,
      recentUsers,
      recentListings,
      recentDisputes: allDisputes,
      recentReports,
      recentPayments,
    };
  }

  // ─── USER MANAGEMENT ──────────────────────────────────────────
  async listUsers(role?: UserRole, status?: UserStatus, limit = 50): Promise<User[]> {
    let users: User[] = [];
    if (role) {
      users = await userRepository.findByRole(role);
    } else {
      users = await userRepository.list(limit * 2);
    }

    if (status) {
      users = users.filter((u) => u.status === status);
    }

    users.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return users.slice(0, limit).map(publicUser);
  }

  async getUserById(userId: string): Promise<User> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new NotFoundError('User', userId);
    }
    return publicUser(user);
  }

  async updateUserStatus(userId: string, status: UserStatus): Promise<User> {
    const existing = await userRepository.findById(userId);
    if (!existing) {
      throw new NotFoundError('User', userId);
    }

    const updated = await userRepository.update(userId, { status });
    if (!updated) {
      throw new NotFoundError('User', userId);
    }
    return publicUser(updated);
  }

  async updateUserRole(userId: string, role: UserRole): Promise<User> {
    const existing = await userRepository.findById(userId);
    if (!existing) {
      throw new NotFoundError('User', userId);
    }

    const updated = await userRepository.update(userId, { role });
    if (!updated) {
      throw new NotFoundError('User', userId);
    }
    return publicUser(updated);
  }

  // ─── LISTING MANAGEMENT ───────────────────────────────────────
  async listListings(status?: ListingStatus, area?: string, limit = 50): Promise<SolarListing[]> {
    let listings: SolarListing[] = [];
    if (area) {
      listings = await solarRepository.findByArea(area);
    } else if (status === 'ACTIVE' || status === 'AVAILABLE') {
      listings = await solarRepository.listActive(limit);
    } else {
      listings = await solarRepository.listAll(limit * 2);
    }

    if (status && !area && status !== 'ACTIVE' && status !== 'AVAILABLE') {
      listings = listings.filter((l) => l.status === status);
    } else if (status && area) {
      listings = listings.filter((l) => l.status === status);
    }

    listings.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return listings.slice(0, limit);
  }

  async getListingById(listingId: string): Promise<SolarListing> {
    const listing = await solarRepository.findById(listingId);
    if (!listing) {
      throw new NotFoundError('Listing', listingId);
    }
    return listing;
  }

  async updateListingStatus(listingId: string, status: ListingStatus): Promise<SolarListing> {
    const existing = await solarRepository.findById(listingId);
    if (!existing) {
      throw new NotFoundError('Listing', listingId);
    }

    const updated = await solarRepository.updateStatus(listingId, status);
    if (!updated) {
      throw new NotFoundError('Listing', listingId);
    }
    return updated;
  }

  // ─── SUBSCRIPTIONS MANAGEMENT ─────────────────────────────────
  async listSubscriptions(filters: {
    status?: SubscriptionStatus;
    customerId?: string;
    providerId?: string;
    listingId?: string;
    limit?: number;
  }): Promise<Subscription[]> {
    const limit = filters.limit || 50;
    let subscriptions: Subscription[] = [];

    if (filters.customerId) {
      subscriptions = await subscriptionRepository.findByCustomerId(filters.customerId);
    } else if (filters.providerId) {
      subscriptions = await subscriptionRepository.findByProviderId(filters.providerId);
    } else if (filters.listingId) {
      subscriptions = await subscriptionRepository.findByListingId(filters.listingId);
    } else if (filters.status) {
      subscriptions = await subscriptionRepository.findByStatus(filters.status);
    } else {
      subscriptions = await subscriptionRepository.listAll(limit * 2);
    }

    if (filters.status && (filters.customerId || filters.providerId || filters.listingId)) {
      subscriptions = subscriptions.filter((s) => s.subscriptionStatus === filters.status);
    }

    subscriptions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return subscriptions.slice(0, limit);
  }

}

export const adminService = new AdminService();
