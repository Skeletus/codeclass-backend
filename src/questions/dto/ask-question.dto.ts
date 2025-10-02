import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class AskQuestionDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @IsString()
  @IsNotEmpty()
  body!: string;
}
