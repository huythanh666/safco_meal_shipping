import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './common/audit.module';
import { OrderEventsModule } from './common/order-events.module';
import { RedisRateLimitGuard } from './common/auth-guards';
import { MenuModule } from './menu/menu.module';
import { OrdersModule } from './orders/orders.module';
import { PrismaModule, PrismaService } from './prisma/prisma.module';
import { RedisModule, RedisService } from './redis/redis.module';
import { ReportsModule } from './reports/reports.module';
import { UsersModule } from './users/users.module';

@Controller('ping')
export class PingController {
  @Get()
  ping() {
    return {
      ok: true,
      service: 'safco-meal-shipping-api',
      timestamp: new Date().toISOString(),
    };
  }
}

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  async check() {
    let dbOk = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const redisOk = await this.redis.ping();

    return {
      status: dbOk ? 'ok' : 'degraded',
      service: 'safco-meal-shipping-api',
      postgres: dbOk ? 'connected' : 'disconnected',
      redis: redisOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }
}

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    AuditModule,
    OrderEventsModule,
    AuthModule,
    MenuModule,
    OrdersModule,
    UsersModule,
    ReportsModule,
  ],
  controllers: [HealthController, PingController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: RedisRateLimitGuard,
    },
  ],
})
export class AppModule {}
