import { IsEmail, IsEnum, IsString, MinLength } from 'class-validator';
export class RegisterDto {
  @IsEmail() email: string;
  @IsString() name: string;
  @MinLength(6) password: string;
  @IsEnum(['TEACHER','STUDENT'] as any) role: 'TEACHER'|'STUDENT';
}
