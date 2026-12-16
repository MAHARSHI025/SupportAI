import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { priorities, sources, statuses, type Status, type Values } from '@supportflow/contracts';
import { CreateDto, EmailDto } from '../identity/dto';
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const optional = () => ValidateIf((_, value) => value !== undefined);
const nullable = () => ValidateIf((_, value) => value !== null);

export class SettingsDto extends CreateDto {
  @IsInt() @Min(0) version!: number;
  @Matches(/^[A-Z]{2,8}$/) prefix!: string;
  @Matches(/^[a-z]{2}(-[A-Z]{2})?$/) language!: string;
  @IsArray()
  @ArrayMinSize(7)
  @ArrayMaxSize(7)
  @Matches(/^(?:([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d|closed)$/, { each: true })
  hours!: string[];
  @IsArray()
  @ArrayMaxSize(366)
  @ArrayUnique()
  @Matches(/^[1-9]\d{3}-\d\d-\d\d$/, { each: true })
  @IsDateString({ strict: true }, { each: true })
  holidays!: string[];
}
export class EntryDto {
  @optional() @IsUUID() id?: string;
  @IsInt() @Min(0) version!: number;
  @trim() @IsString() @Length(1, 60) name!: string;
  @IsBoolean() active!: boolean;
}
export class DepartmentDto extends EntryDto {
  @IsArray() @ArrayUnique() @ArrayMaxSize(500) @IsUUID('all', { each: true }) members!: string[];
}
export class FieldDto extends EntryDto {
  @IsIn(['ticket', 'customer']) target!: 'ticket' | 'customer';
  @IsIn(['number', 'date', 'text', 'boolean']) kind!: 'number' | 'date' | 'text' | 'boolean';
  @IsBoolean() required!: boolean;
}
export class CustomerDto extends EmailDto {
  @IsInt() @Min(0) version!: number;
  @trim() @IsString() @Length(1, 120) name!: string;
  @IsBoolean() active!: boolean;
  @trim() @Matches(/^(?:[+\d][\d ().-]{4,29})?$/) phone!: string;
  @Matches(/^(?:[A-Z]{2})?$/) country!: string;
  @trim() @IsString() @MaxLength(100) company!: string;
  @trim() @IsString() @MaxLength(5000) notes!: string;
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @Length(1, 40, { each: true })
  @Matches(/\S/, { each: true })
  tags!: string[];
  @IsObject() fields!: Values;
}
export class TicketDto {
  @IsInt() @Min(0) version!: number;
  @IsUUID() customerId!: string;
  @trim() @IsString() @Length(1, 200) subject!: string;
  @trim() @IsString() @Length(1, 10000) description!: string;
  @IsIn(priorities) priority!: (typeof priorities)[number];
  @IsIn(sources) source!: (typeof sources)[number];
  @IsIn(statuses) status!: Status;
  @nullable() @IsUUID() categoryId!: string | null;
  @nullable() @IsUUID() departmentId!: string | null;
  @nullable() @IsUUID() agentId!: string | null;
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @Length(1, 40, { each: true })
  @Matches(/\S/, { each: true })
  tags!: string[];
  @IsObject() fields!: Values;
  @trim() @IsString() @MaxLength(5000) note!: string;
}
export class PageDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @trim() @IsString() @MaxLength(120) q = '';
}
export class CustomersQuery extends PageDto {
  @IsIn(['all', 'active', 'archived']) state = 'all';
  @IsIn(['recent', 'name']) sort = 'recent';
}
export class TicketsQuery extends PageDto {
  @optional() @IsIn(statuses) status?: Status;
  @optional() @IsIn(priorities) priority?: string;
  @optional() @IsUUID() customerId?: string;
  @optional() @IsUUID() departmentId?: string;
  @optional() @IsUUID() categoryId?: string;
  @optional() @IsUUID() agentId?: string;
  @optional() @IsIn(['yes']) unassigned?: string;
}
