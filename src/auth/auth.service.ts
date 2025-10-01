import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  async register(dto: any) {
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email }});
    if (exists) throw new ConflictException('Email already registered');
    const hash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: { email: dto.email, name: dto.name, password: hash, role: dto.role },
      select: { id:true, email:true, name:true, role:true },
    });
    const token = await this.sign(user);
    return { user, token };
  }

  async login(dto: any) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email }});
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const ok = await bcrypt.compare(dto.password, user.password);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    const safe = { id:user.id, email:user.email, name:user.name, role:user.role };
    const token = await this.sign(safe);
    return { user: safe, token };
  }

  private async sign(user: any) {
    return this.jwt.signAsync({ sub: user.id, email: user.email, role: user.role });
  }
}
