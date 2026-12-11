import type { FilterQuery } from 'mongoose';
import type { EventDoc } from '../models/Event';

export interface EventSearchCriteria {
  name?: string;
  venue?: string;
  category?: string;
  q?: string;
  from?: Date;
  to?: Date;
  minPriceCents?: number;
  maxPriceCents?: number;
  includePast: boolean;
  now: Date;
}

/** Prevents user input from being interpreted as a regular expression. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildEventSearchFilter(criteria: EventSearchCriteria): FilterQuery<EventDoc> {
  const filter: FilterQuery<EventDoc> = {};

  if (criteria.name) {
    filter.name = { $regex: escapeRegExp(criteria.name), $options: 'i' };
  }
  if (criteria.venue) {
    filter.venue = { $regex: escapeRegExp(criteria.venue), $options: 'i' };
  }
  if (criteria.category) {
    filter.category = criteria.category;
  }
  if (criteria.q) {
    const pattern = { $regex: escapeRegExp(criteria.q), $options: 'i' };
    filter.$or = [{ name: pattern }, { venue: pattern }];
  }

  const dateConditions: FilterQuery<EventDoc>[] = [];
  if (criteria.from) {
    dateConditions.push({ dateTime: { $gte: criteria.from } });
  }
  if (criteria.to) {
    dateConditions.push({ dateTime: { $lte: criteria.to } });
  }
  if (!criteria.includePast) {
    dateConditions.push({ dateTime: { $gt: criteria.now } });
  }
  if (dateConditions.length > 0) {
    filter.$and = dateConditions;
  }

  if (criteria.minPriceCents !== undefined || criteria.maxPriceCents !== undefined) {
    filter.ticketPriceCents = {
      ...(criteria.minPriceCents !== undefined ? { $gte: criteria.minPriceCents } : {}),
      ...(criteria.maxPriceCents !== undefined ? { $lte: criteria.maxPriceCents } : {}),
    };
  }

  return filter;
}

export const EVENT_SORT = { dateTime: 1, _id: 1 } as const;
