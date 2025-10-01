import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from 'socket.io-redis';
import createClient from 'ioredis';

export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor: ReturnType<typeof createAdapter>;
  async connectToRedis(redisUrl: string) {
    const pubClient = new createClient(redisUrl);
    const subClient = pubClient.duplicate();
    this.adapterConstructor = createAdapter({ pubClient, subClient });
  }
  createIOServer(port: number, options?: any) {
    const server = super.createIOServer(port, { ...options, cors: { origin: true, credentials: true }});
    if (this.adapterConstructor) server.adapter(this.adapterConstructor);
    return server;
  }
}
