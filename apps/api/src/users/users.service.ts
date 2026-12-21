import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrderStatus, Prisma, RoleCode, ShipperStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';
import { AuditService } from '../common/audit.module';
import { AuthUser } from '../common/auth-guards';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';

export class CreateShipperDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsString()
  @MinLength(9)
  phone!: string;

  @IsString()
  @MinLength(4, { message: 'Vui lòng nhập biển số xe' })
  vehiclePlate!: string;

  @IsString()
  @MinLength(2, { message: 'Vui lòng nhập hiệu xe (VD: Honda Wave Alpha)' })
  vehicleBrand!: string;

  @IsOptional()
  @IsString()
  vehicleColor?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class UpdateShipperVehicleDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MinLength(9)
  phone?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsString()
  vehiclePlate?: string;

  @IsOptional()
  @IsString()
  vehicleBrand?: string;

  @IsOptional()
  @IsString()
  vehicleColor?: string;

  @IsOptional()
  @IsEnum(ShipperStatus)
  shipperStatus?: ShipperStatus;
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MinLength(9)
  phone?: string;

  @IsOptional()
  @IsString()
  companyBranch?: string;
}

export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MinLength(9)
  phone?: string;

  @IsOptional()
  @IsEnum(RoleCode)
  roleCode?: RoleCode;

  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(6)
  newPassword?: string;
}

export class UpdateBranchDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  address?: string;

  @IsOptional()
  @IsString()
  @MinLength(9)
  phone?: string;
}

export class UpdateShipperStatusDto {
  @IsEnum(ShipperStatus)
  shipperStatus!: ShipperStatus;
}

export class CreateStaffDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6)
  password!: string;

  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsString()
  @MinLength(9)
  phone!: string;

  @IsEnum(RoleCode)
  roleCode!: RoleCode;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsString()
  vehiclePlate?: string;

  @IsOptional()
  @IsString()
  vehicleBrand?: string;

  @IsOptional()
  @IsString()
  vehicleColor?: string;
}

export class UpdateStaffRoleDto {
  @IsEnum(RoleCode)
  roleCode!: RoleCode;

  @IsOptional()
  @IsUUID()
  branchId?: string | null;
}

export class UpdateRolePermissionsDto {
  @IsArray()
  @IsString({ each: true })
  permissionCodes!: string[];
}

export class CreateBranchDto {
  @IsString()
  @MinLength(2)
  code!: string;

  @IsString()
  @MinLength(2)
  name!: string;

  @IsString()
  @MinLength(5)
  address!: string;

