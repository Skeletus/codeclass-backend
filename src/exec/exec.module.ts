import { Module } from '@nestjs/common';
import { ExecController } from './exec.controller';
import { ExecService } from './exec.service';
import { ExecQueue } from './exec.queue';
import { ExecProcessor } from './exec.processor';
import { PrismaModule } from '../common/prisma.module';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [PrismaModule, ConfigModule],  // <—
  controllers: [ExecController],
  providers: [ExecService, ExecQueue, ExecProcessor],
})
export class ExecModule {}
