import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RoleCode } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.module';
import {
  ChangePasswordDto,
  CreateAddressDto,
  LoginDto,
  RegisterDto,
  UpdateProfileDto,
} from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  private async loadFormattedUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        customerProfile: {
          include: {
            addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] },
          },
        },
        userRoles: {
          include: {
            branch: { select: { id: true, code: true, name: true } },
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
    if (!user) return null;

    const primary = user.userRoles[0];
    const role = primary?.role.code ?? RoleCode.CUSTOMER;
    const permissions = Array.from(
      new Set(
        user.userRoles.flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code)),
      ),
    );
    const defaultAddr =
      user.customerProfile?.addresses.find((a) => a.isDefault) ||
      user.customerProfile?.addresses[0];

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      address: defaultAddr?.fullAddress ?? null,
      companyBranch: user.customerProfile?.companyBranch ?? null,
      addresses: user.customerProfile?.addresses ?? [],
      role,
      roleName: primary?.role.name ?? 'Khách hàng',
      branchId: primary?.branchId ?? null,
      branchName: primary?.branch?.name ?? null,
      permissions,
      isActive: user.isActive,
      shipperStatus: user.shipperStatus,
      vehiclePlate: user.vehiclePlate,
      vehicleBrand: user.vehicleBrand,
      vehicleColor: user.vehicleColor,
      createdAt: user.createdAt,
    };
  }

  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email này đã được đăng ký');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const customerRole = await this.prisma.role.upsert({
      where: { code: RoleCode.CUSTOMER },
      update: {},
      create: { code: RoleCode.CUSTOMER, name: 'Khách hàng' },
    });

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          fullName: dto.fullName.trim(),
          phone: dto.phone.trim(),
        },
      });
      await tx.userRole.create({
        data: { userId: created.id, roleId: customerRole.id },
      });
      const cust = await tx.customer.create({
        data: {
          userId: created.id,
          companyBranch: dto.companyBranch?.trim() || null,
        },
      });
      if (dto.address?.trim()) {
        await tx.address.create({
          data: {
            customerId: cust.id,
            label: 'Mặc định',
            receiverName: dto.fullName.trim(),
            phone: dto.phone.trim(),
            fullAddress: dto.address.trim(),
            isDefault: true,
          },
        });
      }
      return created;
    });

    const formatted = await this.loadFormattedUser(user.id);
    const accessToken = await this.signToken(user.id, user.email, RoleCode.CUSTOMER);
    return { user: formatted, accessToken };
  }

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị tạm khóa');
    }

    const isMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    const formatted = await this.loadFormattedUser(user.id);
    const accessToken = await this.signToken(
      user.id,
      user.email,
      formatted?.role ?? RoleCode.CUSTOMER,
    );
    return { user: formatted, accessToken };
  }

  async getMe(userId: string) {
    return this.loadFormattedUser(userId);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
          ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
          ...(dto.vehiclePlate !== undefined && { vehiclePlate: dto.vehiclePlate.trim() }),
          ...(dto.vehicleBrand !== undefined && { vehicleBrand: dto.vehicleBrand.trim() }),
          ...(dto.vehicleColor !== undefined && { vehicleColor: dto.vehicleColor.trim() }),
        },
      });

      if (dto.companyBranch !== undefined || dto.address !== undefined) {
        const cust = await tx.customer.upsert({
          where: { userId },
          update: {
            ...(dto.companyBranch !== undefined && {
              companyBranch: dto.companyBranch.trim(),
            }),
          },
          create: {
            userId,
            companyBranch: dto.companyBranch?.trim() || null,
          },
        });

        if (dto.address?.trim()) {
          const existingDefault = await tx.address.findFirst({
            where: { customerId: cust.id, isDefault: true },
          });
          if (existingDefault) {
            await tx.address.update({
              where: { id: existingDefault.id },
              data: { fullAddress: dto.address.trim() },
            });
          } else {
            const u = await tx.user.findUnique({ where: { id: userId } });
            await tx.address.create({
              data: {
                customerId: cust.id,
                label: 'Mặc định',
                receiverName: u?.fullName || 'Khách hàng',
                phone: u?.phone || '',
                fullAddress: dto.address.trim(),
                isDefault: true,
              },
            });
          }
        }
      }
    });

    return this.loadFormattedUser(userId);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();

    const ok = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!ok) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    return { message: 'Đổi mật khẩu thành công' };
  }

  async listAddresses(userId: string) {
    const cust = await this.prisma.customer.findUnique({
      where: { userId },
      include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] } },
    });
    return cust?.addresses ?? [];
  }

  async addAddress(userId: string, dto: CreateAddressDto) {
    return this.prisma.$transaction(async (tx) => {
      const cust = await tx.customer.upsert({
        where: { userId },
        update: {},
        create: { userId },
      });
      if (dto.isDefault) {
        await tx.address.updateMany({
          where: { customerId: cust.id },
          data: { isDefault: false },
        });
      }
      return tx.address.create({
        data: {
          customerId: cust.id,
          label: dto.label.trim(),
          receiverName: dto.receiverName.trim(),
          phone: dto.phone.trim(),
          fullAddress: dto.fullAddress.trim(),
          isDefault: dto.isDefault ?? false,
        },
      });
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    const cust = await this.prisma.customer.findUnique({ where: { userId } });
    if (!cust) return { deleted: false };
    await this.prisma.address.deleteMany({
      where: { id: addressId, customerId: cust.id },
    });
    return { deleted: true };
  }

  async listPublicBranches() {
    return this.prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });
  }

  async getPublicBranch(codeOrId: string) {
    const clean = codeOrId.trim();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean);
    const branch = await this.prisma.branch.findFirst({
      where: {
        isActive: true,
        ...(isUuid
          ? { OR: [{ id: clean }, { code: { equals: clean, mode: 'insensitive' } }] }
          : { code: { equals: clean, mode: 'insensitive' } }),
      },
    });
    if (!branch) {
      throw new NotFoundException('Không tìm thấy chi nhánh đang hoạt động');
    }
    return branch;
  }

  private signToken(userId: string, email: string, role: RoleCode) {
    return this.jwtService.signAsync({
      sub: userId,
      email,
      role,
    });
  }
}
