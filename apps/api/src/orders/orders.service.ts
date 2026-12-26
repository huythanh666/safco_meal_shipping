import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  DeliveryStatus,
  DiscountType,
  InventoryTxType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  RefundStatus,
  RoleCode,
  ShipperStatus,
} from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../common/audit.module';
import { AuthUser } from '../common/auth-guards';
import { OrderEventsService } from '../common/order-events.module';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import {
  AssignShipperDto,
  CompleteDeliveryDto,
  CreateOrderDto,
  UpdateOrderStatusDto,
} from './orders.dto';

interface LockedProductRow {
  id: string;
  name: string;
  price: number;
  cost_price: number;
  stock: number;
  is_available: boolean;
}

@Injectable()
export class OrdersService {
  private readonly IDEMPOTENCY_CACHE_TTL = 86400;
  private readonly IDEMPOTENCY_LOCK_TTL = 30;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    @Optional() private readonly orderEvents?: OrderEventsService,
  ) {}

  private generateOrderCode(): string {
    const now = new Date();
    const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate(),
    ).padStart(2, '0')}`;
    const rand = Math.random().toString(36).substring(2, 7).toUpperCase();
    return `SAF-${ymd}-${rand}`;
  }

  private getOrderInclude() {
    return {
      branch: { select: { id: true, code: true, name: true, address: true, phone: true } },
      items: {
        include: {
          product: { select: { id: true, slug: true, imageUrl: true } },
        },
      },
      payment: true,
      delivery: true,
      customer: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          customerProfile: { select: { companyBranch: true } },
        },
      },
      shipper: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          vehiclePlate: true,
          vehicleBrand: true,
          vehicleColor: true,
          shipperStatus: true,
        },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' as const },
        include: {
          changedBy: {
            select: {
              id: true,
              fullName: true,
              userRoles: { include: { role: { select: { code: true } } } },
            },
          },
        },
      },
    };
  }

  private sanitizeOrderForRole(
    order: any,
    canSeeFinancialCost: boolean,
    includeGuestToken = false,
  ) {
    if (!order) return order;
    const base = {
      ...order,
      items: (order.items || []).map((i: any) => {
        const { unitCost: _uc, product, ...rest } = i;
        return {
          ...rest,
          foodId: i.productId,
          food: product,
          ...(canSeeFinancialCost ? { unitCost: i.unitCost } : {}),
        };
      }),
      statusHistory: (order.statusHistory || []).map((h: any) => ({
        ...h,
        changedBy: h.changedBy
          ? {
              id: h.changedBy.id,
              fullName: h.changedBy.fullName,
              role: h.changedBy.userRoles?.[0]?.role?.code || RoleCode.CUSTOMER,
            }
          : null,
      })),
    };
    if (!canSeeFinancialCost) {
      delete base.cogsTotal;
    }
    if (!includeGuestToken) {
      delete base.guestAccessToken;
    }
    return base;
  }

  private canSeeCost(role: RoleCode, permissions: string[]) {
    return (
      role === RoleCode.SUPER_ADMIN ||
      role === RoleCode.ACCOUNTANT ||
      (role === RoleCode.ADMIN && permissions.includes('profit.view'))
    );
  }

  async createOrder(userId: string | null, idempotencyKey: string, dto: CreateOrderDto) {
    if (!idempotencyKey || idempotencyKey.trim().length < 8) {
      throw new BadRequestException('Thiếu header Idempotency-Key hợp lệ (tối thiểu 8 ký tự)');
    }
    const cleanKey = idempotencyKey.trim();
    const normalizedPhone = dto.receiverPhone.replace(/\s+/g, '').trim();
    if (normalizedPhone.length < 9) {
      throw new BadRequestException('Số điện thoại tối thiểu 9 chữ số');
    }

    const requesterKey = userId ? `user:${userId}` : `guest:${normalizedPhone}`;
    const cacheKey = `idempotency:order:${requesterKey}:${cleanKey}`;
    const lockKey = `idempotency:lock:${requesterKey}:${cleanKey}`;

    const cachedOrder = await this.redis.getJson<Record<string, unknown>>(cacheKey);
    if (cachedOrder) {
      return { order: cachedOrder, idempotentReplay: true };
    }

    const acquired = await this.redis.acquireLock(lockKey, this.IDEMPOTENCY_LOCK_TTL);
    if (!acquired) {
      const finished = await this.redis.getJson<Record<string, unknown>>(cacheKey);
      if (finished) {
        return { order: finished, idempotentReplay: true };
      }
      throw new ConflictException(
        'Đơn hàng với mã giao dịch này đang được xử lý, vui lòng không bấm đặt nhiều lần.',
      );
    }

    try {
      const existingInDb = await this.prisma.order.findUnique({
        where: { requesterKey_idempotencyKey: { requesterKey, idempotencyKey: cleanKey } },
        include: this.getOrderInclude(),
      });
      if (existingInDb) {
        const safe = this.sanitizeOrderForRole(existingInDb, false, !userId);
        await this.redis.setJson(cacheKey, safe, this.IDEMPOTENCY_CACHE_TTL);
        return { order: safe, idempotentReplay: true };
      }

      let branchId = dto.branchId;
      if (branchId) {
        const branch = await this.prisma.branch.findFirst({
          where: { id: branchId, isActive: true },
          select: { id: true },
        });
        if (!branch) throw new BadRequestException('Chi nhánh xử lý không tồn tại hoặc tạm ngưng');
      } else if (dto.branchCode?.trim()) {
        const branch = await this.prisma.branch.findFirst({
          where: { code: { equals: dto.branchCode.trim(), mode: 'insensitive' }, isActive: true },
          select: { id: true },
        });
        if (!branch) throw new BadRequestException('Chi nhánh xử lý không tồn tại hoặc tạm ngưng');
        branchId = branch.id;
      } else {
        const defaultBranch = await this.prisma.branch.findFirst({
          where: { isActive: true },
          orderBy: { code: 'asc' },
          select: { id: true },
        });
        if (!defaultBranch) throw new BadRequestException('Chưa có chi nhánh hoạt động');
        branchId = defaultBranch.id;
      }

      const qtyByFoodId = new Map<string, { quantity: number; note?: string }>();
      for (const item of dto.items) {
        const prev = qtyByFoodId.get(item.foodId);
        if (prev) {
          prev.quantity += item.quantity;
        } else {
          qtyByFoodId.set(item.foodId, { quantity: item.quantity, note: item.note });
        }
      }
      const sortedProductIds = [...qtyByFoodId.keys()].sort();

      const receiverName = dto.receiverName?.trim() || 'Bệnh nhân / Khách hàng';
      const deliveryAddress =
        dto.deliveryAddress?.trim() || 'Giao tại bệnh viện (Liên hệ SĐT)';
      const deliverySlot = dto.deliverySlot?.trim() || 'Giao ngay / Sớm nhất';
      const paymentMethod = dto.paymentMethod || PaymentMethod.COD;
      const guestAccessToken = userId ? null : randomUUID();

      const createdOrder = await this.prisma.$transaction(
        async (tx) => {
          const lockedProducts = await tx.$queryRaw<LockedProductRow[]>`
            SELECT id, name, price, cost_price, stock, is_available
            FROM products
            WHERE id = ANY(${sortedProductIds}::uuid[])
            ORDER BY id ASC
            FOR UPDATE
          `;

          const productMap = new Map(lockedProducts.map((p) => [p.id, p]));
          let subtotal = 0;
          let cogsTotal = 0;
          const preparedItems: Array<{
            productId: string;
            foodName: string;
            unitPrice: number;
            unitCost: number;
            quantity: number;
            lineTotal: number;
            note?: string;
            stockBefore: number;
          }> = [];

          for (const productId of sortedProductIds) {
            const product = productMap.get(productId);
            const reqItem = qtyByFoodId.get(productId)!;

            if (!product) {
              throw new NotFoundException(`Món ăn (${productId}) không tồn tại.`);
            }
            if (!product.is_available) {
              throw new ConflictException(`Món "${product.name}" hiện đang tạm ngưng phục vụ.`);
            }
            if (product.stock < reqItem.quantity) {
              throw new ConflictException(
                `Món "${product.name}" chỉ còn ${product.stock} suất trong kho (bạn đặt ${reqItem.quantity} suất).`,
              );
            }

            const lineTotal = product.price * reqItem.quantity;
            subtotal += lineTotal;
            cogsTotal += (product.cost_price ?? 0) * reqItem.quantity;
            preparedItems.push({
              productId: product.id,
              foodName: product.name,
              unitPrice: product.price,
              unitCost: product.cost_price ?? 0,
              quantity: reqItem.quantity,
              lineTotal,
              note: reqItem.note,
              stockBefore: product.stock,
            });
          }

          for (const item of preparedItems) {
            const updatedRows = await tx.$executeRaw`
              UPDATE products
              SET stock = stock - ${item.quantity},
                  sold_count = sold_count + ${item.quantity},
                  version = version + 1,
                  updated_at = NOW()
              WHERE id = ${item.productId}::uuid
                AND stock >= ${item.quantity}
            `;
            if (updatedRows !== 1) {
              throw new ConflictException(
                `Không đủ tồn kho cho món "${item.foodName}". Vui lòng kiểm tra lại giỏ hàng.`,
              );
            }
          }

          let promotionId: string | null = null;
          let discountAmount = 0;
          if (dto.promoCode?.trim()) {
            const promo = await tx.promotion.findUnique({
              where: { code: dto.promoCode.trim().toUpperCase() },
            });
            if (
              promo &&
              promo.isActive &&
              (!promo.endsAt || promo.endsAt >= new Date()) &&
              (!promo.branchId || promo.branchId === branchId) &&
              subtotal >= promo.minOrderAmount
            ) {
              promotionId = promo.id;
              discountAmount =
                promo.discountType === DiscountType.PERCENTAGE
                  ? Math.floor((subtotal * promo.discountValue) / 100)
                  : Math.min(subtotal, promo.discountValue);
            }
          }

          const shippingFee = subtotal >= 150000 ? 0 : 15000;
          const totalAmount = Math.max(0, subtotal + shippingFee - discountAmount);

          const isInstantPaid =
            paymentMethod === PaymentMethod.BANK_TRANSFER ||
            paymentMethod === PaymentMethod.SAFCO_WALLET;

          const order = await tx.order.create({
            data: {
              orderCode: this.generateOrderCode(),
              branchId: branchId!,
              userId: userId ?? null,
              requesterKey,
              guestAccessToken,
              promotionId,
              idempotencyKey: cleanKey,
              status: OrderStatus.PENDING,
              subtotal,
              shippingFee,
              discountAmount,
              totalAmount,
              cogsTotal,
              receiverName,
              receiverPhone: normalizedPhone,
              deliveryAddress,
              deliverySlot,
              note: dto.note?.trim() || null,
              items: {
                create: preparedItems.map((i) => ({
                  productId: i.productId,
                  foodName: i.foodName,
                  unitPrice: i.unitPrice,
                  unitCost: i.unitCost,
                  quantity: i.quantity,
                  lineTotal: i.lineTotal,
                  note: i.note || null,
                })),
              },
              payment: {
                create: {
                  method: paymentMethod,
                  status: isInstantPaid ? PaymentStatus.PAID : PaymentStatus.UNPAID,
                  amount: totalAmount,
                  transactionRef: isInstantPaid ? `PAY-${Date.now()}` : null,
                  paidAt: isInstantPaid ? new Date() : null,
                },
              },
              statusHistory: {
                create: {
                  toStatus: OrderStatus.PENDING,
                  changedById: userId ?? null,
                  note: userId
                    ? 'Khách hàng tạo đơn hàng mới'
                    : 'Bệnh nhân / Khách đặt đơn nhanh (không cần đăng nhập)',
                },
              },
              inventoryTransactions: {
                create: preparedItems.map((i) => ({
                  branchId: branchId!,
                  productId: i.productId,
                  changeAmount: -i.quantity,
                  stockBefore: i.stockBefore,
                  stockAfter: i.stockBefore - i.quantity,
                  reason: InventoryTxType.ORDER_DEDUCT,
                })),
              },
              revenueRecord: {
                create: {
                  branchId: branchId!,
                  grossRevenue: totalAmount,
                  cogs: cogsTotal,
                  grossProfit: totalAmount - cogsTotal,
                },
              },
            },
            include: this.getOrderInclude(),
          });

          return order;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          timeout: 10000,
        },
      );

      await this.audit.log({
        userId,
        branchId,
        action: userId ? 'ORDER_CREATED' : 'GUEST_ORDER_CREATED',
        entityType: 'Order',
        entityId: createdOrder.id,
        metadata: {
          orderCode: createdOrder.orderCode,
          totalAmount: createdOrder.totalAmount,
          receiverPhone: normalizedPhone,
        },
      });

      const safeOrder = this.sanitizeOrderForRole(createdOrder, false, !userId);
      await this.redis.bumpMenuVersion();
      await this.redis.setJson(cacheKey, safeOrder, this.IDEMPOTENCY_CACHE_TTL);

      this.orderEvents?.emit({
        type: 'ORDER_CREATED',
        orderId: createdOrder.id,
        orderCode: createdOrder.orderCode,
        branchId,
        status: createdOrder.status,
        totalAmount: createdOrder.totalAmount,
      });

      return { order: safeOrder, idempotentReplay: false };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.order.findUnique({
          where: { requesterKey_idempotencyKey: { requesterKey, idempotencyKey: cleanKey } },
          include: this.getOrderInclude(),
        });
        if (existing) {
          const safe = this.sanitizeOrderForRole(existing, false, !userId);
          await this.redis.setJson(cacheKey, safe, this.IDEMPOTENCY_CACHE_TTL);
          return { order: safe, idempotentReplay: true };
        }
      }
      throw error;
    } finally {
      await this.redis.releaseLock(lockKey);
    }
  }

  async getGuestOrderDetail(orderId: string, token?: string, phone?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: this.getOrderInclude(),
    });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    const tokenMatches = Boolean(order.guestAccessToken && token && order.guestAccessToken === token);
    const phoneMatches = Boolean(
      phone && order.receiverPhone.replace(/\s+/g, '') === phone.replace(/\s+/g, ''),
    );

    if (!tokenMatches && !phoneMatches) {
      throw new ForbiddenException('Không có quyền truy cập đơn hàng này');
    }

    return this.sanitizeOrderForRole(order, false, false);
  }

  async lookupOrdersByPhone(phone: string) {
    const cleanPhone = phone.replace(/\s+/g, '').trim();
    if (cleanPhone.length < 9) {
      throw new BadRequestException('Vui lòng nhập đầy đủ số điện thoại (tối thiểu 9 số)');
    }

    const orders = await this.prisma.order.findMany({
      where: { receiverPhone: cleanPhone },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: {
        branch: { select: { id: true, code: true, name: true } },
        items: true,
        payment: true,
        shipper: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            vehiclePlate: true,
            vehicleBrand: true,
            vehicleColor: true,
          },
        },
      },
    });

    return orders.map((o) => this.sanitizeOrderForRole(o, false, false));
  }

  async cancelGuestOrder(
    orderId: string,
    verify: { token?: string; phone?: string },
    reason?: string,
  ) {
    const existing = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!existing) throw new NotFoundException('Không tìm thấy đơn hàng');

    const tokenMatches = Boolean(
      existing.guestAccessToken && verify.token && existing.guestAccessToken === verify.token,
    );
    const phoneMatches = Boolean(
      verify.phone &&
        existing.receiverPhone.replace(/\s+/g, '') === verify.phone.replace(/\s+/g, ''),
    );
    if (!tokenMatches && !phoneMatches) {
      throw new ForbiddenException('Xác thực số điện thoại hoặc mã đơn không khớp');
    }

    if (existing.status !== OrderStatus.PENDING && existing.status !== OrderStatus.CONFIRMED) {
      throw new BadRequestException(
        'Chỉ có thể hủy đơn khi bếp chưa chế biến (PENDING hoặc CONFIRMED)',
      );
    }

    return this.executeAtomicCancel(existing.id, null, reason);
  }

  async getMyOrders(userId: string, status?: OrderStatus) {
    const where: Prisma.OrderWhereInput = { userId };
    if (status) where.status = status;

    const orders = await this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: this.getOrderInclude(),
    });
    return orders.map((o) => this.sanitizeOrderForRole(o, false));
  }

  async getOrderDetail(orderId: string, requester: AuthUser) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: this.getOrderInclude(),
    });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng');
    }

    if (requester.role === RoleCode.CUSTOMER && order.userId !== requester.id) {
      throw new ForbiddenException('Bạn không có quyền xem đơn hàng này');
    }
    if (requester.role === RoleCode.SHIPPER && order.shipperId !== requester.id) {
      throw new ForbiddenException('Đơn hàng này không được giao cho bạn');
    }
    if (
      (requester.role === RoleCode.ADMIN || requester.role === RoleCode.KITCHEN_STAFF) &&
      requester.branchId &&
      order.branchId !== requester.branchId
    ) {
      throw new ForbiddenException('Đơn hàng thuộc chi nhánh khác');
    }

    return this.sanitizeOrderForRole(
      order,
      this.canSeeCost(requester.role, requester.permissions),
    );
  }

  async cancelOrder(orderId: string, requester: AuthUser, reason?: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    if (requester.role === RoleCode.CUSTOMER) {
      if (order.userId !== requester.id) {
        throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này');
      }
      if (order.status !== OrderStatus.PENDING && order.status !== OrderStatus.CONFIRMED) {
        throw new BadRequestException(
          'Chỉ có thể hủy đơn khi bếp chưa chế biến (PENDING hoặc CONFIRMED)',
        );
      }
    } else if (requester.role === RoleCode.ADMIN) {
      if (requester.branchId && order.branchId !== requester.branchId) {
        throw new ForbiddenException('Không thể hủy đơn của chi nhánh khác');
      }
    }

    const cancelled = await this.executeAtomicCancel(orderId, requester.id, reason);
    return this.sanitizeOrderForRole(
      cancelled,
      this.canSeeCost(requester.role, requester.permissions),
    );
  }

  private async executeAtomicCancel(
    orderId: string,
    actorId: string | null,
    reason?: string,
  ) {
    const updatedOrder = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true, payment: true },
      });
      if (!order) {
        throw new NotFoundException('Không tìm thấy đơn hàng');
      }
      if (order.status === OrderStatus.COMPLETED || order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException('Đơn hàng đã hoàn thành hoặc đã hủy trước đó');
      }

      const productIds = [...new Set(order.items.map((i) => i.productId))].sort();
      const lockedProducts = await tx.$queryRaw<LockedProductRow[]>`
        SELECT id, name, price, cost_price, stock, is_available
        FROM products
        WHERE id = ANY(${productIds}::uuid[])
        ORDER BY id ASC
        FOR UPDATE
      `;
      const stockMap = new Map(lockedProducts.map((f) => [f.id, f.stock]));

      for (const item of order.items) {
        const before = stockMap.get(item.productId) ?? 0;
        await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: { increment: item.quantity },
            soldCount: { decrement: item.quantity },
            version: { increment: 1 },
          },
        });
        await tx.inventoryTransaction.create({
          data: {
            branchId: order.branchId,
            productId: item.productId,
            orderId: order.id,
            changeAmount: item.quantity,
            stockBefore: before,
            stockAfter: before + item.quantity,
            reason: InventoryTxType.ORDER_CANCEL_RESTORE,
          },
        });
        stockMap.set(item.productId, before + item.quantity);
      }

      if (order.payment && order.payment.status === PaymentStatus.PAID) {
        await tx.payment.update({
          where: { id: order.payment.id },
          data: { status: PaymentStatus.REFUNDED },
        });
        await tx.refund.create({
          data: {
            orderId: order.id,
            paymentId: order.payment.id,
            branchId: order.branchId,
            amount: order.totalAmount,
            reason: reason?.trim() || 'Hủy đơn đã thanh toán',
            status: RefundStatus.PENDING,
            requestedById: actorId,
          },
        });
      }

      await tx.delivery.updateMany({
        where: { orderId: order.id },
        data: { status: DeliveryStatus.FAILED, deliveryNote: reason?.trim() || 'Đơn đã hủy' },
      });

      return tx.order.update({
        where: { id: order.id },
        data: {
          status: OrderStatus.CANCELLED,
          cancelReason: reason?.trim() || 'Hủy đơn hàng',
          cancelledAt: new Date(),
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: OrderStatus.CANCELLED,
              changedById: actorId,
              note: reason?.trim() || 'Đơn hàng đã bị hủy và hoàn trả tồn kho',
            },
          },
        },
        include: this.getOrderInclude(),
      });
    });

    await this.audit.log({
      userId: actorId,
      branchId: updatedOrder.branchId,
      action: 'ORDER_CANCELLED',
      entityType: 'Order',
      entityId: updatedOrder.id,
      metadata: { orderCode: updatedOrder.orderCode, reason: updatedOrder.cancelReason },
    });

    await this.redis.bumpMenuVersion();
    this.orderEvents?.emit({
      type: 'ORDER_CANCELLED',
      orderId: updatedOrder.id,
      orderCode: updatedOrder.orderCode,
      branchId: updatedOrder.branchId,
      status: updatedOrder.status,
      shipperId: updatedOrder.shipperId,
    });
    return updatedOrder;
  }

  // --- Admin & Super Admin Orders (Strict Branch Isolation for ADMIN) ---
  async adminListOrders(
    requester: AuthUser,
    status?: OrderStatus,
    search?: string,
    branchIdParam?: string,
  ) {
    const where: Prisma.OrderWhereInput = {};
    if (requester.role === RoleCode.ADMIN) {
      if (!requester.branchId) throw new ForbiddenException('Admin chưa được gán chi nhánh');
      where.branchId = requester.branchId;
    } else if (branchIdParam) {
      where.branchId = branchIdParam;
    }

    if (status) where.status = status;
    if (search?.trim()) {
      const q = search.trim();
      where.OR = [
        { orderCode: { contains: q, mode: 'insensitive' } },
        { receiverName: { contains: q, mode: 'insensitive' } },
        { receiverPhone: { contains: q, mode: 'insensitive' } },
      ];
    }

    const orders = await this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: this.getOrderInclude(),
    });

    const allowCost = this.canSeeCost(requester.role, requester.permissions);
    return orders.map((o) => this.sanitizeOrderForRole(o, allowCost));
  }

  async adminUpdateStatus(orderId: string, requester: AuthUser, dto: UpdateOrderStatusDto) {
    if (dto.status === OrderStatus.CANCELLED) {
      return this.cancelOrder(orderId, requester, dto.note);
    }

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
    if (requester.role === RoleCode.ADMIN && requester.branchId && order.branchId !== requester.branchId) {
      throw new ForbiddenException('Không thể thao tác đơn của chi nhánh khác');
    }
    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException('Không thể thay đổi trạng thái đơn đã hoàn tất/hủy');
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: dto.status,
        ...(dto.status === OrderStatus.COMPLETED && { deliveredAt: new Date() }),
        statusHistory: {
          create: {
            fromStatus: order.status,
            toStatus: dto.status,
            changedById: requester.id,
            note: dto.note?.trim() || `Cập nhật trạng thái sang ${dto.status}`,
          },
        },
      },
      include: this.getOrderInclude(),
    });

    await this.audit.log({
      userId: requester.id,
      branchId: order.branchId,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'Order',
      entityId: order.id,
      metadata: { orderCode: order.orderCode, from: order.status, to: dto.status },
    });

    this.orderEvents?.emit({
      type: 'ORDER_UPDATED',
      orderId: updated.id,
      orderCode: updated.orderCode,
      branchId: updated.branchId,
      status: updated.status,
      shipperId: updated.shipperId,
    });

    return this.sanitizeOrderForRole(
      updated,
      this.canSeeCost(requester.role, requester.permissions),
    );
  }

  async adminAssignShipper(orderId: string, requester: AuthUser, dto: AssignShipperDto) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
      if (
        requester.role === RoleCode.ADMIN &&
        requester.branchId &&
        order.branchId !== requester.branchId
      ) {
        throw new ForbiddenException('Không thể điều phối đơn của chi nhánh khác');
      }
      if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
        throw new BadRequestException('Đơn hàng không ở trạng thái có thể điều phối');
      }

      const shipper = await tx.user.findFirst({
        where: {
          id: dto.shipperId,
          isActive: true,
          userRoles: { some: { role: { code: RoleCode.SHIPPER } } },
        },
      });
      if (!shipper) {
        throw new NotFoundException('Không tìm thấy nhân viên giao hàng hợp lệ');
      }

      const nextStatus =
        order.status === OrderStatus.PENDING ||
        order.status === OrderStatus.CONFIRMED ||
        order.status === OrderStatus.PREPARING
          ? OrderStatus.READY_FOR_PICKUP
          : order.status;

      await tx.delivery.upsert({
        where: { orderId: order.id },
        update: {
          shipperId: shipper.id,
          status: DeliveryStatus.ASSIGNED,
          vehiclePlate: shipper.vehiclePlate,
          vehicleBrand: shipper.vehicleBrand,
          vehicleColor: shipper.vehicleColor,
          assignedAt: new Date(),
        },
        create: {
          orderId: order.id,
          branchId: order.branchId,
          shipperId: shipper.id,
          status: DeliveryStatus.ASSIGNED,
          vehiclePlate: shipper.vehiclePlate,
          vehicleBrand: shipper.vehicleBrand,
          vehicleColor: shipper.vehicleColor,
        },
      });

      const vehicleDesc = [shipper.vehicleBrand, shipper.vehicleColor, shipper.vehiclePlate]
        .filter(Boolean)
        .join(' · ');

      return tx.order.update({
        where: { id: orderId },
        data: {
          shipperId: shipper.id,
          status: nextStatus,
          assignedAt: new Date(),
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: nextStatus,
              changedById: requester.id,
              note:
                dto.note?.trim() ||
                `Điều phối Shipper ${shipper.fullName}${vehicleDesc ? ` (${vehicleDesc})` : ''}`,
            },
          },
        },
        include: this.getOrderInclude(),
      });
    });

    await this.audit.log({
      userId: requester.id,
      branchId: updated.branchId,
      action: 'ASSIGN_SHIPPER',
      entityType: 'Order',
      entityId: updated.id,
      metadata: { orderCode: updated.orderCode, shipperId: dto.shipperId },
    });

    this.orderEvents?.emit({
      type: 'ORDER_ASSIGNED',
      orderId: updated.id,
      orderCode: updated.orderCode,
      branchId: updated.branchId,
      status: updated.status,
      shipperId: updated.shipperId,
    });

    return this.sanitizeOrderForRole(
      updated,
      this.canSeeCost(requester.role, requester.permissions),
    );
  }

  // --- Shipper Operations ---
  async shipperListAssignedOrders(shipperId: string) {
    const orders = await this.prisma.order.findMany({
      where: {
        shipperId,
        status: { in: [OrderStatus.READY_FOR_PICKUP, OrderStatus.DELIVERING] },
      },
      orderBy: [{ status: 'asc' }, { assignedAt: 'desc' }],
      include: this.getOrderInclude(),
    });
    return orders.map((o) => this.sanitizeOrderForRole(o, false));
  }

  async shipperHistory(shipperId: string) {
    const orders = await this.prisma.order.findMany({
      where: {
        shipperId,
        status: { in: [OrderStatus.COMPLETED, OrderStatus.CANCELLED] },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      include: this.getOrderInclude(),
    });
    return orders.map((o) => this.sanitizeOrderForRole(o, false));
  }

  async shipperPickupOrder(orderId: string, shipperId: string) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order || order.shipperId !== shipperId) {
        throw new NotFoundException('Không tìm thấy đơn giao hàng của bạn');
      }
      if (order.status !== OrderStatus.READY_FOR_PICKUP) {
        throw new BadRequestException('Đơn hàng phải ở trạng thái Chờ Shipper lấy (READY_FOR_PICKUP)');
      }

      await tx.user.update({
        where: { id: shipperId },
        data: { shipperStatus: ShipperStatus.BUSY },
      });

      await tx.delivery.updateMany({
        where: { orderId: order.id },
        data: { status: DeliveryStatus.DELIVERING, pickedUpAt: new Date() },
      });

      return tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.DELIVERING,
          pickedUpAt: new Date(),
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: OrderStatus.DELIVERING,
              changedById: shipperId,
              note: 'Shipper đã nhận món từ bếp và đang giao',
            },
          },
        },
        include: this.getOrderInclude(),
      });
    });

    await this.audit.log({
      userId: shipperId,
      branchId: updated.branchId,
      action: 'SHIPPER_PICKUP',
      entityType: 'Order',
      entityId: updated.id,
      metadata: { orderCode: updated.orderCode },
    });

    this.orderEvents?.emit({
      type: 'ORDER_UPDATED',
      orderId: updated.id,
      orderCode: updated.orderCode,
      branchId: updated.branchId,
      status: updated.status,
      shipperId,
    });

    return this.sanitizeOrderForRole(updated, false);
  }

  async shipperCompleteOrder(
    orderId: string,
    shipperId: string,
    dto: CompleteDeliveryDto,
  ) {
    const completed = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { payment: true },
      });
      if (!order || order.shipperId !== shipperId) {
        throw new NotFoundException('Không tìm thấy đơn giao hàng của bạn');
      }
      if (order.status !== OrderStatus.DELIVERING) {
        throw new BadRequestException('Chỉ có thể hoàn tất đơn đang ở trạng thái DELIVERING');
      }

      if (order.payment && order.payment.status === PaymentStatus.UNPAID) {
        await tx.payment.update({
          where: { id: order.payment.id },
          data: {
            status: PaymentStatus.PAID,
            paidAt: new Date(),
            transactionRef: `COD-${order.orderCode}`,
          },
        });
      }

      await tx.delivery.updateMany({
        where: { orderId: order.id },
        data: {
          status: DeliveryStatus.DELIVERED,
          deliveredAt: new Date(),
          deliveryNote: dto.deliveryNote?.trim() || 'Đã giao hàng thành công',
        },
      });

      const doneOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.COMPLETED,
          deliveredAt: new Date(),
          deliveryNote: dto.deliveryNote?.trim() || 'Đã giao hàng thành công',
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: OrderStatus.COMPLETED,
              changedById: shipperId,
              note: dto.deliveryNote?.trim() || 'Giao hàng thành công',
            },
          },
        },
        include: this.getOrderInclude(),
      });

      const activeRemaining = await tx.order.count({
        where: {
          shipperId,
          status: { in: [OrderStatus.READY_FOR_PICKUP, OrderStatus.DELIVERING] },
        },
      });
      if (activeRemaining === 0) {
        await tx.user.update({
          where: { id: shipperId },
          data: { shipperStatus: ShipperStatus.AVAILABLE },
        });
      }

      return doneOrder;
    });

    await this.audit.log({
      userId: shipperId,
      branchId: completed.branchId,
      action: 'SHIPPER_COMPLETED',
      entityType: 'Order',
      entityId: completed.id,
      metadata: { orderCode: completed.orderCode, deliveryNote: completed.deliveryNote },
    });

    this.orderEvents?.emit({
      type: 'ORDER_UPDATED',
      orderId: completed.id,
      orderCode: completed.orderCode,
      branchId: completed.branchId,
      status: completed.status,
      shipperId,
    });

    return this.sanitizeOrderForRole(completed, false);
  }
}
