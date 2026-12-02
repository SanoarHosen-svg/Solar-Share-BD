/**
 * SolarListing model — corresponds to solarshare-solar table.
 * A provider's solar energy share offering that customers subscribe to monthly.
 */

export type SystemType = 'ROOFTOP' | 'GROUND_MOUNT' | 'COMMUNITY';
export type SolarFeature =
  | 'batteryStorage'
  | 'netMetering'
  | 'evCharging'
  | 'remoteMonitoring'
  | 'installation'
  | 'maintenance'
  | 'gridExport';
export type CancellationPolicy = 'FLEXIBLE' | 'MODERATE' | 'STRICT';
export type ListingStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'DELETED' | 'AVAILABLE';

export interface SolarListing {
  listingId: string;
  providerId: string;
  title: string;
  description: string;
  address: string;
  area: string;
  city: string;
  latitude: number;
  longitude: number;
  systemType: SystemType;
  capacityKw: number;
  pricePerKwh: number;
  monthlyPrice?: number;
  features: SolarFeature[];
  photos: string[];
  cancellationPolicy: CancellationPolicy;
  rating: number;
  reviewCount: number;
  status: ListingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateListingInput {
  title: string;
  description: string;
  address: string;
  area: string;
  city: string;
  latitude: number;
  longitude: number;
  systemType: SystemType;
  capacityKw: number;
  pricePerKwh: number;
  monthlyPrice?: number;
  features?: SolarFeature[];
  photos?: string[];
  cancellationPolicy?: CancellationPolicy;
}

export interface UpdateListingInput {
  title?: string;
  description?: string;
  address?: string;
  area?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  systemType?: SystemType;
  capacityKw?: number;
  pricePerKwh?: number;
  monthlyPrice?: number;
  features?: SolarFeature[];
  photos?: string[];
  cancellationPolicy?: CancellationPolicy;
}

export interface ListingSearchParams {
  area?: string;
  city?: string;
  lat?: number;
  lng?: number;
  radius?: number;
  minPrice?: number;
  maxPrice?: number;
  systemType?: SystemType;
  minCapacityKw?: number;
  maxCapacityKw?: number;
  features?: SolarFeature[];
  rating?: number;
  sortBy?: 'price' | 'rating' | 'distance';
  limit?: number;
  nextToken?: string;
}
