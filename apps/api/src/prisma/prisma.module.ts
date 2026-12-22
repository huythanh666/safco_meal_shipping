import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    const maxRetries = 10;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.$connect();
        if (attempt > 1) {
          this.logger.log(`PostgreSQL connected on attempt ${attempt}`);
        }
        return;
      } catch (err: any) {
        if (attempt === maxRetries) {
          this.logger.error(`Failed to connect to PostgreSQL after ${maxRetries} attempts`);
          throw err;
        }
        this.logger.warn(
          `Waiting for PostgreSQL (attempt ${attempt}/${maxRetries}): ${err?.message || err}`,
        );
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
