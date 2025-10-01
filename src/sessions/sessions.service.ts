import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';

@Injectable()
export class SessionsService {
  constructor(private prisma: PrismaService) {}

  async create(ownerId: string, title: string) {
    const session = await this.prisma.session.create({
      data: { title, ownerId, documents: { create: { filename: 'main.cpp', language: 'cpp', content: defaultCpp } } },
      include: { documents: true },
    });
    await this.prisma.sessionMember.create({ data: { userId: ownerId, sessionId: session.id, roleInSession: 'EDITOR' }});
    return session;
  }

  async join(userId: string, sessionId: string) {
    const s = await this.prisma.session.findUnique({ where: { id: sessionId }});
    if (!s || !s.isOpen) throw new NotFoundException('Session not available');
    await this.prisma.sessionMember.upsert({
      where: { userId_sessionId: { userId, sessionId }},
      create: { userId, sessionId, roleInSession: 'EDITOR' },
      update: {},
    });
    return { ok: true };
  }

  async getDoc(userId: string, sessionId: string) {
    const mem = await this.prisma.sessionMember.findUnique({ where: { userId_sessionId: { userId, sessionId }}});
    if (!mem) throw new ForbiddenException();
    return this.prisma.codeDocument.findFirst({ where: { sessionId }, orderBy: { updatedAt: 'desc' }});
  }

  async saveDoc(userId: string, sessionId: string, content: string) {
    const mem = await this.prisma.sessionMember.findUnique({ where: { userId_sessionId: { userId, sessionId }}});
    if (!mem) throw new ForbiddenException();
    const doc = await this.prisma.codeDocument.findFirst({ where: { sessionId }, orderBy: { updatedAt: 'desc' }});
    return this.prisma.codeDocument.update({ where: { id: doc!.id }, data: { content }});
  }
}

const defaultCpp = `#include <bits/stdc++.h>
using namespace std;
int main(){ cout << "Hello CodeClass!\\n"; return 0; }`;
