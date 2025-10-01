import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { SessionsService } from './sessions.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { JoinSessionDto } from './dto/join-session.dto';

@Controller('sessions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SessionsController {
  constructor(private sessions: SessionsService) {}

  @Post()
  @Roles('TEACHER')
  create(@Req() req: any, @Body() dto: CreateSessionDto) {
    return this.sessions.create(req.user.sub, dto.title);
  }

  @Post('join')
  @Roles('TEACHER','STUDENT')
  join(@Req() req: any, @Body() dto: JoinSessionDto) {
    return this.sessions.join(req.user.sub, dto.sessionId);
  }

  @Get(':id/doc')
  @Roles('TEACHER','STUDENT')
  getDoc(@Req() req: any, @Param('id') id: string) {
    return this.sessions.getDoc(req.user.sub, id);
  }
}
