import { BaseRepository } from './baseRepository';
import { Subscription, SubscriptionStatus, PaymentStatus } from '../models/Subscription';

export class SubscriptionRepository extends BaseRepository<Subscription> {
  constructor() {
    super('subscriptions');
  }

  async create(subscription: Subscription): Promise<Subscription> {
    return this.putItem(subscription);
  }

  async findById(subscriptionId: string): Promise<Subscription | null> {
    return this.getItem({ subscriptionId });
  }

  async findByCustomerId(customerId: string): Promise<Subscription[]> {
    return this.queryItems({
      IndexName: 'customerId-index',
      KeyConditionExpression: 'customerId = :customerId',
      ExpressionAttributeValues: {
        ':customerId': customerId,
      },
    });
  }

  async findByProviderId(providerId: string): Promise<Subscription[]> {
    return this.queryItems({
      IndexName: 'providerId-index',
      KeyConditionExpression: 'providerId = :providerId',
      ExpressionAttributeValues: {
        ':providerId': providerId,
      },
    });
  }

  async findByListingId(listingId: string): Promise<Subscription[]> {
    return this.queryItems({
      IndexName: 'listingId-index',
      KeyConditionExpression: 'listingId = :listingId',
      ExpressionAttributeValues: {
        ':listingId': listingId,
      },
    });
  }

  async findDueForBilling(asOfIso: string): Promise<Subscription[]> {
    const all = await this.scanItems();
    return all.filter(
      (s) =>
        (s.subscriptionStatus === 'ACTIVE' || s.subscriptionStatus === 'PAST_DUE') &&
        s.nextBillingDate <= asOfIso
    );
  }

  async findByStatus(status: SubscriptionStatus): Promise<Subscription[]> {
    return this.queryItems({
      IndexName: 'status-index',
      KeyConditionExpression: 'subscriptionStatus = :status',
      ExpressionAttributeValues: {
        ':status': status,
      },
    });
  }

  async updateStatus(
    subscriptionId: string,
    status: SubscriptionStatus,
    cancellation?: { reason?: string; cancelledBy?: string; cancelledAt?: string }
  ): Promise<Subscription | null> {
    const updateExpressions: string[] = [
      '#subscriptionStatus = :status',
      '#updatedAt = :updatedAt',
    ];
    const expressionAttributeNames: Record<string, string> = {
      '#subscriptionStatus': 'subscriptionStatus',
      '#updatedAt': 'updatedAt',
    };
    const expressionAttributeValues: Record<string, any> = {
      ':status': status,
      ':updatedAt': new Date().toISOString(),
    };

    if (cancellation) {
      if (cancellation.reason) {
        updateExpressions.push('#cancellationReason = :cancellationReason');
        expressionAttributeNames['#cancellationReason'] = 'cancellationReason';
        expressionAttributeValues[':cancellationReason'] = cancellation.reason;
      }
      if (cancellation.cancelledBy) {
        updateExpressions.push('#cancelledBy = :cancelledBy');
        expressionAttributeNames['#cancelledBy'] = 'cancelledBy';
        expressionAttributeValues[':cancelledBy'] = cancellation.cancelledBy;
      }
      if (cancellation.cancelledAt) {
        updateExpressions.push('#cancelledAt = :cancelledAt');
        expressionAttributeNames['#cancelledAt'] = 'cancelledAt';
        expressionAttributeValues[':cancelledAt'] = cancellation.cancelledAt;
      }
    }

    return this.updateItem(
      { subscriptionId },
      `SET ${updateExpressions.join(', ')}`,
      expressionAttributeNames,
      expressionAttributeValues
    );
  }

  async updateBilling(
    subscriptionId: string,
    fields: {
      currentPeriod?: string;
      nextBillingDate?: string;
      paymentStatus?: PaymentStatus;
      subscriptionStatus?: SubscriptionStatus;
    }
  ): Promise<Subscription | null> {
    const updateExpressions: string[] = ['#updatedAt = :updatedAt'];
    const expressionAttributeNames: Record<string, string> = {
      '#updatedAt': 'updatedAt',
    };
    const expressionAttributeValues: Record<string, any> = {
      ':updatedAt': new Date().toISOString(),
    };

    const nameMap: Record<string, string> = {
      currentPeriod: 'currentPeriod',
      nextBillingDate: 'nextBillingDate',
      paymentStatus: 'paymentStatus',
      subscriptionStatus: 'subscriptionStatus',
    };

    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) continue;
      const placeholder = `:${key}`;
      const nameKey = `#${key}`;
      updateExpressions.push(`${nameKey} = ${placeholder}`);
      expressionAttributeNames[nameKey] = nameMap[key];
      expressionAttributeValues[placeholder] = value;
    }

    return this.updateItem(
      { subscriptionId },
      `SET ${updateExpressions.join(', ')}`,
      expressionAttributeNames,
      expressionAttributeValues
    );
  }

  async updatePaymentStatus(subscriptionId: string, status: PaymentStatus): Promise<Subscription | null> {
    return this.updateItem(
      { subscriptionId },
      'SET #paymentStatus = :status, #updatedAt = :updatedAt',
      {
        '#paymentStatus': 'paymentStatus',
        '#updatedAt': 'updatedAt',
      },
      {
        ':status': status,
        ':updatedAt': new Date().toISOString(),
      }
    );
  }

  async listAll(limit = 100): Promise<Subscription[]> {
    return this.scanItems({ Limit: limit });
  }
}

export const subscriptionRepository = new SubscriptionRepository();
