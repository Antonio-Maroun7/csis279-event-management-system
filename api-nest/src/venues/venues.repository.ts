import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import {
  Op,
  QueryTypes,
  WhereOptions,
  col,
  fn,
  literal,
  where,
} from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { VenueDto } from './dto/venue.dto.js';
import { Venue } from './venue.model.js';

/** A venue as the API returns it. */
export interface VenueRecord {
  id: number;
  name: string;
  address: string;
  city: string;
  maxCapacity: number;
  eventCount: number;
  createdAt: Date;
  updatedAt: Date;
}

/** What the venues list can be filtered by. */
export interface VenueFilter {
  search: string | null;
  city: string | null;
}

// every venue comes with the number of events held there
const withEventCount = {
  attributes: {
    include: [
      [
        literal(
          '(SELECT count(*)::int FROM events WHERE events.venue_id = "Venue"."id")',
        ),
        'eventCount',
      ],
    ],
  } as never,
};

/**
 * @param venue the validated input
 * @returns the columns to write
 */
const toRow = (venue: VenueDto) => ({
  name: venue.name,
  address: venue.address,
  city: venue.city,
  maxCapacity: venue.maxCapacity,
});

/**
 * Database access for venues.
 */
@Injectable()
export class VenuesRepository {
  /**
   * Creates the VenuesRepository; Nest provides the dependencies.
   * @param venueModel the typeof Venue (injected by Nest)
   * @param sequelize the Sequelize (injected by Nest)
   */
  constructor(
    @InjectModel(Venue) private readonly venueModel: typeof Venue,
    private readonly sequelize: Sequelize,
  ) {}

  /**
   * @param filter search text and city
   * @returns the venues sorted by city then name, each with its event count
   */
  async findAll(filter: VenueFilter): Promise<VenueRecord[]> {
    const conditions: WhereOptions[] = [];
    if (filter.search) {
      // % and _ typed by the user are searched as text, not as wildcards
      const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
      conditions.push({
        [Op.or]: [
          { name: { [Op.iLike]: pattern } },
          { address: { [Op.iLike]: pattern } },
          { city: { [Op.iLike]: pattern } },
        ],
      });
    }
    if (filter.city) {
      conditions.push(
        where(fn('lower', col('city')), filter.city.toLowerCase()),
      );
    }

    const venues = await this.venueModel.findAll({
      ...withEventCount,
      where: { [Op.and]: conditions },
      order: [
        ['city', 'ASC'],
        ['name', 'ASC'],
      ],
    });
    return venues.map((venue) => venue.get({ plain: true }));
  }

  /**
   * For the city filter of the venues and events pages.
   * @returns every city once (ignoring case), sorted
   */
  async findCities(): Promise<string[]> {
    const rows = await this.sequelize.query<{ city: string }>(
      'SELECT min(city) AS city FROM public.venues GROUP BY lower(city) ORDER BY 1',
      { type: QueryTypes.SELECT },
    );
    return rows.map((row) => row.city);
  }

  /**
   * @param id the venue id
   * @returns the venue, or undefined
   */
  async findById(id: number): Promise<VenueRecord | undefined> {
    const venue = await this.venueModel.findOne({
      ...withEventCount,
      where: { id },
    });
    return venue?.get({ plain: true });
  }

  /**
   * For VenuesLoader: many venues in one query.
   * @param ids venue ids
   * @returns the venues found (in any order)
   */
  async findByIds(ids: number[]): Promise<VenueRecord[]> {
    const venues = await this.venueModel.findAll({
      ...withEventCount,
      where: { id: { [Op.in]: ids } },
    });
    return venues.map((venue) => venue.get({ plain: true }));
  }

  /**
   * @param venue the validated input (the database cleans the text)
   * @returns the new venue
   * @throws UniqueConstraintError when the name is taken in that city
   */
  async create(venue: VenueDto): Promise<VenueRecord> {
    const created = await this.venueModel.create(toRow(venue));
    return (await this.findById(created.id))!;
  }

  /**
   * @param id the venue id
   * @param venue the validated input
   * @returns the updated venue, or undefined when it doesn't exist
   * @throws UniqueConstraintError when the name is taken in that city
   * @throws DatabaseError (P0001) when max capacity is below a planned event's capacity
   */
  async update(id: number, venue: VenueDto): Promise<VenueRecord | undefined> {
    const [count] = await this.venueModel.update(toRow(venue), {
      where: { id },
    });
    return count ? this.findById(id) : undefined;
  }

  /**
   * @param id the venue id
   * @returns true when a row was deleted
   * @throws DatabaseError 23001 when events use it (fk_event_venue is RESTRICT, see isStillReferenced)
   */
  async remove(id: number): Promise<boolean> {
    return (await this.venueModel.destroy({ where: { id } })) > 0;
  }
}
