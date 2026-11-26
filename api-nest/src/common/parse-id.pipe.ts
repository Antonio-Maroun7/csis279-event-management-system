import { Injectable, NotFoundException, PipeTransform } from '@nestjs/common';

const MAX_SERIAL = 2147483647;

/**
 * Validates an id from the URL (REST) or from the arguments (GraphQL).
 * Ids that can't exist in a SERIAL column ("abc", -1, 1.5, too big) are a 404,
 * instead of reaching PostgreSQL and failing there.
 */
@Injectable()
export class ParseIdPipe implements PipeTransform<string | number, number> {
  /**
   * @param value the raw id, e.g. "12" from /api/events/12
   * @returns the id as a number
   * @throws NotFoundException when the value is not a positive integer in SERIAL range
   */
  transform(value: string | number): number {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0 || id > MAX_SERIAL) {
      throw new NotFoundException('Not found');
    }
    return id;
  }
}
