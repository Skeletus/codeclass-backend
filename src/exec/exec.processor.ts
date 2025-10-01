import { Injectable, OnModuleInit } from '@nestjs/common';
import { Worker, Job } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../common/prisma.service';
import { exec as execCb } from 'child_process';
import { promisify } from 'util';
import { randomBytes } from 'crypto';
import { writeFileSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
const exec = promisify(execCb);

@Injectable() // <— IMPORTANTE
export class ExecProcessor implements OnModuleInit {
  private worker: Worker;
  constructor(private cfg: ConfigService, private prisma: PrismaService) {}

  onModuleInit() {
    const connection = { maxRetriesPerRequest: null, enableReadyCheck: false, url: this.cfg.get<string>('REDIS_URL') || 'redis://127.0.0.1:6379' };
    this.worker = new Worker('exec', (job: Job) => this.handle(job), { connection });
  }

  private async handle(job: Job) {
    const { execId } = job.data as { execId: string };
    const rec = await this.prisma.execution.update({ where: { id: execId }, data: { status: 'running' }});

    const tmp = path.join(tmpdir(), 'codeclass', randomBytes(6).toString('hex'));
    mkdirSync(tmp, { recursive: true });
    const srcPath = path.join(tmp, 'main.cpp');
    writeFileSync(srcPath, rec.source, 'utf-8');

    const image = this.cfg.get('CPP_DOCKER_IMAGE') || 'gcc:13';
    const tlim = Number(this.cfg.get('CPP_TIME_LIMIT_SEC') || 5);
    const mem  = Number(this.cfg.get('CPP_MEMORY_MB') || 256);

    // Compila y ejecuta dentro de Docker (sin red, límites básicos)
    // Requiere Docker instalado y accesible.
    try {
      const buildCmd = `docker run --rm --network=none -v "${tmp}:/work" -w /work ${image} bash -lc "g++ -std=c++17 -O2 -pipe -static -s main.cpp -o main"`;
      await exec(buildCmd, { timeout: 60_000 });

      const runCmd = `docker run --rm --network=none -v "${tmp}:/work" -w /work --memory=${mem}m --pids-limit=128 ${image} timeout ${tlim}s ./main`;
      const { stdout, stderr } = await exec(runCmd, { timeout: (tlim+1)*1000 });

      await this.prisma.execution.update({ where: { id: execId }, data: { status: 'ok', stdout: stdout?.slice(0, 10000), stderr: stderr?.slice(0, 10000), finishedAt: new Date() }});
    } catch (e: any) {
      const msg = (e?.stderr || e?.stdout || e?.message || '').toString().slice(0, 10000);
      const status = /timed out|Timeout/i.test(msg) ? 'timeout' : 'error';
      await this.prisma.execution.update({ where: { id: execId }, data: { status, stderr: msg, finishedAt: new Date() }});
    }
  }
}
