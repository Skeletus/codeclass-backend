import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AskQuestionDto } from './dto/ask-question.dto';
import { AnswerQuestionDto } from './dto/answer-question.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { CollabGateway } from '../collab/collab.gateway';

@Injectable()
export class QuestionsService {
  constructor(
    private prisma: PrismaService,
    private collab: CollabGateway, // lo usamos para emitir eventos al room
  ) {}

  /** Verifica que el usuario sea miembro de la sesión */
  private async ensureMember(userId: string, sessionId: string) {
    const mem = await this.prisma.sessionMember.findUnique({
      where: { userId_sessionId: { userId, sessionId } },
    });
    if (!mem) throw new ForbiddenException('Not member of session');
  }

  async ask(userId: string, sessionId: string, dto: AskQuestionDto) {
    await this.ensureMember(userId, sessionId);

    const q = await this.prisma.question.create({
      data: {
        sessionId,
        authorId: userId,
        title: dto.title,
        body: dto.body,
      },
      include: { author: true },
    });

    // Notifica a todos en la sesión
    this.collab.emitToSession(sessionId, 'q:new', {
      id: q.id,
      title: q.title,
      body: q.body,
      status: q.status,
      author: { id: q.authorId, name: q.author.name },
      createdAt: q.createdAt,
    });

    return q;
  }

  async list(userId: string, sessionId: string, status?: 'OPEN' | 'ANSWERED') {
    await this.ensureMember(userId, sessionId);

    return this.prisma.question.findMany({
      where: { sessionId, ...(status ? { status } : {}) },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        title: true,
        body: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        author: { select: { id: true, name: true } },
        answerText: true,
        answeredAt: true,
        answeredBy: { select: { id: true, name: true } },
      },
    });
  }

  private ensureTeacher(role?: string) {
    if (role !== 'TEACHER') throw new ForbiddenException('Only teacher');
  }

  async answer(userId: string, userRole: string, questionId: string, dto: AnswerQuestionDto) {
    this.ensureTeacher(userRole);

    const q = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!q) throw new NotFoundException('Question not found');

    await this.ensureMember(userId, q.sessionId);

    const upd = await this.prisma.question.update({
      where: { id: q.id },
      data: {
        answerText: dto.answer,
        answeredById: userId,
        answeredAt: new Date(),
        status: 'ANSWERED',
      },
    });

    this.collab.emitToSession(q.sessionId, 'q:answered', {
      id: upd.id,
      answerText: upd.answerText,
      answeredAt: upd.answeredAt,
      status: upd.status,
      answeredById: userId,
    });

    return upd;
  }

  async updateStatus(userId: string, userRole: string, questionId: string, dto: UpdateStatusDto) {
    this.ensureTeacher(userRole);

    const q = await this.prisma.question.findUnique({ where: { id: questionId } });
    if (!q) throw new NotFoundException('Question not found');

    await this.ensureMember(userId, q.sessionId);

    const upd = await this.prisma.question.update({
      where: { id: q.id },
      data: {
        status: dto.status,
        ...(dto.status === 'OPEN'
          ? { answerText: null, answeredAt: null, answeredById: null }
          : {}),
      },
    });

    this.collab.emitToSession(q.sessionId, 'q:status', {
      id: upd.id,
      status: upd.status,
    });

    return upd;
  }
}
