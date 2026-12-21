import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { RoleCode } from '@prisma/client';
import { RedisService } from '../redis/redis.module';

export const ROLES_KEY = 'roles';
export const PERMISSIONS_KEY = 'permissions';

export const Roles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: RoleCode;
  branchId: string | null;
  branchName: string | null;
  permissions: string[];
}

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const request = ctx.switchToHttp().getRequest();
  return request.user;
});

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const { user } = context.switchToHttp().getRequest() as { user?: AuthUser };
    if (!user) return false;

    if (requiredRoles && requiredRoles.length > 0) {
      if (!requiredRoles.includes(user.role)) {
        throw new ForbiddenException('Vai trò của bạn không có quyền truy cập chức năng này');
      }
    }

    if (requiredPermissions && requiredPermissions.length > 0 && user.role !== RoleCode.SUPER_ADMIN) {
      const hasAll = requiredPermissions.every((p) => user.permissions.includes(p));
      if (!hasAll) {
        throw new ForbiddenException('Bạn chưa được cấp quyền chi tiết cho thao tác này');
      }
    }

    return true;
  }
}

@Injectable()
export class RedisRateLimitGuard implements CanActivate {
  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();

    const max = Number(process.env.RATE_LIMIT_MAX || 1000);
    const ttl = Number(process.env.RATE_LIMIT_TTL || 60);
    if (max <= 0) return true;

    const ip =
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || 'unknown';
    const userId = req.user?.id;
    const key = userId ? `user:${userId}` : `ip:${ip}`;

    const { allowed, remaining } = await this.redis.checkRateLimit(key, max, ttl);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (!allowed) {
      throw new HttpException(
        'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít giây.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
