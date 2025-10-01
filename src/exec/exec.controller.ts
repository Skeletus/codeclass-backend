import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ExecService } from './exec.service';

@Controller('exec')
@UseGuards(JwtAuthGuard)
export class ExecController {
  constructor(private exec: ExecService) {}

  @Post(':sessionId')
  run(@Req() req: any, @Param('sessionId') sid: string, @Body() body: { source?: string }) {
    return this.exec.enqueue(sid, body?.source || defaultCpp);
  }

  @Get(':id')
  status(@Param('id') id: string) {
    return this.exec.get(id);
  }
}

const defaultCpp = `#include <bits/stdc++.h>
using namespace std; int main(){ cout<<"OK\\n"; }`;
