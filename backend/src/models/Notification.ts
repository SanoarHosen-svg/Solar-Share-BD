/**
 * Notification model — corresponds to solarshare-notifications table.
 */

export type NotificationType =
  | 'SUBSCRIPTION_CREATED'
  | 'SUBSCRIPTION_CANCELLED'
  | 'SUBSCRIPTION_RENEWED'
  | 'PAYMENT_UPDATE'
  | 'NEW_PROVIDER_SUBSCRIPTION'
  | 'REVIEW_REMINDER'
  | 'REVIEW_RECEIVED'
  | 'DISPUTE_UPDATE'
  | 'PAYOUT_UPDATE'
  | 'NEW_MESSAGE'
  | 'SYSTEM';

export interface Notification {
  userId: string;
  notificationId: string; // Sort key: {timestamp}#{uuid}
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, string>;
  read: boolean;
  createdAt: string;
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, string>;
}
