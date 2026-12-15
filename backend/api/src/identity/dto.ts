import { Transform } from 'class-transformer';
import { IsString, Length, IsEmail, MaxLength, IsIn, IsTimeZone, Matches } from 'class-validator';
import type { Role } from '@supportflow/contracts';

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
export class EmailDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email!: string;
}
export class SignupDto extends EmailDto {
  @trim() @IsString() @Length(2, 80) name!: string;
}
export class LoginDto extends EmailDto {
  @IsString() @Length(1, 128) password!: string;
}
export class CompleteDto {
  @Matches(/^[a-f0-9]{64}$/) token!: string;
  @IsString() @Length(12, 128) @Matches(/\S/) password!: string;
}
export class CreateDto {
  @trim() @IsString() @Length(2, 80) name!: string;
  @IsTimeZone() timezone!: string;
}
export class RoleDto {
  @IsIn(['admin', 'manager', 'agent']) role!: Exclude<Role, 'owner'>;
}
export class InviteDto extends EmailDto {
  @IsIn(['admin', 'manager', 'agent']) role!: Exclude<Role, 'owner'>;
}
