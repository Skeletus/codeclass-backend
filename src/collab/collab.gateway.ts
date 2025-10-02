import { OnModuleInit } from '@nestjs/common';
import {
  WebSocketGateway,
  OnGatewayConnection,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  WebSocketServer,
} from '@nestjs/websockets';
import { Socket, Server } from 'socket.io';
import { PrismaService } from '../common/prisma.service';
import * as jwt from 'jsonwebtoken';
import { ConfigService } from '@nestjs/config';

@WebSocketGateway({
  namespace: '/collab',
  cors: { origin: true, credentials: true },
})
export class CollabGateway implements OnGatewayConnection, OnModuleInit {
  constructor(private prisma: PrismaService, private cfg: ConfigService) {}
  onModuleInit() {}

  // 👇 Server de Socket.IO para poder emitir desde otros módulos/servicios
  @WebSocketServer() server: Server;

  // 👇 Helper público: emitir a todos los clientes de una sesión
  emitToSession(sessionId: string, event: string, payload: any) {
    this.server?.to?.(`session:${sessionId}`)?.emit(event, payload);
  }

  // NUEVO: obtener IDs de usuarios online en una sesión
  getOnlineUserIds(sessionId: string): string[] {
    try {
      const room = this.server?.sockets?.adapter?.rooms?.get(`session:${sessionId}`);
      if (!room || room.size === 0) return [];
      const ids = new Set<string>();
      for (const socketId of room) {
        const s: any = this.server.sockets.sockets.get(socketId);
        const userId = s?.user?.sub; // seteado en handleConnection
        if (userId) ids.add(userId);
      }
      return Array.from(ids);
    } catch {
      return [];
    }
  }

  async handleConnection(client: Socket) {
    try {
      // 1) Lee token desde auth o header y quita "Bearer "
      let raw =
        (client.handshake.auth?.token as string) ||
        ((client.handshake.headers.authorization as string) || '');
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
  async onDocUpdate(
    @MessageBody() data: { sessionId: string; content: string },
    @ConnectedSocket() client: Socket,
  ) {
    const room = `session:${data.sessionId}`;
    client.to(room).emit('doc:patch', { content: data.content });
    await this.prisma.codeDocument.updateMany({
      where: { sessionId: data.sessionId },
      data: { content: data.content },
    });
  }

  @SubscribeMessage('cursor:update')
  onCursor(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    client.to(`session:${data.sessionId}`).emit('cursor:remote', data);
  }

  @SubscribeMessage('chat:message')
  onChat(
    @MessageBody() data: { sessionId: string; text: string },
    @ConnectedSocket() client: Socket,
  ) {
    client.to(`session:${data.sessionId}`).emit('chat:message', data);
  }

  /**
   * Whiteboard: solo TEACHER puede emitir trazos/clear.
   * Todos los miembros conectados a `session:<id>` los reciben.
   */
  @SubscribeMessage('wb:stroke')
  onWbStroke(
    @MessageBody()
    data: {
      sessionId: string;
      // Un trazo: array de puntos [x,y] relativos al canvas lógico (sin DPR)
      points: Array<{ x: number; y: number }>;
      color?: string;
      width?: number;
    },
    @ConnectedSocket() client: Socket,
  ) {
    const user: any = (client as any).user;
    if (!user || user.role !== 'TEACHER') {
      return client.emit('error', { reason: 'WB_FORBIDDEN' });
    }
    if (!data?.sessionId || !Array.isArray(data?.points) || data.points.length < 2) return;

    client.to(`session:${data.sessionId}`).emit('wb:stroke', {
      points: data.points,
      color: data.color ?? '#111827', // zinc-900
      width: data.width ?? 2,
    });
  }

  @SubscribeMessage('wb:clear')
  onWbClear(
    @MessageBody() data: { sessionId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const user: any = (client as any).user;
    if (!user || user.role !== 'TEACHER') {
      return client.emit('error', { reason: 'WB_FORBIDDEN' });
    }
    if (!data?.sessionId) return;
    client.to(`session:${data.sessionId}`).emit('wb:clear', {});
  }
}
