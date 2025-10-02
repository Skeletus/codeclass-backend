import { Controller, Get, Param, Query, Req, UseGuards, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CollabGateway } from '../collab/collab.gateway';

@UseGuards(JwtAuthGuard)
@Controller('sessions/:sessionId/participants')
export class ParticipantsController {
  constructor(
    private prisma: PrismaService,
    private collab: CollabGateway, // para presencia (opcional)
  ) {}

  @Get()
  async list(
    @Req() req: any,
    @Param('sessionId') sessionId: string,
    @Query('presence') presence?: string,
  ) {
    // 1) Verifica que la sesión exista
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        owner: { select: { id: true, name: true, email: true } },
        members: {
          select: {
            user: { select: { id: true, name: true, email: true, role: true } },
          },
        },
      },
    });
    if (!session) throw new NotFoundException('Session not found');

    // 2) El solicitante debe ser miembro (o el owner)
    const isOwner = session.owner.id === req.user.sub;
    let isMember = false;
    if (!isOwner) {
      const mem = await this.prisma.sessionMember.findUnique({
        where: { userId_sessionId: { userId: req.user.sub, sessionId } },
        select: { userId: true },
      });
      isMember = !!mem;
    }
    if (!isOwner && !isMember) throw new ForbiddenException('Not member of session');

    // 3) Arma respuesta: teacher + students
    const teacher = {
      id: session.owner.id,
      name: session.owner.name,
      email: session.owner.email,
    };

    // Filtra al owner por si apareciera como miembro (normalmente no)
    const students = session.members
      .map((m) => m.user)
      .filter((u) => u.id !== session.owner.id)
      .filter((u) => u.role === 'STUDENT')
      .map((u) => ({ id: u.id, name: u.name, email: u.email }));

    const counts = {
      total: 1 + students.length,
      students: students.length,
    };

    const res: any = { teacher, students, counts };

    // 4) Presencia online (opcional ?presence=1)
    if (presence === '1') {
      const onlineIds = this.collab.getOnlineUserIds(sessionId);
      res.presence = { onlineIds };
    }

    return res;
  }
}
