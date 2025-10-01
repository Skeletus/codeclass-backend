import { OnModuleInit } from '@nestjs/common';
import { WebSocketGateway, OnGatewayConnection, SubscribeMessage, MessageBody, ConnectedSocket } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { PrismaService } from '../common/prisma.service';
import * as jwt from 'jsonwebtoken';
import { ConfigService } from '@nestjs/config';

@WebSocketGateway({ namespace: '/collab', cors: { origin: true, credentials: true }})
export class CollabGateway implements OnGatewayConnection, OnModuleInit {
  constructor(private prisma: PrismaService, private cfg: ConfigService) {}
  onModuleInit() {}

  async handleConnection(client: Socket) {
    try {
      // 1) Lee token desde auth o header y quita "Bearer "
      let raw = (client.handshake.auth?.token as string)
        || (client.handshake.headers.authorization as string)
        || '';
      if (raw?.startsWith('Bearer ')) raw = raw.slice(7);

      if (!raw) {
        client.emit('error', { reason: 'NO_TOKEN' });
        return client.disconnect();
      }

      const payload: any = jwt.verify(raw, this.cfg.get<string>('JWT_SECRET')!);
      (client as any).user = payload;

      // 2) sessionId obligatorio
      const sessionId = client.handshake.query.sessionId as string;
      if (!sessionId) {
        client.emit('error', { reason: 'NO_SESSION' });
        return client.disconnect();
      }

      // 3) Debe ser miembro
      const mem = await this.prisma.sessionMember.findUnique({
        where: { userId_sessionId: { userId: payload.sub, sessionId } },
      });
      if (!mem) {
        client.emit('error', { reason: 'NOT_MEMBER' });
        return client.disconnect();
      }

      // 4) Únete a la sala y confirma
      client.join(`session:${sessionId}`);

      // (Opcional) enviar estado actual del documento al conectar
      const doc = await this.prisma.codeDocument.findFirst({
        where: { sessionId },
        orderBy: { updatedAt: 'desc' },
      });
      if (doc?.content) {
        client.emit('doc:patch', { content: doc.content });
      }

      client.emit('ready', { sessionId });
    } catch (e) {
      client.emit('error', { reason: 'AUTH_FAIL' });
      client.disconnect();
    }
  }

  @SubscribeMessage('doc:update')
  async onDocUpdate(@MessageBody() data: { sessionId: string; content: string }, @ConnectedSocket() client: Socket) {
    const room = `session:${data.sessionId}`;
    client.to(room).emit('doc:patch', { content: data.content });
    await this.prisma.codeDocument.updateMany({ where: { sessionId: data.sessionId }, data: { content: data.content }});
  }

  @SubscribeMessage('cursor:update')
  onCursor(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    client.to(`session:${data.sessionId}`).emit('cursor:remote', data);
  }

  @SubscribeMessage('chat:message')
  onChat(@MessageBody() data: { sessionId: string; text: string }, @ConnectedSocket() client: Socket) {
    client.to(`session:${data.sessionId}`).emit('chat:message', data);
  }
}
