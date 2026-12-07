import { Field, InputType } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { trim, trimToNull } from '../../common/transforms.js';

/**
 * GraphQL input `CategoryInput`, used by createCategory and updateCategory.
 * The limits match the database (varchar(100), CHECK on description).
 */
@InputType('CategoryInput', { description: 'The values of a category' })
export class CategoryDto {
  @Field({
    description: 'Category name (unique, case ignored, at most 100 characters)',
  })
  @Transform(trim)
  @IsString({ message: 'Name is required' })
  @IsNotEmpty({ message: 'Name is required' })
  @MaxLength(100, { message: 'Name must be at most 100 characters' })
  name: string;

  @Field(() => String, {
    description:
      'What kind of events belong here (optional, at most 500 characters)',
    nullable: true,
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString({ message: 'Description must be text' })
  @MaxLength(500, { message: 'Description must be at most 500 characters' })
  description?: string | null;

  @Field({
    nullable: true,
    description: 'false hides it from new events (defaults to true)',
  })
  @IsOptional()
  @IsBoolean({ message: 'isActive must be true or false' })
  isActive?: boolean;
}
