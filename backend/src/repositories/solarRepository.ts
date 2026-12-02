import { BaseRepository } from './baseRepository';
import { SolarListing, ListingStatus } from '../models/SolarListing';

function isMissingIndexError(error: unknown): boolean {
  const err = error as { name?: string; code?: string; message?: string };
  return (err?.name === 'ValidationException' || err?.code === 'ValidationException') &&
    /index|secondary index/i.test(err.message || '');
}

export class SolarRepository extends BaseRepository<SolarListing> {
  constructor() {
    super('solar');
  }

  async create(listing: SolarListing): Promise<SolarListing> {
    return this.putItem(listing);
  }

  async findById(listingId: string): Promise<SolarListing | null> {
    return this.getItem({ listingId });
  }

  async findByProviderId(providerId: string): Promise<SolarListing[]> {
    try {
      const items = await this.queryItems({
        IndexName: 'providerId-index',
        KeyConditionExpression: 'providerId = :providerId',
        ExpressionAttributeValues: {
          ':providerId': providerId,
        },
      });
      if (items.length > 0) return items;
    } catch (error) {
      if (!isMissingIndexError(error)) throw error;
    }

    const all = await this.scanItems();
    return all.filter((item) => item.providerId === providerId);
  }

  async findByArea(area: string, maxPrice?: number): Promise<SolarListing[]> {
    try {
      let items: SolarListing[];
      if (maxPrice !== undefined) {
        items = await this.queryItems({
          IndexName: 'area-price-index',
          KeyConditionExpression: 'area = :area AND pricePerKwh <= :maxPrice',
          ExpressionAttributeValues: {
            ':area': area,
            ':maxPrice': maxPrice,
          },
        });
      } else {
        items = await this.queryItems({
          IndexName: 'area-price-index',
          KeyConditionExpression: 'area = :area',
          ExpressionAttributeValues: {
            ':area': area,
          },
        });
      }
      if (items.length > 0) return items;
    } catch (error) {
      if (!isMissingIndexError(error)) throw error;
    }

    // Fallback: scan with case-insensitive area match
    const all = await this.scanItems();
    const areaLower = area.toLowerCase();
    return all.filter((item) => {
      const matchesArea = (item.area || '').toLowerCase().includes(areaLower);
      const matchesPrice = maxPrice !== undefined ? item.pricePerKwh <= maxPrice : true;
      return matchesArea && matchesPrice;
    });
  }

  async findByCity(city: string): Promise<SolarListing[]> {
    try {
      const items = await this.queryItems({
        IndexName: 'city-index',
        KeyConditionExpression: 'city = :city',
        ExpressionAttributeValues: {
          ':city': city,
        },
      });
      if (items.length > 0) return items;
    } catch (error) {
      if (!isMissingIndexError(error)) throw error;
    }

    // Fallback: scan with case-insensitive city match
    const all = await this.scanItems();
    const cityLower = city.toLowerCase();
    return all.filter((item) => (item.city || '').toLowerCase() === cityLower);
  }

  async listActive(limit = 50): Promise<SolarListing[]> {
    try {
      const activePromise = this.queryItems({
        IndexName: 'status-index',
        KeyConditionExpression: '#status = :status',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
        ExpressionAttributeValues: {
          ':status': 'ACTIVE',
        },
        Limit: limit,
      });

      const availablePromise = this.queryItems({
        IndexName: 'status-index',
        KeyConditionExpression: '#status = :status',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
        ExpressionAttributeValues: {
          ':status': 'AVAILABLE',
        },
        Limit: limit,
      });

      const [activeItems, availableItems] = await Promise.all([activePromise, availablePromise]);
      const combined = [...activeItems, ...availableItems];

      if (combined.length > 0) {
        const seen = new Set<string>();
        const unique: SolarListing[] = [];
        for (const item of combined) {
          if (!seen.has(item.listingId)) {
            seen.add(item.listingId);
            unique.push(item);
          }
        }
        return unique.slice(0, limit);
      }

      const scanned = await this.scanItems({ Limit: limit });
      return scanned
        .filter((item) => {
          const s = (item.status || '').toUpperCase();
          return s === 'ACTIVE' || s === 'AVAILABLE' || !item.status;
        })
        .slice(0, limit);
    } catch (error) {
      if (!isMissingIndexError(error)) throw error;
      const scanned = await this.scanItems({ Limit: limit });
      return scanned
        .filter((item) => {
          const s = (item.status || '').toUpperCase();
          return s === 'ACTIVE' || s === 'AVAILABLE' || !item.status;
        })
        .slice(0, limit);
    }
  }

  async update(listingId: string, data: Partial<SolarListing>): Promise<SolarListing | null> {
    const updateExpressions: string[] = ['#updatedAt = :updatedAt'];
    const expressionAttributeNames: Record<string, string> = {
      '#updatedAt': 'updatedAt',
    };
    const expressionAttributeValues: Record<string, any> = {
      ':updatedAt': new Date().toISOString(),
    };

    const allowedFields: (keyof SolarListing)[] = [
      'title',
      'description',
      'address',
      'area',
      'city',
      'latitude',
      'longitude',
      'systemType',
      'capacityKw',
      'pricePerKwh',
      'monthlyPrice',
      'features',
      'photos',
      'cancellationPolicy',
      'status',
    ];

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        const placeholder = `:${field}`;
        const nameKey = `#${field}`;
        updateExpressions.push(`${nameKey} = ${placeholder}`);
        expressionAttributeNames[nameKey] = field as string;
        expressionAttributeValues[placeholder] = data[field];
      }
    }

    return this.updateItem(
      { listingId },
      `SET ${updateExpressions.join(', ')}`,
      expressionAttributeNames,
      expressionAttributeValues
    );
  }

  async delete(listingId: string): Promise<void> {
    return this.deleteItem({ listingId });
  }

  async updateStatus(listingId: string, status: ListingStatus): Promise<SolarListing | null> {
    return this.update(listingId, { status });
  }

  async updateRating(listingId: string, rating: number, reviewCount: number): Promise<void> {
    await this.updateItem(
      { listingId },
      'SET #rating = :rating, #reviewCount = :reviewCount, #updatedAt = :updatedAt',
      {
        '#rating': 'rating',
        '#reviewCount': 'reviewCount',
        '#updatedAt': 'updatedAt',
      },
      {
        ':rating': rating,
        ':reviewCount': reviewCount,
        ':updatedAt': new Date().toISOString(),
      }
    );
  }

  async listAll(limit = 100): Promise<SolarListing[]> {
    return this.scanItems({ Limit: limit });
  }
}

export const solarRepository = new SolarRepository();
