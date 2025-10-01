import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ConfigService } from '@nestjs/config';
import { ExecQueue } from './exec.queue'; // lo dejamos por compatibilidad
import { Judge0Client } from './judge0.client';

@Injectable()
export class ExecService {
  private provider: 'docker' | 'judge0';
  private j0?: Judge0Client;
  private j0LanguageId = 105; // intenta 105 (GCC 13 C++23). Si falla, prueba 54 o 76.

  constructor(
    private q: ExecQueue,
    private prisma: PrismaService,
    private cfg: ConfigService,
  ) {
    this.provider = (this.cfg.get<string>('EXECUTION_PROVIDER') as any) || 'docker';
    if (this.provider === 'judge0') {
      const base = this.cfg.get<string>('JUDGE0_URL')!;
      const key = this.cfg.get<string>('JUDGE0_KEY') || undefined;
      this.j0 = new Judge0Client(base, key);
      const lid = Number(this.cfg.get<string>('JUDGE0_LANGUAGE_ID') || '') || 105;
      this.j0LanguageId = lid;
    }
  }

  async enqueue(sessionId: string, source: string, language = 'cpp') {
    // Creamos el registro siempre
    const ex = await this.prisma.execution.create({
      data: { sessionId, language, source, status: 'queued' },
    });

    if (this.provider === 'judge0') {
      // Ejecuta en línea (wait=true). Si quieres, puedes dejarlo async y hacer polling igual.
      await this.prisma.execution.update({ where: { id: ex.id }, data: { status: 'running' }});
      try {
        const res = await this.j0!.run({
          source_code: source,
          language_id: this.j0LanguageId,
          cpu_time_limit: Number(this.cfg.get('CPP_TIME_LIMIT_SEC')||5),
          memory_limit: (Number(this.cfg.get('CPP_MEMORY_MB')||256)) * 1024, // KB
        });

        const status = (res?.status?.description || '').toLowerCase();
        let finalStatus: 'ok'|'error'|'timeout' = 'ok';
        if (/time/i.test(status)) finalStatus = 'timeout';
        else if (!/accepted|ok|success/.test(status)) finalStatus = 'error';

        await this.prisma.execution.update({
          where: { id: ex.id },
          data: {
            status: finalStatus,
            stdout: res?.stdout || '',
            stderr: (res?.compile_output || res?.stderr || '') || '',
            finishedAt: new Date(),
          },
        });
      } catch (e: any) {
        await this.prisma.execution.update({
          where: { id: ex.id },
          data: { status: 'error', stderr: e?.message || 'judge0 error', finishedAt: new Date() },
        });
      }
      return this.prisma.execution.findUnique({ where: { id: ex.id }});
    }

    // (Si quisieras conservar Docker local para dev)
    await this.q.queue.add('run', { execId: ex.id }, { removeOnComplete: 100, removeOnFail: 100 });
    return ex;
  }

  get(execId: string) {
    return this.prisma.execution.findUnique({ where: { id: execId }});
  }

  async getOrThrow(id: string) {
    const ex = await this.get(id);
    if (!ex) throw new Error('Execution not found');
    return ex;
  }
}
