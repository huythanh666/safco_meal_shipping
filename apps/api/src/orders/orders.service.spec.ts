import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PaymentMethod, RoleCode } from '@prisma/client';
import { OrdersService } from './orders.service';

describe('OrdersService (Idempotency, Concurrency, Guest Order & Branch Isolation)', () => {
  const mockPrisma: any = {
    branch: {
      findFirst: jest.fn().mockResolvedValue({ id: 'branch-q12' }),
    },
    order: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const mockRedis: any = {
    getJson: jest.fn(),
    setJson: jest.fn(),
    acquireLock: jest.fn(),
    releaseLock: jest.fn(),
    bumpMenuVersion: jest.fn(),
  };

  const mockAudit: any = {
    log: jest.fn().mockResolvedValue(undefined),
  };

  let service: OrdersService;

  const sampleDto = {
    items: [{ foodId: '11111111-1111-1111-1111-111111111111', quantity: 1 }],
    receiverName: 'Nguyễn Minh Tuấn',
    receiverPhone: '0908111222',
    deliveryAddress: '123 Lê Văn Khương, Q12',
    deliverySlot: '11:30 - 12:00 (Trưa)',
    paymentMethod: PaymentMethod.COD,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.branch.findFirst.mockResolvedValue({ id: 'branch-q12' });
    service = new OrdersService(mockPrisma, mockRedis, mockAudit);
  });

  it('rejects missing or short Idempotency-Key', async () => {
    await expect(service.createOrder('user-1', '', sampleDto)).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.createOrder('user-1', 'short', sampleDto)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('returns idempotent replay from Redis without hitting DB transaction', async () => {
    const cachedOrder = { id: 'order-1', orderCode: 'SAF-20261221-TEST1' };
    mockRedis.getJson.mockResolvedValueOnce(cachedOrder);

    const res = await service.createOrder('user-1', 'idem-key-12345678', sampleDto);
    expect(res.idempotentReplay).toBe(true);
    expect(res.order).toEqual(cachedOrder);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('blocks rapid double-click when Redis lock is held', async () => {
    mockRedis.getJson.mockResolvedValue(null);
    mockRedis.acquireLock.mockResolvedValue(false);

    await expect(
      service.createOrder('user-1', 'idem-key-12345678', sampleDto),
    ).rejects.toThrow(ConflictException);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects order inside transaction when stock is insufficient and releases lock', async () => {
    mockRedis.getJson.mockResolvedValue(null);
    mockRedis.acquireLock.mockResolvedValue(true);
    mockPrisma.order.findUnique.mockResolvedValue(null);

    mockPrisma.$transaction.mockImplementation(async (cb: any) => {
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([
          {
            id: '11111111-1111-1111-1111-111111111111',
            name: 'Salad Cá Hồi',
            price: 79000,
            cost_price: 41000,
            stock: 0,
            is_available: true,
          },
        ]),
        $executeRaw: jest.fn(),
        order: { create: jest.fn() },
      };
      return cb(tx);
    });

    await expect(
      service.createOrder('user-1', 'idem-key-99999999', sampleDto),
    ).rejects.toThrow(ConflictException);

    expect(mockRedis.releaseLock).toHaveBeenCalledWith(
      'idempotency:lock:user:user-1:idem-key-99999999',
    );
  });

  it('locks products in ascending UUID order, deducts stock, and strips COGS from customer response', async () => {
    mockRedis.getJson.mockResolvedValue(null);
    mockRedis.acquireLock.mockResolvedValue(true);
    mockPrisma.order.findUnique.mockResolvedValue(null);

    const foodA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const foodB = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    let capturedIds: string[] = [];

    mockPrisma.$transaction.mockImplementation(async (cb: any) => {
      const tx = {
        $queryRaw: jest.fn().mockImplementation((_strings: any, ids: string[]) => {
          capturedIds = ids;
          return [
            { id: foodA, name: 'Món A', price: 45000, cost_price: 20000, stock: 5, is_available: true },
            { id: foodB, name: 'Món B', price: 30000, cost_price: 15000, stock: 2, is_available: true },
          ];
        }),
        $executeRaw: jest.fn().mockResolvedValue(1),
        order: {
          create: jest.fn().mockResolvedValue({
            id: 'order-created',
            orderCode: 'SAF-20261221-OK001',
            totalAmount: 90000,
            cogsTotal: 35000,
            items: [
              { id: 'oi-1', productId: foodA, foodName: 'Món A', unitPrice: 45000, unitCost: 20000, quantity: 1, lineTotal: 45000 },
            ],
          }),
        },
      };
      return cb(tx);
    });

    const res = await service.createOrder('user-1', 'idem-key-sorted-lock', {
      ...sampleDto,
      items: [
        { foodId: foodB, quantity: 1 },
        { foodId: foodA, quantity: 1 },
      ],
    });

    expect(res.idempotentReplay).toBe(false);
    expect(capturedIds).toEqual([foodA, foodB]);
    expect((res.order as any).cogsTotal).toBeUndefined();
    expect((res.order as any).items[0].unitCost).toBeUndefined();
    expect(mockRedis.bumpMenuVersion).toHaveBeenCalled();
  });

  it('allows guest patient order without login when only receiverPhone is provided', async () => {
    mockRedis.getJson.mockResolvedValue(null);
    mockRedis.acquireLock.mockResolvedValue(true);
    mockPrisma.order.findUnique.mockResolvedValue(null);

    const foodA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    let createdPayload: any = null;

    mockPrisma.$transaction.mockImplementation(async (cb: any) => {
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([
          { id: foodA, name: 'Cháo Thịt Bằm', price: 40000, cost_price: 18000, stock: 10, is_available: true },
        ]),
        $executeRaw: jest.fn().mockResolvedValue(1),
        order: {
          create: jest.fn().mockImplementation(({ data }: any) => {
            createdPayload = data;
            return {
              id: 'guest-order-1',
              orderCode: data.orderCode,
              userId: null,
              guestAccessToken: data.guestAccessToken,
              totalAmount: data.totalAmount,
              cogsTotal: data.cogsTotal,
              items: [],
            };
          }),
        },
      };
      return cb(tx);
    });

    const res = await service.createOrder(null, 'guest-idem-123456', {
      items: [{ foodId: foodA, quantity: 1 }],
      receiverPhone: '0909 888 777',
    });

    expect(res.idempotentReplay).toBe(false);
    expect(createdPayload.userId).toBeNull();
    expect(createdPayload.requesterKey).toBe('guest:0909888777');
    expect(createdPayload.receiverName).toBe('Bệnh nhân / Khách hàng');
    expect((res.order as any).guestAccessToken).toBeTruthy();
  });

  it('prevents branch ADMIN from viewing an order belonging to another branch', async () => {
    mockPrisma.order.findUnique.mockResolvedValue({
      id: 'order-bd',
      branchId: 'branch-bd',
      userId: 'cust-1',
      items: [],
    });

    await expect(
      service.getOrderDetail('order-bd', {
        id: 'admin-q12',
        email: 'admin@safco.vn',
        fullName: 'Admin Q12',
        role: RoleCode.ADMIN,
        branchId: 'branch-q12',
        branchName: 'Bếp Q12',
        permissions: ['orders.manage'],
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