  @IsString()
  @MinLength(9)
  phone!: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
  ) {}

  async getAdminDashboard(requester: AuthUser, branchIdParam?: string) {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const effectiveBranchId =
      requester.role === RoleCode.ADMIN ? requester.branchId : branchIdParam || undefined;

    const orderScope: Prisma.OrderWhereInput = effectiveBranchId
      ? { branchId: effectiveBranchId }
      : {};

    const shipperScope: Prisma.UserWhereInput = {
      isActive: true,
      userRoles: {
        some: {
          role: { code: RoleCode.SHIPPER },
          ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
        },
      },
    };

    const [
      todayOrders,
      allOrdersByStatus,
      lowStockFoods,
      topFoods,
      recentOrders,
      totalCustomers,
      availableShippers,
      totalShippers,
    ] = await Promise.all([
      this.prisma.order.findMany({
        where: { ...orderScope, createdAt: { gte: startOfToday } },
        select: { totalAmount: true, status: true },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        where: orderScope,
        _count: { id: true },
      }),
      this.prisma.product.findMany({
        where: { stock: { lte: 15 }, isAvailable: true },
        orderBy: { stock: 'asc' },
        take: 8,
        select: { id: true, name: true, stock: true, price: true },
      }),
      this.prisma.product.findMany({
        orderBy: { soldCount: 'desc' },
        take: 5,
        select: { id: true, name: true, soldCount: true, stock: true, price: true, imageUrl: true },
      }),
      this.prisma.order.findMany({
        where: orderScope,
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          branch: { select: { name: true, code: true } },
          customer: { select: { fullName: true, phone: true } },
          shipper: { select: { fullName: true, vehiclePlate: true, vehicleBrand: true } },
          payment: { select: { method: true, status: true } },
        },
      }),
      this.prisma.user.count({
        where: { userRoles: { some: { role: { code: RoleCode.CUSTOMER } } } },
      }),
      this.prisma.user.count({
        where: { ...shipperScope, shipperStatus: ShipperStatus.AVAILABLE },
      }),
      this.prisma.user.count({ where: shipperScope }),
    ]);

    const todayRevenue = todayOrders
      .filter((o) => o.status !== OrderStatus.CANCELLED)
      .reduce((acc, o) => acc + o.totalAmount, 0);

    const pendingCount =
      allOrdersByStatus.find((s) => s.status === OrderStatus.PENDING)?._count.id ?? 0;
    const deliveringCount =
      allOrdersByStatus.find((s) => s.status === OrderStatus.DELIVERING)?._count.id ?? 0;

    return {
      branchId: effectiveBranchId ?? null,
      kpis: {
        todayRevenue,
        todayOrderCount: todayOrders.length,
        pendingOrders: pendingCount,
        deliveringOrders: deliveringCount,
        totalCustomers,
        availableShippers,
        totalShippers,
        lowStockCount: lowStockFoods.length,
      },
      statusBreakdown: allOrdersByStatus.map((s) => ({
        status: s.status,
        count: s._count.id,
      })),
      lowStockFoods,
      topFoods,
      recentOrders,
    };
  }

  async listCustomers(requester: AuthUser) {
    const orderBranchFilter =
      requester.role === RoleCode.ADMIN && requester.branchId
        ? { branchId: requester.branchId }
        : {};

    const customers = await this.prisma.user.findMany({
      where: { userRoles: { some: { role: { code: RoleCode.CUSTOMER } } } },
      orderBy: { createdAt: 'desc' },
      include: {
        customerProfile: {
          include: { addresses: { where: { isDefault: true }, take: 1 } },
        },
        customerOrders: {
          where: { ...orderBranchFilter, status: { not: OrderStatus.CANCELLED } },
          select: { totalAmount: true },
        },
      },
    });

    return customers.map((c) => ({
      id: c.id,
      email: c.email,
      fullName: c.fullName,
      phone: c.phone,
      address: c.customerProfile?.addresses[0]?.fullAddress ?? null,
      companyBranch: c.customerProfile?.companyBranch ?? null,
      isActive: c.isActive,
      createdAt: c.createdAt,
      orderCount: c.customerOrders.length,
      totalSpent: c.customerOrders.reduce((sum, o) => sum + o.totalAmount, 0),
    }));
  }

  async toggleCustomerActive(requester: AuthUser, customerId: string) {
    const user = await this.prisma.user.findFirst({
      where: {
        id: customerId,
        userRoles: { some: { role: { code: RoleCode.CUSTOMER } } },
      },
    });
    if (!user) throw new NotFoundException('Không tìm thấy khách hàng');

    const updated = await this.prisma.user.update({
      where: { id: customerId },
      data: { isActive: !user.isActive },
      select: { id: true, email: true, fullName: true, isActive: true },
    });
    await this.redis.releaseLock(`auth:user:${customerId}`);

    await this.audit.log({
      userId: requester.id,
      branchId: requester.branchId,
      action: 'TOGGLE_CUSTOMER_ACTIVE',
      entityType: 'User',
      entityId: customerId,
      metadata: { isActive: updated.isActive },
    });

    return updated;
  }

  async updateCustomer(requester: AuthUser, customerId: string, dto: UpdateCustomerDto) {
    const user = await this.prisma.user.findFirst({
      where: { id: customerId, userRoles: { some: { role: { code: RoleCode.CUSTOMER } } } },
    });
    if (!user) throw new NotFoundException('Không tìm thấy khách hàng');

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: customerId },
        data: {
          ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
          ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
        },
      });
      if (dto.companyBranch !== undefined) {
        await tx.customer.upsert({
          where: { userId: customerId },
          update: { companyBranch: dto.companyBranch.trim() || null },
          create: { userId: customerId, companyBranch: dto.companyBranch.trim() || null },
        });
      }
    });

    await this.redis.releaseLock(`auth:user:${customerId}`);
    await this.audit.log({
      userId: requester.id,
      branchId: requester.branchId,
      action: 'UPDATE_CUSTOMER',
      entityType: 'User',
      entityId: customerId,
      metadata: dto,
    });
    return { updated: true };
  }

  async deleteCustomer(requester: AuthUser, customerId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: customerId, userRoles: { some: { role: { code: RoleCode.CUSTOMER } } } },
    });
    if (!user) throw new NotFoundException('Không tìm thấy khách hàng');

    const orderCount = await this.prisma.order.count({ where: { userId: customerId } });
    if (orderCount > 0) {
      await this.prisma.user.update({ where: { id: customerId }, data: { isActive: false } });
      await this.redis.releaseLock(`auth:user:${customerId}`);
      return { deleted: false, disabled: true, message: `Khách hàng đã có ${orderCount} đơn hàng nên hệ thống chuyển sang trạng thái Đã khóa để giữ lịch sử.` };
    }

    await this.prisma.user.delete({ where: { id: customerId } });
    await this.redis.releaseLock(`auth:user:${customerId}`);
    await this.audit.log({
      userId: requester.id,
      branchId: requester.branchId,
      action: 'DELETE_CUSTOMER',
      entityType: 'User',
      entityId: customerId,
      metadata: { email: user.email },
    });
    return { deleted: true };
  }

  async listShippers(requester: AuthUser, branchIdParam?: string) {
    const effectiveBranchId =
      requester.role === RoleCode.ADMIN ? requester.branchId : branchIdParam || undefined;

    const shippers = await this.prisma.user.findMany({
      where: {
        userRoles: {
          some: {
            role: { code: RoleCode.SHIPPER },
            ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        userRoles: { include: { branch: { select: { id: true, code: true, name: true } } } },
        shipperOrders: { select: { status: true } },
      },
    });

    return shippers.map((s) => ({
      id: s.id,
      email: s.email,
      fullName: s.fullName,
      phone: s.phone,
      vehiclePlate: s.vehiclePlate,
      vehicleBrand: s.vehicleBrand,
      vehicleColor: s.vehicleColor,
      branch: s.userRoles[0]?.branch ?? null,
      shipperStatus: s.shipperStatus,
      isActive: s.isActive,
      createdAt: s.createdAt,
      activeOrders: s.shipperOrders.filter(
        (o) => o.status === OrderStatus.READY_FOR_PICKUP || o.status === OrderStatus.DELIVERING,
      ).length,
      completedOrders: s.shipperOrders.filter((o) => o.status === OrderStatus.COMPLETED).length,
    }));
  }

  async createShipper(requester: AuthUser, dto: CreateShipperDto) {
    const email = dto.email.trim().toLowerCase();
    const exists = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (exists) throw new ConflictException('Email nhân viên giao hàng đã tồn tại');

    const branchId =
      requester.role === RoleCode.ADMIN
        ? requester.branchId
        : dto.branchId ||
          (await this.prisma.branch.findFirst({ where: { isActive: true } }))?.id ||
          null;

    const shipperRole = await this.prisma.role.findUnique({ where: { code: RoleCode.SHIPPER } });
    if (!shipperRole) throw new NotFoundException('Role SHIPPER chưa được khởi tạo');

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: dto.fullName.trim(),
          phone: dto.phone.trim(),
          vehiclePlate: dto.vehiclePlate.trim().toUpperCase(),
          vehicleBrand: dto.vehicleBrand.trim(),
          vehicleColor: dto.vehicleColor?.trim() || null,
          shipperStatus: ShipperStatus.AVAILABLE,
        },
      });
      await tx.userRole.create({
        data: { userId: user.id, roleId: shipperRole.id, branchId },
      });
      return user;
    });

    await this.audit.log({
      userId: requester.id,
      branchId,
      action: 'CREATE_SHIPPER',
      entityType: 'User',
      entityId: created.id,
      metadata: {
        fullName: created.fullName,
        vehiclePlate: created.vehiclePlate,
        vehicleBrand: created.vehicleBrand,
      },
    });

    return created;
  }

  async updateShipper(requester: AuthUser, shipperId: string, dto: UpdateShipperVehicleDto) {
    const shipper = await this.prisma.user.findFirst({
      where: {
        id: shipperId,
        userRoles: { some: { role: { code: RoleCode.SHIPPER } } },
      },
      include: { userRoles: true },
    });
    if (!shipper) throw new NotFoundException('Không tìm thấy nhân viên giao hàng');

    if (
      requester.role === RoleCode.ADMIN &&
      requester.branchId &&
      shipper.userRoles[0]?.branchId !== requester.branchId
    ) {
      throw new ForbiddenException('Không thể sửa Shipper chi nhánh khác');
    }

    const updated = await this.prisma.user.update({
      where: { id: shipperId },
      data: {
        ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
        ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
        ...(dto.vehiclePlate !== undefined && { vehiclePlate: dto.vehiclePlate.trim().toUpperCase() }),
        ...(dto.vehicleBrand !== undefined && { vehicleBrand: dto.vehicleBrand.trim() }),
        ...(dto.vehicleColor !== undefined && { vehicleColor: dto.vehicleColor.trim() }),
        ...(dto.shipperStatus !== undefined && { shipperStatus: dto.shipperStatus }),
      },
    });

    if (dto.branchId !== undefined && requester.role === RoleCode.SUPER_ADMIN) {
      await this.prisma.userRole.updateMany({
        where: { userId: shipperId },
        data: { branchId: dto.branchId },
      });
    }
    await this.redis.releaseLock(`auth:user:${shipperId}`);

    await this.audit.log({
      userId: requester.id,
      branchId: shipper.userRoles[0]?.branchId ?? requester.branchId,
      action: 'UPDATE_SHIPPER',
      entityType: 'User',
      entityId: shipperId,
      metadata: dto,
    });

    return updated;
  }

  async deleteShipper(requester: AuthUser, shipperId: string) {
    return this.deleteStaff(requester, shipperId);
  }

  async updateShipperStatus(shipperId: string, status: ShipperStatus) {
    const shipper = await this.prisma.user.findFirst({
      where: {
        id: shipperId,
        userRoles: { some: { role: { code: RoleCode.SHIPPER } } },
      },
    });
    if (!shipper) throw new NotFoundException('Không tìm thấy nhân viên giao hàng');

    return this.prisma.user.update({
      where: { id: shipperId },
      data: { shipperStatus: status },
      select: { id: true, fullName: true, shipperStatus: true },
    });
  }

  // --- Staff, Role & Permissions Management (SUPER_ADMIN & Branch ADMIN) ---
  async listStaff(requester: AuthUser) {
    const where: Prisma.UserWhereInput = {
      userRoles: {
        some: {
          role: { code: { not: RoleCode.CUSTOMER } },
          ...(requester.role === RoleCode.ADMIN && requester.branchId
            ? { branchId: requester.branchId }
            : {}),
        },
      },
    };

    const staff = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        userRoles: {
          include: {
            role: true,
            branch: { select: { id: true, code: true, name: true } },
          },
        },
      },
    });

    return staff.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      phone: u.phone,
      isActive: u.isActive,
      role: u.userRoles[0]?.role.code,
      roleName: u.userRoles[0]?.role.name,
      branch: u.userRoles[0]?.branch ?? null,
      vehiclePlate: u.vehiclePlate,
      vehicleBrand: u.vehicleBrand,
      vehicleColor: u.vehicleColor,
      createdAt: u.createdAt,
    }));
  }

  async createStaff(requester: AuthUser, dto: CreateStaffDto) {
    if (requester.role === RoleCode.ADMIN && (dto.roleCode === RoleCode.SUPER_ADMIN || dto.roleCode === RoleCode.ADMIN)) {
      throw new ForbiddenException('Quản lý chi nhánh không có quyền tạo tài khoản Admin hoặc Giám đốc');
    }

    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('Email đã tồn tại');
    }

    const role = await this.prisma.role.findUnique({ where: { code: dto.roleCode } });
    if (!role) throw new NotFoundException('Vai trò không tồn tại');

    const branchId =
      requester.role === RoleCode.ADMIN
        ? requester.branchId
        : dto.roleCode === RoleCode.SUPER_ADMIN
        ? null
        : dto.branchId ?? null;

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const created = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: dto.fullName.trim(),
          phone: dto.phone.trim(),
          vehiclePlate: dto.vehiclePlate?.trim().toUpperCase() || null,
          vehicleBrand: dto.vehicleBrand?.trim() || null,
          vehicleColor: dto.vehicleColor?.trim() || null,
        },
      });
      await tx.userRole.create({
        data: { userId: u.id, roleId: role.id, branchId },
      });
      return u;
    });

    await this.audit.log({
      userId: requester.id,
      branchId,
      action: 'CREATE_STAFF',
      entityType: 'User',
      entityId: created.id,
      metadata: { email: created.email, roleCode: dto.roleCode },
    });

    return created;
  }

  async updateStaffRole(requester: AuthUser, staffId: string, dto: UpdateStaffRoleDto) {
    if (requester.id === staffId && dto.roleCode !== RoleCode.SUPER_ADMIN) {
      throw new BadRequestException('Không thể tự hạ quyền Giám đốc của chính mình');
    }
    const role = await this.prisma.role.findUnique({ where: { code: dto.roleCode } });
    if (!role) throw new NotFoundException('Role không tồn tại');

    await this.prisma.userRole.deleteMany({ where: { userId: staffId } });
    await this.prisma.userRole.create({
      data: {
        userId: staffId,
        roleId: role.id,
        branchId: dto.roleCode === RoleCode.SUPER_ADMIN ? null : dto.branchId ?? null,
      },
    });
    await this.redis.releaseLock(`auth:user:${staffId}`);

    await this.audit.log({
      userId: requester.id,
      branchId: dto.branchId ?? null,
      action: 'UPDATE_STAFF_ROLE',
      entityType: 'User',
      entityId: staffId,
      metadata: { roleCode: dto.roleCode, branchId: dto.branchId },
    });

    return { updated: true };
  }

  async toggleStaffActive(requester: AuthUser, staffId: string) {
    if (requester.id === staffId) {
      throw new BadRequestException('Không thể tự khóa tài khoản của chính mình');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: staffId },
      include: { userRoles: true },
    });
    if (!target) throw new NotFoundException('Không tìm thấy nhân viên');
    if (
      requester.role === RoleCode.ADMIN &&
      requester.branchId &&
      target.userRoles[0]?.branchId !== requester.branchId
    ) {
      throw new ForbiddenException('Không thể khóa nhân viên chi nhánh khác');
    }

    const updated = await this.prisma.user.update({
      where: { id: staffId },
      data: { isActive: !target.isActive },
    });
    await this.redis.releaseLock(`auth:user:${staffId}`);
    await this.audit.log({
      userId: requester.id,
      branchId: target.userRoles[0]?.branchId ?? requester.branchId,
      action: 'TOGGLE_STAFF_ACTIVE',
      entityType: 'User',
      entityId: staffId,
      metadata: { isActive: updated.isActive },
    });
    return updated;
  }

  async updateStaff(requester: AuthUser, staffId: string, dto: UpdateStaffDto) {
    const target = await this.prisma.user.findUnique({
      where: { id: staffId },
      include: { userRoles: { include: { role: true } } },
    });
    if (!target) throw new NotFoundException('Không tìm thấy nhân viên');

    const targetRole = target.userRoles[0]?.role.code;
    if (
      requester.role === RoleCode.ADMIN &&
      (targetRole === RoleCode.SUPER_ADMIN ||
        (target.userRoles[0]?.branchId && target.userRoles[0]?.branchId !== requester.branchId))
    ) {
      throw new ForbiddenException('Không có quyền sửa tài khoản này');
    }

    if (
      requester.role === RoleCode.ADMIN &&
      dto.roleCode &&
      (dto.roleCode === RoleCode.SUPER_ADMIN || dto.roleCode === RoleCode.ADMIN)
    ) {
      throw new ForbiddenException('Quản lý chi nhánh không thể nâng lên Admin/Giám đốc');
    }

    await this.prisma.$transaction(async (tx) => {
      const passwordHash = dto.newPassword ? await bcrypt.hash(dto.newPassword, 10) : undefined;
      await tx.user.update({
        where: { id: staffId },
        data: {
          ...(dto.fullName !== undefined && { fullName: dto.fullName.trim() }),
          ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
          ...(passwordHash && { passwordHash }),
        },
      });

      if (dto.roleCode !== undefined || dto.branchId !== undefined) {
        const nextRoleCode = dto.roleCode ?? targetRole ?? RoleCode.KITCHEN_STAFF;
        const role = await tx.role.findUnique({ where: { code: nextRoleCode } });
        if (!role) throw new NotFoundException('Vai trò không tồn tại');
        const nextBranchId =
          requester.role === RoleCode.ADMIN
            ? requester.branchId
            : nextRoleCode === RoleCode.SUPER_ADMIN
            ? null
            : dto.branchId !== undefined
            ? dto.branchId
            : target.userRoles[0]?.branchId ?? null;

        await tx.userRole.deleteMany({ where: { userId: staffId } });
        await tx.userRole.create({
          data: { userId: staffId, roleId: role.id, branchId: nextBranchId },
        });
      }
    });

    await this.redis.releaseLock(`auth:user:${staffId}`);
    await this.audit.log({
      userId: requester.id,
      branchId: requester.branchId,
      action: 'UPDATE_STAFF',
      entityType: 'User',
      entityId: staffId,
      metadata: { fullName: dto.fullName, roleCode: dto.roleCode, branchId: dto.branchId },
    });
    return { updated: true };
  }

  async deleteStaff(requester: AuthUser, staffId: string) {
    if (requester.id === staffId) {
      throw new BadRequestException('Không thể tự xóa tài khoản đang đăng nhập');
    }
    const target = await this.prisma.user.findUnique({
      where: { id: staffId },
      include: { userRoles: { include: { role: true } } },
    });
    if (!target) throw new NotFoundException('Không tìm thấy nhân viên');

    const targetRole = target.userRoles[0]?.role.code;
    if (requester.role === RoleCode.ADMIN) {
      if (targetRole === RoleCode.SUPER_ADMIN || targetRole === RoleCode.ADMIN) {
        throw new ForbiddenException('Không thể xóa tài khoản Giám đốc hoặc Quản lý');
      }
      if (requester.branchId && target.userRoles[0]?.branchId !== requester.branchId) {
        throw new ForbiddenException('Không thể xóa nhân viên chi nhánh khác');
      }
    }

    const [ordersAsShipper, deliveriesCount, expensesCount] = await Promise.all([
      this.prisma.order.count({ where: { shipperId: staffId } }),
      this.prisma.delivery.count({ where: { shipperId: staffId } }),
      this.prisma.expense.count({ where: { createdById: staffId } }),
    ]);

    if (ordersAsShipper > 0 || deliveriesCount > 0 || expensesCount > 0) {
      await this.prisma.user.update({ where: { id: staffId }, data: { isActive: false } });
      await this.redis.releaseLock(`auth:user:${staffId}`);
      return {
        deleted: false,
        disabled: true,
        message: 'Nhân viên đã có dữ liệu đơn hàng/giao nhận/chứng từ nên hệ thống đã khóa tài khoản để bảo toàn lịch sử.',
      };
    }

    await this.prisma.user.delete({ where: { id: staffId } });
    await this.redis.releaseLock(`auth:user:${staffId}`);
    await this.audit.log({
      userId: requester.id,
      branchId: target.userRoles[0]?.branchId ?? requester.branchId,
      action: 'DELETE_STAFF',
      entityType: 'User',
      entityId: staffId,
      metadata: { email: target.email, fullName: target.fullName },
    });
    return { deleted: true };
  }

  async listRolesAndPermissions() {
    const [roles, permissions] = await Promise.all([
      this.prisma.role.findMany({
        orderBy: { code: 'asc' },
        include: {
          rolePermissions: { include: { permission: true } },
        },
      }),
      this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] }),
    ]);

    return {
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        permissions: r.rolePermissions.map((rp) => rp.permission.code),
      })),
      permissions,
    };
  }

  async updateRolePermissions(
    requester: AuthUser,
    roleCode: RoleCode,
    dto: UpdateRolePermissionsDto,
  ) {
    if (roleCode === RoleCode.SUPER_ADMIN) {
      throw new BadRequestException('Không thể giới hạn quyền của SUPER_ADMIN');
    }
    // Enforce absolute security rule: Kitchen Staff can NEVER receive cost/profit permissions
    if (
      roleCode === RoleCode.KITCHEN_STAFF &&
      dto.permissionCodes.some((c) => c === 'profit.view' || c === 'finance.reports')
    ) {
      throw new ForbiddenException('Nguyên tắc bảo mật: Nhân viên bếp không được xem giá vốn hoặc lợi nhuận');
    }

    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) throw new NotFoundException('Vai trò không tồn tại');

    const perms = await this.prisma.permission.findMany({
      where: { code: { in: dto.permissionCodes } },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (perms.length > 0) {
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
        });
      }
    });

    await this.audit.log({
      userId: requester.id,
      action: 'UPDATE_ROLE_PERMISSIONS',
      entityType: 'Role',
      entityId: role.id,
      metadata: { roleCode, permissionCodes: dto.permissionCodes },
    });

    try {
      const keys = await this.redis.getClient().keys('auth:user:*');
      if (keys.length > 0) await this.redis.getClient().del(...keys);
    } catch {
      // ignore if redis unavailable
    }

    return { roleCode, permissions: perms.map((p) => p.code) };
  }

  // --- Branch Management (SUPER_ADMIN) ---
  async listBranchesAdmin() {
    return this.prisma.branch.findMany({
      orderBy: { code: 'asc' },
      include: {
        _count: { select: { orders: true, userRoles: true } },
      },
    });
  }

  async createBranch(requester: AuthUser, dto: CreateBranchDto) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.branch.findUnique({ where: { code } })) {
      throw new ConflictException('Mã chi nhánh đã tồn tại');
    }
    const branch = await this.prisma.branch.create({
      data: {
        code,
        name: dto.name.trim(),
        address: dto.address.trim(),
        phone: dto.phone.trim(),
      },
    });
    await this.audit.log({
      userId: requester.id,
      branchId: branch.id,
      action: 'CREATE_BRANCH',
      entityType: 'Branch',
      entityId: branch.id,
      metadata: { code: branch.code, name: branch.name },
    });
    return branch;
  }

  async toggleBranch(requester: AuthUser, branchId: string) {
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new NotFoundException('Không tìm thấy chi nhánh');
    const updated = await this.prisma.branch.update({
      where: { id: branchId },
      data: { isActive: !branch.isActive },
    });
    await this.audit.log({
      userId: requester.id,
      branchId,
      action: 'TOGGLE_BRANCH',
      entityType: 'Branch',
      entityId: branchId,
      metadata: { isActive: updated.isActive },
    });
    return updated;
  }

  async updateBranch(requester: AuthUser, branchId: string, dto: UpdateBranchDto) {
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new NotFoundException('Không tìm thấy chi nhánh');

    if (dto.code && dto.code.trim().toUpperCase() !== branch.code) {
      const dup = await this.prisma.branch.findUnique({
        where: { code: dto.code.trim().toUpperCase() },
      });
      if (dup) throw new ConflictException('Mã chi nhánh mới đã tồn tại');
    }

    const updated = await this.prisma.branch.update({
      where: { id: branchId },
      data: {
        ...(dto.code !== undefined && { code: dto.code.trim().toUpperCase() }),
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.address !== undefined && { address: dto.address.trim() }),
        ...(dto.phone !== undefined && { phone: dto.phone.trim() }),
      },
    });
    await this.audit.log({
      userId: requester.id,
      branchId,
      action: 'UPDATE_BRANCH',
      entityType: 'Branch',
      entityId: branchId,
      metadata: dto,
    });
    return updated;
  }

  async deleteBranch(requester: AuthUser, branchId: string) {
    const branch = await this.prisma.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new NotFoundException('Không tìm thấy chi nhánh');

    const [ordersCount, expensesCount, poCount] = await Promise.all([
      this.prisma.order.count({ where: { branchId } }),
      this.prisma.expense.count({ where: { branchId } }),
      this.prisma.purchaseOrder.count({ where: { branchId } }),
    ]);

    if (ordersCount > 0 || expensesCount > 0 || poCount > 0) {
      await this.prisma.branch.update({ where: { id: branchId }, data: { isActive: false } });
      return {
        deleted: false,
        disabled: true,
        message: `Chi nhánh đã có ${ordersCount} đơn hàng / chứng từ nên đã chuyển sang Tạm ngưng để bảo toàn dữ liệu kế toán.`,
      };
    }

    await this.prisma.branch.delete({ where: { id: branchId } });
    await this.audit.log({
      userId: requester.id,
      action: 'DELETE_BRANCH',
      entityType: 'Branch',
      entityId: branchId,
      metadata: { code: branch.code, name: branch.name },
    });
    return { deleted: true };
  }

  // --- Audit Logs ---
  async listAuditLogs(requester: AuthUser, branchIdParam?: string) {
    const where: Prisma.AuditLogWhereInput =
      requester.role === RoleCode.ADMIN && requester.branchId
        ? { branchId: requester.branchId }
        : branchIdParam
        ? { branchId: branchIdParam }
        : {};

    return this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        branch: { select: { id: true, code: true, name: true } },
      },
    });
  }
}
