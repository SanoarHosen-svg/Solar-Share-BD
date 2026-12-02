import { z } from 'zod';

export const createSolarListingSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(150),
  description: z.string().min(10, 'Description must be at least 10 characters').max(2000),
  address: z.string().min(5, 'Address must be at least 5 characters').max(300),
  area: z.string().min(2, 'Area must be at least 2 characters').max(100),
  city: z.string().min(2, 'City must be at least 2 characters').max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  systemType: z.enum(['ROOFTOP', 'GROUND_MOUNT', 'COMMUNITY']),
  capacityKw: z.number().positive('Capacity must be greater than 0').max(10000),
  pricePerKwh: z.number().min(0, 'Price per kWh cannot be negative'),
  monthlyPrice: z.number().min(0).optional(),
  features: z
    .array(
      z.enum([
        'batteryStorage',
        'netMetering',
        'evCharging',
        'remoteMonitoring',
        'installation',
        'maintenance',
        'gridExport',
      ])
    )
    .default([]),
  photos: z.array(z.string()).default([]),
  cancellationPolicy: z.enum(['FLEXIBLE', 'MODERATE', 'STRICT']).default('MODERATE'),
});

export const updateSolarListingSchema = z.object({
  title: z.string().min(3).max(150).optional(),
  description: z.string().min(10).max(2000).optional(),
  address: z.string().min(5).max(300).optional(),
  area: z.string().min(2).max(100).optional(),
  city: z.string().min(2).max(100).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  systemType: z.enum(['ROOFTOP', 'GROUND_MOUNT', 'COMMUNITY']).optional(),
  capacityKw: z.number().positive().max(10000).optional(),
  pricePerKwh: z.number().min(0).optional(),
  monthlyPrice: z.number().min(0).optional(),
  features: z
    .array(
      z.enum([
        'batteryStorage',
        'netMetering',
        'evCharging',
        'remoteMonitoring',
        'installation',
        'maintenance',
        'gridExport',
      ])
    )
    .optional(),
  photos: z.array(z.string()).optional(),
  cancellationPolicy: z.enum(['FLEXIBLE', 'MODERATE', 'STRICT']).optional(),
});

export const updateStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'AVAILABLE']),
});
