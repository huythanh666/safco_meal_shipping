import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { RoleCode } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthUser } from '../common/auth-guards';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET || 'safco_jwt_super_secret_change_in_prod_2026',
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    const cacheKey = `auth:user:${payload.sub}`;
    const cached = await this.redis.getJson<AuthUser & { isActive: boolean }>(cacheKey);
    if (cached) {
      if (!cached.isActive) {
        throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị khóa');
      }
      return cached;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        userRoles: {
          include: {
            branch: { select: { id: true, name: true } },
            role: {
              include: {
                rolePermissions: {
                  include: { permission: { select: { code: true } } },
                },
              },
            },
          },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Tài khoản không tồn tại hoặc đã bị khóa');
    }

    const primaryAssignment = user.userRoles[0];
    const role = primaryAssignment?.role.code ?? RoleCode.CUSTOMER;
    const branchId = primaryAssignment?.branchId ?? null;
    const branchName = primaryAssignment?.branch?.name ?? null;
    const permissions = Array.from(
      new Set(
        user.userRoles.flatMap((ur) =>
          ur.role.rolePermissions.map((rp) => rp.permission.code),
        ),
      ),
    );

    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role,
      branchId,
      branchName,
      permissions,
    };

    await this.redis.setJson(cacheKey, { ...authUser, isActive: user.isActive }, 30);
    return authUser;
  }
}
