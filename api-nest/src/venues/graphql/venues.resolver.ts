import { Args, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Public } from '../../auth/public.decorator.js';
import { ParseIdPipe } from '../../common/parse-id.pipe.js';
import { RequirePermissions } from '../../permissions/require-permissions.decorator.js';
import { VenueFilterDto } from '../dto/venue-filter.dto.js';
import { VenueDto } from '../dto/venue.dto.js';
import { VenueRecord } from '../venues.repository.js';
import { VenuesService } from '../venues.service.js';
import { VenueType } from './venue.type.js';

/**
 * GraphQL operations for venues.
 * Reading is public (event pages show the venue); changing them needs the
 * venues:* permissions (admin), like the midterm.
 */
@Resolver(() => VenueType)
export class VenuesResolver {
  /**
   * Creates the VenuesResolver; Nest provides the dependencies.
   * @param venuesService the VenuesService (injected by Nest)
   */
  constructor(private readonly venuesService: VenuesService) {}

  /**
   * @param filter optional search and city
   * @returns the venues sorted by city then name
   */
  @Public()
  @Query(() => [VenueType], { description: 'Venues sorted by city, then name' })
  venues(
    @Args('filter', { type: () => VenueFilterDto, nullable: true })
    filter?: VenueFilterDto,
  ): Promise<VenueRecord[]> {
    return this.venuesService.findAll(filter);
  }

  /**
   * @returns every city that has a venue (for the city filter)
   */
  @Public()
  @Query(() => [String], { description: 'Every city that has a venue, sorted' })
  venueCities(): Promise<string[]> {
    return this.venuesService.findCities();
  }

  /**
   * @param id the venue id
   * @returns the venue
   */
  @Public()
  @Query(() => VenueType, { description: 'One venue' })
  venue(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<VenueRecord> {
    return this.venuesService.findOne(id);
  }

  /**
   * @param input name, address, city, maxCapacity
   * @returns the new venue – needs venues:create
   */
  @Mutation(() => VenueType, {
    description:
      'Create a venue (venues:create). CONFLICT when the same name exists in the city',
  })
  @RequirePermissions('venues:create')
  createVenue(@Args('input') input: VenueDto): Promise<VenueRecord> {
    return this.venuesService.create(input);
  }

  /**
   * @param id the venue id
   * @param input name, address, city, maxCapacity
   * @returns the updated venue – needs venues:update
   */
  @Mutation(() => VenueType, {
    description:
      'Change a venue (venues:update). Its capacity cannot go below an event planned there',
  })
  @RequirePermissions('venues:update')
  updateVenue(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
    @Args('input') input: VenueDto,
  ): Promise<VenueRecord> {
    return this.venuesService.update(id, input);
  }

  /**
   * @param id the venue id
   * @returns true – needs venues:delete
   */
  @Mutation(() => Boolean, {
    description: 'Delete a venue (venues:delete). CONFLICT while events use it',
  })
  @RequirePermissions('venues:delete')
  async deleteVenue(
    @Args('id', { type: () => Int }, ParseIdPipe) id: number,
  ): Promise<boolean> {
    await this.venuesService.remove(id);
    return true;
  }
}
