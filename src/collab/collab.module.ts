import { Module } from '@nestjs/common';
import { CollabGateway } from './collab.gateway';
import { PrismaModule } from '../common/prisma.module';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [PrismaModule, ConfigModule],
  providers: [CollabGateway],
  exports: [CollabGateway], // 👈 necesario para injectar en QuestionsService
})
export class CollabModule {}
