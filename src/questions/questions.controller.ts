import { Controller, Get, Param, Post, Body, Query, Patch, UseGuards, Req } from '@nestjs/common';
import { QuestionsService } from './questions.service';
import { AskQuestionDto } from './dto/ask-question.dto';
import { AnswerQuestionDto } from './dto/answer-question.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller()
@UseGuards(JwtAuthGuard)
export class QuestionsController {
  constructor(private qs: QuestionsService) {}

  // (STUDENT/TEACHER) Crear pregunta
  @Post('sessions/:sessionId/questions')
  ask(@Req() req: any, @Param('sessionId') sessionId: string, @Body() dto: AskQuestionDto) {
    return this.qs.ask(req.user.sub, sessionId, dto);
  }

  // (Todos los miembros) Listar preguntas de la sesión
  @Get('sessions/:sessionId/questions')
  list(@Req() req: any, @Param('sessionId') sessionId: string, @Query('status') status?: 'OPEN'|'ANSWERED') {
    return this.qs.list(req.user.sub, sessionId, status);
  }

  // (TEACHER) Responder
  @Patch('questions/:id/answer')
  answer(@Req() req: any, @Param('id') id: string, @Body() dto: AnswerQuestionDto) {
    return this.qs.answer(req.user.sub, req.user.role, id, dto);
  }

  // (TEACHER) Cambiar estado
  @Patch('questions/:id/status')
  updateStatus(@Req() req: any, @Param('id') id: string, @Body() dto: UpdateStatusDto) {
    return this.qs.updateStatus(req.user.sub, req.user.role, id, dto);
  }
}
