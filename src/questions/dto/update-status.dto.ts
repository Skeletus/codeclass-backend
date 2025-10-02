import { IsEnum } from 'class-validator';

export enum QuestionStatusDto {
  OPEN = 'OPEN',
  ANSWERED = 'ANSWERED',
}

export class UpdateStatusDto {
  @IsEnum(QuestionStatusDto)
  status!: QuestionStatusDto;
}
