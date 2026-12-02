import { solarService } from '../src/services/solarService';
import { solarRepository } from '../src/repositories/solarRepository';
import { SolarListing, CreateListingInput } from '../src/models/SolarListing';
import { NotFoundError, ForbiddenError, ValidationError } from '../src/utils/errors';

jest.mock('../src/repositories/solarRepository');

const mockRepo = solarRepository as jest.Mocked<typeof solarRepository>;

const listing: SolarListing = {
  listingId: 'listing_1',
  providerId: 'provider_1',
  title: 'Rooftop Solar Array',
  description: 'A solar energy share listing',
  address: '12 Main St',
  area: 'Indiranagar',
  city: 'Bengaluru',
  latitude: 12.97,
  longitude: 77.64,
  systemType: 'ROOFTOP',
  capacityKw: 5,
  pricePerKwh: 6.5,
  features: ['netMetering'],
  photos: [],
  cancellationPolicy: 'MODERATE',
  rating: 4.2,
  reviewCount: 3,
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const createInput: CreateListingInput = {
  title: 'New Solar Listing',
  description: 'A brand new solar listing',
  address: '99 New Road',
  area: 'HSR Layout',
  city: 'Bengaluru',
  latitude: 12.91,
  longitude: 77.64,
  systemType: 'GROUND_MOUNT',
  capacityKw: 10,
  pricePerKwh: 5.5,
  features: ['batteryStorage'],
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SolarService.createListing', () => {
  it('creates a listing owned by the provider', async () => {
    mockRepo.create.mockImplementation(async (l) => l);

    const result = await solarService.createListing('provider_1', createInput);

    expect(result.providerId).toBe('provider_1');
    expect(result.listingId).toMatch(/^listing_/);
    expect(result.status).toBe('ACTIVE');
    expect(result.systemType).toBe('GROUND_MOUNT');
    expect(result.capacityKw).toBe(10);
    expect(result.pricePerKwh).toBe(5.5);
    expect(result.rating).toBe(0);
    expect(result.reviewCount).toBe(0);
    expect(mockRepo.create).toHaveBeenCalledTimes(1);
  });

  it('defaults cancellation policy to MODERATE', async () => {
    mockRepo.create.mockImplementation(async (l) => l);
    const result = await solarService.createListing('provider_1', createInput);
    expect(result.cancellationPolicy).toBe('MODERATE');
  });
});

describe('SolarService.getListingById', () => {
  it('returns an active listing', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    const result = await solarService.getListingById('listing_1');
    expect(result.listingId).toBe('listing_1');
    expect(result.providerId).toBe('provider_1');
  });

  it('throws NotFoundError when missing or deleted', async () => {
    mockRepo.findById.mockResolvedValue(null);
    await expect(solarService.getListingById('nope')).rejects.toBeInstanceOf(NotFoundError);

    mockRepo.findById.mockResolvedValue({ ...listing, status: 'DELETED' });
    await expect(solarService.getListingById('listing_1')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('normalizes malformed array fields', async () => {
    mockRepo.findById.mockResolvedValue({
      ...listing,
      features: { netMetering: true } as any,
      photos: 'not-an-array' as any,
    });
    const result = await solarService.getListingById('listing_1');
    expect(Array.isArray(result.features)).toBe(true);
    expect(Array.isArray(result.photos)).toBe(true);
  });
});

describe('SolarService.updateListing', () => {
  it('allows the owner provider to update', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    mockRepo.update.mockResolvedValue({ ...listing, title: 'Updated Title' });

    const result = await solarService.updateListing('listing_1', 'provider_1', 'PROVIDER', { title: 'Updated Title' });
    expect(result.title).toBe('Updated Title');
    expect(mockRepo.update).toHaveBeenCalledWith('listing_1', { title: 'Updated Title' });
  });

  it('allows admin to update any listing', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    mockRepo.update.mockResolvedValue({ ...listing, capacityKw: 8 });

    const result = await solarService.updateListing('listing_1', 'admin_1', 'ADMIN', { capacityKw: 8 });
    expect(result.capacityKw).toBe(8);
  });

  it('rejects update by non-owner provider', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    await expect(
      solarService.updateListing('listing_1', 'provider_2', 'PROVIDER', { title: 'Hacked' })
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });
});

describe('SolarService.deleteListing', () => {
  it('soft-deletes own listing', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    mockRepo.updateStatus.mockResolvedValue({ ...listing, status: 'DELETED' });

    await solarService.deleteListing('listing_1', 'provider_1', 'PROVIDER');
    expect(mockRepo.updateStatus).toHaveBeenCalledWith('listing_1', 'DELETED');
  });

  it('rejects delete by non-owner', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    await expect(
      solarService.deleteListing('listing_1', 'provider_2', 'PROVIDER')
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('SolarService.updateStatus', () => {
  it('allows provider to toggle ACTIVE/INACTIVE', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    mockRepo.updateStatus.mockResolvedValue({ ...listing, status: 'INACTIVE' });

    const result = await solarService.updateStatus('listing_1', 'provider_1', 'PROVIDER', 'INACTIVE');
    expect(result.status).toBe('INACTIVE');
  });

  it('forbids provider from suspending', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    await expect(
      solarService.updateStatus('listing_1', 'provider_1', 'PROVIDER', 'SUSPENDED')
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('allows admin to suspend', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    mockRepo.updateStatus.mockResolvedValue({ ...listing, status: 'SUSPENDED' });

    const result = await solarService.updateStatus('listing_1', 'admin_1', 'ADMIN', 'SUSPENDED');
    expect(result.status).toBe('SUSPENDED');
  });

  it('rejects DELETED via status endpoint', async () => {
    mockRepo.findById.mockResolvedValue(listing);
    await expect(
      solarService.updateStatus('listing_1', 'provider_1', 'PROVIDER', 'DELETED')
    ).rejects.toBeInstanceOf(ValidationError);
  });
});

describe('SolarService.getProviderListings / listActiveListings', () => {
  it('returns provider listings excluding deleted', async () => {
    mockRepo.findByProviderId.mockResolvedValue([
      listing,
      { ...listing, listingId: 'listing_2', status: 'DELETED' },
    ]);
    const result = await solarService.getProviderListings('provider_1');
    expect(result).toHaveLength(1);
    expect(result[0].listingId).toBe('listing_1');
  });

  it('lists active listings with pagination metadata', async () => {
    mockRepo.listActive.mockResolvedValue([listing]);
    const result = await solarService.listActiveListings(10);
    expect(result.items).toHaveLength(1);
    expect(result.pagination.limit).toBe(10);
    expect(result.pagination.nextToken).toBeNull();
  });
});
