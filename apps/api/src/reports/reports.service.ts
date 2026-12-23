import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ExpenseCategory,
  OrderStatus,
  PaymentStatus,
  Prisma,
  RefundStatus,
  RoleCode,
} from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { AuditService } from '../common/audit.module';
import { AuthUser } from '../common/auth-guards';
import { OrderEventsService } from '../common/order-events.module';
import { PrismaService } from '../prisma/prisma.module';

export type DatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'this_month'
  | 'last_month'
  | 'custom';

export class CreateExpenseDto {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsEnum(ExpenseCategory)
  category!: ExpenseCategory;

  @Type(() => Number)
  @IsInt()
  @Min(1000)
  amount!: number;

  @IsString()
  description!: string;

  @IsOptional()
  @IsString()
  expenseDate?: string;
}

export class ProcessRefundDto {
  @IsEnum(RefundStatus)
  status!: RefundStatus;
}

export class KitchenUpdateOrderDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly orderEvents?: OrderEventsService,
  ) {}

  resolveDateRange(preset: DatePreset = 'today', fromStr?: string, toStr?: string) {
    const now = new Date();
    let start = new Date(now);
    let end = new Date(now);

    if (preset === 'today') {
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (preset === 'yesterday') {
      start.setDate(start.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      end = new Date(start);
      end.setHours(23, 59, 59, 999);
    } else if (preset === 'last_7_days') {
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (preset === 'last_30_days') {
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (preset === 'this_month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (preset === 'last_month') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    } else if (preset === 'custom') {
      if (!fromStr || !toStr) {
        throw new BadRequestException('Vui lòng chọn từ ngày và đến ngày');
      }
      start = new Date(fromStr);
      start.setHours(0, 0, 0, 0);
      end = new Date(toStr);
      end.setHours(23, 59, 59, 999);
    }

    return { start, end };
  }

  async getExecutiveAnalytics(
    requester: AuthUser,
    preset: DatePreset = 'today',
    fromStr?: string,
    toStr?: string,
    branchIdParam?: string,
  ) {
    const { start, end } = this.resolveDateRange(preset, fromStr, toStr);

    const effectiveBranchId =
      requester.role === RoleCode.ADMIN ? requester.branchId : branchIdParam || undefined;

    const orderWhere: Prisma.OrderWhereInput = {
      createdAt: { gte: start, lte: end },
      ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
    };
    const expenseWhere: Prisma.ExpenseWhereInput = {
      expenseDate: { gte: start, lte: end },
      ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
    };

    const [orders, expenses, branches] = await Promise.all([
      this.prisma.order.findMany({
        where: orderWhere,
        select: {
          id: true,
          branchId: true,
          status: true,
          totalAmount: true,
          cogsTotal: true,
        },
      }),
      this.prisma.expense.findMany({
        where: expenseWhere,
        select: { branchId: true, amount: true },
      }),
      this.prisma.branch.findMany({
        where: effectiveBranchId ? { id: effectiveBranchId } : { isActive: true },
        orderBy: { code: 'asc' },
      }),
    ]);

    const activeOrders = orders.filter((o) => o.status !== OrderStatus.CANCELLED);
    const cancelledOrders = orders.filter((o) => o.status === OrderStatus.CANCELLED);

    const totalRevenue = activeOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalCogs = activeOrders.reduce((s, o) => s + o.cogsTotal, 0);
    const totalOperatingExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const grossProfit = totalRevenue - totalCogs;
    const netProfit = grossProfit - totalOperatingExpenses;
    const totalOrders = orders.length;
    const averageOrderValue =
      activeOrders.length > 0 ? Math.round(totalRevenue / activeOrders.length) : 0;
    const cancellationRate =
      totalOrders > 0 ? Number(((cancelledOrders.length / totalOrders) * 100).toFixed(2)) : 0;

    const branchComparison = branches.map((b) => {
      const bOrders = orders.filter((o) => o.branchId === b.id);
      const bActive = bOrders.filter((o) => o.status !== OrderStatus.CANCELLED);
      const bCancelled = bOrders.filter((o) => o.status === OrderStatus.CANCELLED);
      const bRev = bActive.reduce((s, o) => s + o.totalAmount, 0);
      const bCogs = bActive.reduce((s, o) => s + o.cogsTotal, 0);
      const bExp = expenses
        .filter((e) => e.branchId === b.id)
        .reduce((s, e) => s + e.amount, 0);
      const bGross = bRev - bCogs;
      const bNet = bGross - bExp;
      return {
        branchId: b.id,
        branchCode: b.code,
        branchName: b.name,
        totalOrders: bOrders.length,
        cancelledOrders: bCancelled.length,
        cancellationRate:
          bOrders.length > 0
            ? Number(((bCancelled.length / bOrders.length) * 100).toFixed(2))
            : 0,
        revenue: bRev,
        cogs: bCogs,
        operatingExpenses: bExp,
        grossProfit: bGross,
        netProfit: bNet,
        avgOrderValue: bActive.length > 0 ? Math.round(bRev / bActive.length) : 0,
      };
    });

    return {
      period: {
        preset,
        from: start.toISOString(),
        to: end.toISOString(),
      },
      summary: {
        totalRevenue,
        totalCogs,
        totalOperatingExpenses,
        grossProfit,
        netProfit,
        totalOrders,
        activeOrderCount: activeOrders.length,
        cancelledOrders: cancelledOrders.length,
        averageOrderValue,
        cancellationRate,
      },
      branchComparison,
    };
  }

  // --- Accountant Portal ---
  async getAccountantOverview(
    requester: AuthUser,
    preset: DatePreset = 'this_month',
    fromStr?: string,
    toStr?: string,
    branchIdParam?: string,
  ) {
    const analytics = await this.getExecutiveAnalytics(
      requester,
      preset,
      fromStr,
      toStr,
      branchIdParam,
    );
    const { start, end } = this.resolveDateRange(preset, fromStr, toStr);
    const branchWhere = branchIdParam ? { branchId: branchIdParam } : {};

    const [unpaidOrders, purchaseOrders, refunds, expenses, payments] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          ...branchWhere,
          status: { not: OrderStatus.CANCELLED },
          payment: { status: PaymentStatus.UNPAID },
        },
        select: { id: true, orderCode: true, totalAmount: true, receiverName: true, createdAt: true },
      }),
      this.prisma.purchaseOrder.findMany({
        where: branchWhere,
        include: { supplier: true, branch: { select: { code: true, name: true } } },
        orderBy: { orderedAt: 'desc' },
      }),
      this.prisma.refund.findMany({
        where: branchWhere,
        include: {
          order: { select: { orderCode: true, receiverName: true } },
          branch: { select: { code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.expense.findMany({
        where: {
          ...branchWhere,
          expenseDate: { gte: start, lte: end },
        },
        include: { branch: { select: { code: true, name: true } } },
        orderBy: { expenseDate: 'desc' },
        take: 50,
      }),
      this.prisma.payment.findMany({
        where: {
          order: {
            ...branchWhere,
            createdAt: { gte: start, lte: end },
          },
        },
        include: {
          order: {
            select: {
              orderCode: true,
              status: true,
              receiverName: true,
              branch: { select: { code: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 80,
      }),
    ]);

    const receivablesTotal = unpaidOrders.reduce((s, o) => s + o.totalAmount, 0);
    const payablesTotal = purchaseOrders.reduce(
      (s, po) => s + Math.max(0, po.totalAmount - po.paidAmount),
      0,
    );

    return {
      ...analytics,
      receivables: {
        totalAmount: receivablesTotal,
        count: unpaidOrders.length,
        orders: unpaidOrders,
      },
      payables: {
        totalAmount: payablesTotal,
        purchaseOrders,
      },
      refunds,
      expenses,
      payments,
    };
  }

  async createExpense(requester: AuthUser, dto: CreateExpenseDto) {
    const branchId =
      dto.branchId ||
      requester.branchId ||
      (await this.prisma.branch.findFirst({ where: { isActive: true } }))?.id;
    if (!branchId) throw new BadRequestException('Thiếu chi nhánh ghi nhận chi phí');

    const expense = await this.prisma.expense.create({
      data: {
        branchId,
        category: dto.category,
        amount: dto.amount,
        description: dto.description.trim(),
        expenseDate: dto.expenseDate ? new Date(dto.expenseDate) : new Date(),
        createdById: requester.id,
      },
      include: { branch: { select: { code: true, name: true } } },
    });

    await this.audit.log({
      userId: requester.id,
      branchId,
      action: 'CREATE_EXPENSE',
      entityType: 'Expense',
      entityId: expense.id,
      metadata: { category: expense.category, amount: expense.amount },
    });

    return expense;
  }

  async reconcilePayment(requester: AuthUser, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { order: true },
    });
    if (!payment) throw new NotFoundException('Không tìm thấy giao dịch thanh toán');

    const updated = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        reconciled: true,
        reconciledAt: new Date(),
      },
    });

    await this.audit.log({
      userId: requester.id,
      branchId: payment.order.branchId,
      action: 'RECONCILE_PAYMENT',
      entityType: 'Payment',
      entityId: paymentId,
      metadata: { orderCode: payment.order.orderCode, amount: payment.amount },
    });

    return updated;
  }

  async processRefund(requester: AuthUser, refundId: string, dto: ProcessRefundDto) {
    const refund = await this.prisma.refund.findUnique({ where: { id: refundId } });
    if (!refund) throw new NotFoundException('Không tìm thấy yêu cầu hoàn tiền');

    const updated = await this.prisma.refund.update({
      where: { id: refundId },
      data: {
        status: dto.status,
        processedById: requester.id,
        processedAt: new Date(),
      },
    });

    await this.audit.log({
      userId: requester.id,
      branchId: refund.branchId,
      action: 'PROCESS_REFUND',
      entityType: 'Refund',
      entityId: refundId,
      metadata: { status: dto.status, amount: refund.amount },
    });

    return updated;
  }

  async exportFinancialCsv(
    requester: AuthUser,
    preset: DatePreset = 'this_month',
    fromStr?: string,
    toStr?: string,
    branchIdParam?: string,
  ) {
    const data = await this.getAccountantOverview(
      requester,
      preset,
      fromStr,
      toStr,
      branchIdParam,
    );

    const lines: string[] = [
      'CHI_NHANH,SO_DON,DON_HUY,TY_LE_HUY_PCT,DOANH_THU,GIA_VON_COGS,CHI_PHI_VAN_HANH,LOI_NHUAN_GOP,LOI_NHUAN_RONG',
    ];
    for (const b of data.branchComparison) {
      lines.push(
        `"${b.branchName}",${b.totalOrders},${b.cancelledOrders},${b.cancellationRate},${b.revenue},${b.cogs},${b.operatingExpenses},${b.grossProfit},${b.netProfit}`,
      );
    }
    lines.push(
      `"TONG_CONG",${data.summary.totalOrders},${data.summary.cancelledOrders},${data.summary.cancellationRate},${data.summary.totalRevenue},${data.summary.totalCogs},${data.summary.totalOperatingExpenses},${data.summary.grossProfit},${data.summary.netProfit}`,
    );

    return '\uFEFF' + lines.join('\n');
  }

  // --- Kitchen Staff Portal (STRICTLY NO COST / PROFIT DATA!) ---
  async getKitchenDashboard(requester: AuthUser, branchIdParam?: string) {
    const effectiveBranchId =
      requester.role === RoleCode.SUPER_ADMIN
        ? branchIdParam || undefined
        : requester.branchId || undefined;

    if (requester.role === RoleCode.KITCHEN_STAFF && !effectiveBranchId) {
      throw new ForbiddenException('Tài khoản bếp chưa được gán chi nhánh');
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const canViewTodayRevenue =
      requester.role === RoleCode.SUPER_ADMIN ||
      requester.role === RoleCode.ADMIN ||
      requester.permissions.includes('revenue.view_today_only');

    // Explicitly select ONLY non-financial operational fields (never costPrice, unitCost, cogsTotal!)
    const orders = await this.prisma.order.findMany({
      where: {
        ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
        createdAt: { gte: startOfToday },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        orderCode: true,
        status: true,
        deliverySlot: true,
        note: true,
        createdAt: true,
        ...(canViewTodayRevenue ? { totalAmount: true } : {}),
        branch: { select: { id: true, code: true, name: true } },
        items: {
          select: {
            id: true,
            productId: true,
            foodName: true,
            quantity: true,
            note: true,
            product: {
              select: {
                recipe: {
                  select: {
                    prepNotes: true,
                    items: {
                      select: {
                        quantity: true,
                        ingredient: {
                          select: { id: true, sku: true, name: true, unit: true },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    const pendingOrders = orders.filter(
      (o) => o.status === OrderStatus.PENDING || o.status === OrderStatus.CONFIRMED,
    );
    const preparingOrders = orders.filter((o) => o.status === OrderStatus.PREPARING);
    const completedOrders = orders.filter(
      (o) =>
        o.status === OrderStatus.READY_FOR_PICKUP ||
        o.status === OrderStatus.DELIVERING ||
        o.status === OrderStatus.COMPLETED,
    );

    // Aggregate dishes & BOM ingredients needed for active kitchen queue
    const dishMap = new Map<
      string,
      { productId: string; foodName: string; pendingQty: number; preparingQty: number; totalQty: number }
    >();
    const ingMap = new Map<
      string,
      { ingredientId: string; sku: string; name: string; unit: string; totalQty: number }
    >();

    for (const o of [...pendingOrders, ...preparingOrders]) {
      const isPreparing = o.status === OrderStatus.PREPARING;
      for (const item of o.items) {
        const prevDish = dishMap.get(item.productId) || {
          productId: item.productId,
          foodName: item.foodName,
          pendingQty: 0,
          preparingQty: 0,
          totalQty: 0,
        };
        if (isPreparing) prevDish.preparingQty += item.quantity;
        else prevDish.pendingQty += item.quantity;
        prevDish.totalQty += item.quantity;
        dishMap.set(item.productId, prevDish);

        // Aggregate ingredient BOM quantities (without costs!)
        const recipeItems = item.product?.recipe?.items || [];
        for (const ri of recipeItems) {
          const prevIng = ingMap.get(ri.ingredient.id) || {
            ingredientId: ri.ingredient.id,
            sku: ri.ingredient.sku,
            name: ri.ingredient.name,
            unit: ri.ingredient.unit,
            totalQty: 0,
          };
          prevIng.totalQty += Number(ri.quantity) * item.quantity;
          ingMap.set(ri.ingredient.id, prevIng);
        }
      }
    }

    const totalPortionsToPrepare = [...dishMap.values()].reduce((s, d) => s + d.totalQty, 0);

    const todaySalesRevenue = canViewTodayRevenue
      ? orders
          .filter((o) => o.status !== OrderStatus.CANCELLED)
          .reduce((s, o: any) => s + (o.totalAmount || 0), 0)
      : null;

    return {
      canViewTodayRevenue,
      todaySalesRevenue,
      summary: {
        totalOrdersToday: orders.filter((o) => o.status !== OrderStatus.CANCELLED).length,
        totalPortionsToPrepare,
        pendingCount: pendingOrders.length,
        preparingCount: preparingOrders.length,
        completedCount: completedOrders.length,
      },
      dishesToPrepare: [...dishMap.values()].sort((a, b) => b.totalQty - a.totalQty),
      ingredientsNeeded: [...ingMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
      pendingOrders,
      preparingOrders,
      completedOrders,
    };
  }

  async kitchenUpdateOrderStatus(
    requester: AuthUser,
    orderId: string,
    dto: KitchenUpdateOrderDto,
  ) {
    const allowedTargets: OrderStatus[] = [
      OrderStatus.CONFIRMED,
      OrderStatus.PREPARING,
      OrderStatus.READY_FOR_PICKUP,
    ];
    if (!allowedTargets.includes(dto.status)) {
      throw new BadRequestException(
        'Bếp chỉ được chuyển trạng thái sang Đã xác nhận, Đang chế biến hoặc Chờ Shipper lấy',
      );
    }

    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');
    if (
      requester.role === RoleCode.KITCHEN_STAFF &&
      requester.branchId &&
      order.branchId !== requester.branchId
    ) {
      throw new ForbiddenException('Đơn hàng thuộc chi nhánh khác');
    }
    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException('Đơn hàng đã hoàn thành hoặc đã hủy');
    }

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status: dto.status,
        statusHistory: {
          create: {
            fromStatus: order.status,
            toStatus: dto.status,
            changedById: requester.id,
            note: `Bếp cập nhật: ${dto.status}`,
          },
        },
      },
      select: { id: true, orderCode: true, status: true },
    });

    await this.audit.log({
      userId: requester.id,
      branchId: order.branchId,
      action: 'KITCHEN_UPDATE_STATUS',
      entityType: 'Order',
      entityId: order.id,
      metadata: { orderCode: order.orderCode, from: order.status, to: dto.status },
    });

    this.orderEvents?.emit({
      type: 'ORDER_UPDATED',
      orderId: updated.id,
      orderCode: updated.orderCode,
      branchId: order.branchId,
      status: updated.status,
      shipperId: order.shipperId,
    });

    return updated;
  }
}
