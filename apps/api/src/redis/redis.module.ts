import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private isConnected = false;

  constructor() {
    const commonOpts = {
      maxRetriesPerRequest: 2,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => Math.min(times * 200, 2000),
    };

    const redisUrl = process.env.REDIS_URL?.trim();
    if (redisUrl) {
      this.client = new Redis(redisUrl, {
        ...commonOpts,
        ...(redisUrl.startsWith('rediss://') ? { tls: {} } : {}),
      });
    } else {
      this.client = new Redis({
        host: process.env.REDIS_HOST || 'localhost',
        port: Number(process.env.REDIS_PORT || 6379),
        password: process.env.REDIS_PASSWORD || undefined,
        ...(process.env.REDIS_TLS === 'true' ? { tls: {} } : {}),
        ...commonOpts,
      });
    }

    this.client.on('ready', () => {
      this.isConnected = true;
      this.logger.log('Redis connected and ready');
    });

    this.client.on('error', (err) => {
      this.isConnected = false;
      this.logger.warn(`Redis error (graceful degradation active): ${err.message}`);
    });
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }

  getClient(): Redis {
    return this.client;
  }

  async ping(): Promise<boolean> {
    try {
      const res = await this.client.ping();
      return res === 'PONG';
    } catch {
      return false;
    }
  }

  async getJson<T>(key: string): Promise<T | null> {
    if (!this.isConnected) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.isConnected) return;
    try {
      await this.client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch {
      // Graceful fallback when Redis is unavailable
    }
  }

  async getMenuVersion(): Promise<number> {
    if (!this.isConnected) return 1;
    try {
      const val = await this.client.get('menu:version');
      return val ? Number(val) : 1;
    } catch {
      return 1;
    }
  }

  async bumpMenuVersion(): Promise<number> {
    if (!this.isConnected) return 1;
    try {
      return await this.client.incr('menu:version');
    } catch {
      return 1;
    }
  }

  async acquireLock(key: string, ttlSeconds: number): Promise<boolean> {
    if (!this.isConnected) return true;
    try {
      const res = await this.client.set(key, 'LOCKED', 'EX', ttlSeconds, 'NX');
      return res === 'OK';
    } catch {
      return true;
    }
  }

  async releaseLock(key: string): Promise<void> {
    if (!this.isConnected) return;
    try {
      await this.client.del(key);
    } catch {
      // Ignore release errors; TTL guarantees expiry
    }
  }

  async checkRateLimit(
    identifier: string,
    limit: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; remaining: number }> {
    if (!this.isConnected) return { allowed: true, remaining: limit };
    try {
      const key = `ratelimit:${identifier}`;
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.expire(key, windowSeconds);
      }
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
      };
    } catch {
      return { allowed: true, remaining: limit };
    }
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
