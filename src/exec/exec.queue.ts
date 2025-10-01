import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { RedisOptions } from 'ioredis';

@Injectable()
export class ExecQueue {
  public queue: Queue;
  constructor(cfg: ConfigService) {
    const connection: RedisOptions = { maxRetriesPerRequest: null, enableReadyCheck: false, host: '127.0.0.1', port: 6379 };
    const url = cfg.get<string>('REDIS_URL');
    if (url?.startsWith('redis://')) Object.assign(connection, { host: undefined, port: undefined, url });
    this.queue = new Queue('exec', { connection });
  }
}
