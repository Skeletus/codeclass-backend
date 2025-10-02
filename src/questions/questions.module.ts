import { Module } from '@nestjs/common';
import { QuestionsController } from './questions.controller';
import { QuestionsService } from './questions.service';
import { PrismaModule } from '../common/prisma.module';
import { CollabModule } from '../collab/collab.module';

@Module({
  imports: [PrismaModule, CollabModule],
  controllers: [QuestionsController],
  providers: [QuestionsService],
})
export class QuestionsModule {}
