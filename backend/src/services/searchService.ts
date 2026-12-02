import { solarRepository } from '../repositories/solarRepository';
import { SolarListing, SolarFeature, SystemType } from '../models/SolarListing';
import { SearchSolarParams } from '../validators/searchValidator';
import { calculateHaversineDistance } from '../utils/geo';

export interface SearchListingItem {
  listingId: string;
  title: string;
  address: string;
  area: string;
  city: string;
  latitude: number;
  longitude: number;
  systemType: string;
  capacityKw: number;
  pricePerKwh: number;
  monthlyPrice?: number;
  features: SolarFeature[];
  rating: number;
  reviewCount: number;
  photos: string[];
  distance?: number;
}

export interface SearchResult {
  items: SearchListingItem[];
  pagination: {
    count: number;
    limit: number;
    nextToken: string | null;
  };
}

export class SearchService {
  /**
   * Search solar energy share listings with comprehensive filtering and geo-distance calculations.
   */
  async search(params: SearchSolarParams): Promise<SearchResult> {
    let candidates: SolarListing[] = [];

    // GSI Query selection
    if (params.providerId) {
      candidates = await solarRepository.findByProviderId(params.providerId);
    } else if (params.area) {
      candidates = await solarRepository.findByArea(params.area, params.maxPrice);
    } else if (params.city) {
      candidates = await solarRepository.findByCity(params.city);
    } else {
      candidates = await solarRepository.listActive(100);
    }

    // Filter in-memory for secondary attributes & complex combinations
    let filtered = candidates.filter((item) => {
      const s = (item.status || '').toUpperCase();
      const hasCoordinates = Number.isFinite(item.latitude) && Number.isFinite(item.longitude) &&
        item.latitude >= -90 && item.latitude <= 90 && item.longitude >= -180 && item.longitude <= 180;
      return hasCoordinates && (s === 'ACTIVE' || s === 'AVAILABLE' || !item.status);
    });

    if (params.area && !params.providerId) {
      const areaLower = params.area.toLowerCase();
      filtered = filtered.filter((item) => (item.area || '').toLowerCase().includes(areaLower));
    }

    if (params.city && !params.providerId) {
      const cityLower = params.city.toLowerCase();
      filtered = filtered.filter((item) => (item.city || '').toLowerCase() === cityLower);
    }

    if (params.minPrice !== undefined) {
      filtered = filtered.filter((item) => item.pricePerKwh >= params.minPrice!);
    }

    if (params.maxPrice !== undefined) {
      filtered = filtered.filter((item) => item.pricePerKwh <= params.maxPrice!);
    }

    if (params.systemType) {
      filtered = filtered.filter((item) => item.systemType === params.systemType);
    }

    if (params.minCapacityKw !== undefined) {
      filtered = filtered.filter((item) => (item.capacityKw || 0) >= params.minCapacityKw!);
    }

    if (params.maxCapacityKw !== undefined) {
      filtered = filtered.filter((item) => (item.capacityKw || 0) <= params.maxCapacityKw!);
    }

    if (params.rating !== undefined) {
      filtered = filtered.filter((item) => item.rating >= params.rating!);
    }

    if (params.features) {
      const requestedFeatures = params.features
        .split(',')
        .map((f) => f.trim().toLowerCase())
        .filter(Boolean);

      filtered = filtered.filter((item) => {
        const itemFeatures = Array.isArray(item.features)
          ? item.features.map((f) => String(f).toLowerCase())
          : (typeof item.features === 'object' && item.features
              ? Object.keys(item.features).map((f) => f.toLowerCase())
              : []);
        return requestedFeatures.every((req) => itemFeatures.includes(req));
      });
    }

    // Geo-distance calculation & radius filter
    const hasGeo = params.lat !== undefined && params.lng !== undefined;
    const radius = params.radius ?? 5;

    let itemsWithDistance: (SearchListingItem & { distance?: number })[] = filtered.map((listing) => {
      let distance: number | undefined;
      if (hasGeo) {
        distance = calculateHaversineDistance(
          params.lat!,
          params.lng!,
          typeof listing.latitude === 'number' ? listing.latitude : 0,
          typeof listing.longitude === 'number' ? listing.longitude : 0
        );
      }

      const listingFeatures = Array.isArray(listing.features)
        ? listing.features
        : (typeof listing.features === 'object' && listing.features
            ? (Object.keys(listing.features) as SolarFeature[])
            : []);

      return {
        listingId: listing.listingId,
        title: listing.title || 'Solar Energy Share',
        address: listing.address || '',
        area: listing.area || '',
        city: listing.city || '',
        latitude: typeof listing.latitude === 'number' ? listing.latitude : 0,
        longitude: typeof listing.longitude === 'number' ? listing.longitude : 0,
        systemType: listing.systemType || 'ROOFTOP',
        capacityKw: typeof listing.capacityKw === 'number' ? listing.capacityKw : 0,
        pricePerKwh: typeof listing.pricePerKwh === 'number' ? listing.pricePerKwh : 0,
        monthlyPrice: typeof listing.monthlyPrice === 'number' ? listing.monthlyPrice : undefined,
        features: listingFeatures,
        rating: typeof listing.rating === 'number' ? listing.rating : 0,
        reviewCount: typeof listing.reviewCount === 'number' ? listing.reviewCount : 0,
        photos: Array.isArray(listing.photos) ? listing.photos : [],
        ...(distance !== undefined ? { distance } : {}),
      };
    });

    if (hasGeo) {
      itemsWithDistance = itemsWithDistance.filter(
        (item) => item.distance !== undefined && item.distance <= radius
      );
    }

    // Sorting
    if (params.sortBy === 'price') {
      itemsWithDistance.sort((a, b) => a.pricePerKwh - b.pricePerKwh);
    } else if (params.sortBy === 'rating') {
      itemsWithDistance.sort((a, b) => b.rating - a.rating);
    } else if (params.sortBy === 'distance' && hasGeo) {
      itemsWithDistance.sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0));
    }

    // Pagination
    const limit = params.limit || 20;
    const paginatedItems = itemsWithDistance.slice(0, limit);

    return {
      items: paginatedItems,
      pagination: {
        count: paginatedItems.length,
        limit,
        nextToken: null,
      },
    };
  }
}

export const searchService = new SearchService();
