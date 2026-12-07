import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UniqueConstraintError } from 'sequelize';
import { isStillReferenced } from '../common/foreign-key.js';
import { VenueFilterDto } from './dto/venue-filter.dto.js';
import { VenueDto } from './dto/venue.dto.js';
import { VenueRecord, VenuesRepository } from './venues.repository.js';

/**
 * @param error what the repository threw
 * @param venue the input that was sent
 * @returns a clear CONFLICT error for a duplicate name in the city, otherwise the error unchanged
 *   (the "capacity below an event" rule comes from the database trigger as a BAD_REQUEST)
 */
const toConflict = (error: unknown, venue: VenueDto) =>
  error instanceof UniqueConstraintError
    ? new ConflictException(
        `A venue named "${venue.name}" already exists in ${venue.city}`,
      )
    : error;

/**
 * Business rules for venues.
 */
@Injectable()
export class VenuesService {
  /**
   * Creates the VenuesService; Nest provides the dependencies.
   * @param venuesRepository the VenuesRepository (injected by Nest)
   */
  constructor(private readonly venuesRepository: VenuesRepository) {}

  /**
   * @param filter optional search and city
   * @returns the venues sorted by city then name
   */
  findAll(filter?: VenueFilterDto | null): Promise<VenueRecord[]> {
    return this.venuesRepository.findAll({
      search: filter?.search ?? null,
      city: filter?.city ?? null,
    });
  }

  /**
   * @returns every city that has a venue, sorted
   */
  findCities(): Promise<string[]> {
    return this.venuesRepository.findCities();
  }

  /**
   * @param id the venue id
   * @returns the venue
   * @throws NotFoundException when it doesn't exist
   */
  async findOne(id: number): Promise<VenueRecord> {
    const venue = await this.venuesRepository.findById(id);
    if (!venue) throw new NotFoundException('Venue not found');
    return venue;
  }

  /**
   * @param venue name, address, city, maxCapacity
   * @returns the new venue
   * @throws ConflictException when the name is taken in that city
   */
  async create(venue: VenueDto): Promise<VenueRecord> {
    try {
      return await this.venuesRepository.create(venue);
    } catch (error) {
      throw toConflict(error, venue);
    }
  }

  /**
   * @param id the venue id
   * @param venue name, address, city, maxCapacity
   * @returns the updated venue
   * @throws NotFoundException / ConflictException (name taken) /
   *   BAD_REQUEST from the database when max capacity is below a planned event
   */
  async update(id: number, venue: VenueDto): Promise<VenueRecord> {
    let updated: VenueRecord | undefined;
    try {
      updated = await this.venuesRepository.update(id, venue);
    } catch (error) {
      throw toConflict(error, venue);
    }
    if (!updated) throw new NotFoundException('Venue not found');
    return updated;
  }

  /**
   * @param id the venue id
   * @throws NotFoundException / ConflictException when events use it
   */
  async remove(id: number): Promise<void> {
    let deleted: boolean;
    try {
      deleted = await this.venuesRepository.remove(id);
    } catch (error) {
      if (isStillReferenced(error)) {
        throw new ConflictException(
          'This venue is used by events and cannot be deleted',
        );
      }
      throw error;
    }
    if (!deleted) throw new NotFoundException('Venue not found');
  }
}
