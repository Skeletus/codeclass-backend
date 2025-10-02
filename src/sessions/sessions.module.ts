import { Module } from '@nestjs/common';
import { PrismaModule } from '../common/prisma.module';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { CollabModule } from '../collab/collab.module';
import { ParticipantsController } from './participants.controller'; // 👈 nuevo

@Module({
  imports: [PrismaModule, CollabModule],
  controllers: [SessionsController, ParticipantsController], // 👈 añade aquí
  providers: [SessionsService],
  exports: [SessionsService],
})
export class SessionsModule {}
