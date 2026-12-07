import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { trimToNull } from '../../common/transforms.js';

/**
 * GraphQL input `CategoryFilterInput`. Every field is optional.
 */
@InputType('CategoryFilterInput', {
  description: 'Filters of the category list',
})
export class CategoryFilterDto {
  @Field(() => String, {
    nullable: true,
    description: 'Part of the name, ignoring case',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Search must be text' })
  @MaxLength(100, { message: 'Search must be at most 100 characters' })
  search?: string | null;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Also list hidden categories (default false)',
  })
  @IsOptional()
  @IsBoolean({ message: 'includeInactive must be true or false' })
  includeInactive?: boolean | null;
}
