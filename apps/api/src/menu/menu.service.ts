import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DiscountType, InventoryTxType, Prisma, RoleCode } from '@prisma/client';
import { createHash } from 'crypto';
import { AuditService } from '../common/audit.module';
import { AuthUser } from '../common/auth-guards';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import {
  CreateCategoryDto,
  CreateFoodDto,
  CreatePromotionDto,
  ListFoodsQueryDto,
  UpdateCategoryDto,
  UpdateFoodDto,
  UpdatePromotionDto,
} from './menu.dto';

function toSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Public-safe select (explicitly omits costPrice)
const PUBLIC_PRODUCT_SELECT = {
  id: true,
  categoryId: true,
  name: true,
  slug: true,
  description: true,
  ingredients: true,
  calories: true,
  price: true,
  originalPrice: true,
  stock: true,
  soldCount: true,
  imageUrl: true,
  tags: true,
  isFeatured: true,
  isAvailable: true,
  category: { select: { id: true, name: true, slug: true, icon: true } },
};

@Injectable()
export class MenuService {
  private readonly CATEGORIES_TTL = 300;
  private readonly FOODS_LIST_TTL = 60;
  private readonly FOOD_DETAIL_TTL = 60;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  async getCategories(): Promise<{ data: unknown[]; cacheHit: boolean }> {
    const version = await this.redis.getMenuVersion();
    const cacheKey = `menu:categories:v${version}`;

    const cached = await this.redis.getJson<unknown[]>(cacheKey);
    if (cached) {
      return { data: cached, cacheHit: true };
    }

    const categories = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: {
          select: { products: { where: { isAvailable: true } } },
        },
      },
    });

    const formatted = categories.map((c) => ({
      ...c,
      _count: { foods: c._count.products },
    }));

    await this.redis.setJson(cacheKey, formatted, this.CATEGORIES_TTL);
    return { data: formatted, cacheHit: false };
  }

  async getFoods(query: ListFoodsQueryDto): Promise<{
    data: { items: unknown[]; total: number; page: number; limit: number; totalPages: number };
    cacheHit: boolean;
  }> {
    const version = await this.redis.getMenuVersion();
    const filterHash = createHash('sha1').update(JSON.stringify(query)).digest('hex').slice(0, 16);
    const cacheKey = `menu:foods:v${version}:${filterHash}`;

    const cached = await this.redis.getJson<{
      items: unknown[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(cacheKey);
    if (cached) {
      return { data: cached, cacheHit: true };
    }

    const page = query.page || 1;
    const limit = Math.min(query.limit || 24, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.ProductWhereInput = {
      isAvailable: true,
    };

    if (query.category && query.category !== 'all') {
      where.category = { slug: query.category };
    }

    if (query.featured === 'true') {
      where.isFeatured = true;
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
      ];
    }

    let orderBy: Prisma.ProductOrderByWithRelationInput[] = [
      { isFeatured: 'desc' },
      { soldCount: 'desc' },
    ];
    if (query.sort === 'price_asc') orderBy = [{ price: 'asc' }];
    if (query.sort === 'price_desc') orderBy = [{ price: 'desc' }];
    if (query.sort === 'popular') orderBy = [{ soldCount: 'desc' }];

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        select: PUBLIC_PRODUCT_SELECT,
      }),
      this.prisma.product.count({ where }),
    ]);

    const result = {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };

    await this.redis.setJson(cacheKey, result, this.FOODS_LIST_TTL);
    return { data: result, cacheHit: false };
  }

  async getFoodDetail(idOrSlug: string): Promise<{ data: unknown; cacheHit: boolean }> {
    const version = await this.redis.getMenuVersion();
    const cacheKey = `menu:food:v${version}:${idOrSlug}`;

    const cached = await this.redis.getJson<unknown>(cacheKey);
    if (cached) {
      return { data: cached, cacheHit: true };
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const product = await this.prisma.product.findFirst({
      where: isUuid ? { id: idOrSlug } : { slug: idOrSlug },
      select: PUBLIC_PRODUCT_SELECT,
    });

    if (!product) {
      throw new NotFoundException('Không tìm thấy món ăn');
    }

    await this.redis.setJson(cacheKey, product, this.FOOD_DETAIL_TTL);
    return { data: product, cacheHit: false };
  }

  async validatePromotion(code: string, subtotal: number, branchId?: string) {
    const cleanCode = code.trim().toUpperCase();
    const promo = await this.prisma.promotion.findUnique({ where: { code: cleanCode } });
    if (!promo || !promo.isActive) {
      throw new BadRequestException('Mã khuyến mãi không tồn tại hoặc đã hết hạn');
    }
    if (promo.endsAt && promo.endsAt < new Date()) {
      throw new BadRequestException('Mã khuyến mãi đã hết hạn');
    }
    if (promo.branchId && branchId && promo.branchId !== branchId) {
      throw new BadRequestException('Mã khuyến mãi này chỉ áp dụng tại chi nhánh khác');
    }
    if (subtotal < promo.minOrderAmount) {
      throw new BadRequestException(
        `Đơn hàng tối thiểu ${promo.minOrderAmount.toLocaleString('vi-VN')}đ để dùng mã ${cleanCode}`,
      );
    }

    const discountAmount =
      promo.discountType === DiscountType.PERCENTAGE
        ? Math.floor((subtotal * promo.discountValue) / 100)
        : Math.min(subtotal, promo.discountValue);

    return {
      promotionId: promo.id,
      code: promo.code,
      name: promo.name,
      discountAmount,
    };
  }

  // --- Admin Operations ---
  async adminListFoods(user: AuthUser) {
    const canViewCost =
      user.role === RoleCode.SUPER_ADMIN || user.permissions.includes('profit.view');
    const items = await this.prisma.product.findMany({
      orderBy: [{ createdAt: 'desc' }],
      include: {
        category: { select: { id: true, name: true, slug: true, icon: true } },
      },
    });
    if (!canViewCost) {
      return items.map(({ costPrice: _omit, ...rest }) => rest);
    }
    return items;
  }

  async adminCreateFood(user: AuthUser, dto: CreateFoodDto) {
    const slug = dto.slug?.trim() || `${toSlug(dto.name)}-${Date.now().toString().slice(-4)}`;
    const existing = await this.prisma.product.findUnique({ where: { slug }, select: { id: true } });
    if (existing) {
      throw new ConflictException('Slug món ăn đã tồn tại');
    }

    const defaultBranch =
      user.branchId ||
      (await this.prisma.branch.findFirst({ where: { isActive: true } }))?.id;

    const created = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          categoryId: dto.categoryId,
          name: dto.name.trim(),
          slug,
          description: dto.description.trim(),
          ingredients: dto.ingredients?.trim() || null,
          calories: dto.calories ?? null,
          price: dto.price,
          originalPrice: dto.originalPrice ?? null,
          costPrice: dto.costPrice ?? Math.round(dto.price * 0.45),
          stock: dto.stock,
          imageUrl: dto.imageUrl.trim(),
          tags: dto.tags ?? [],
          isFeatured: dto.isFeatured ?? false,
          isAvailable: dto.isAvailable ?? true,
        },
        include: { category: true },
      });

      if (dto.stock > 0 && defaultBranch) {
        await tx.inventoryTransaction.create({
          data: {
            branchId: defaultBranch,
            productId: product.id,
            changeAmount: dto.stock,
            stockBefore: 0,
            stockAfter: dto.stock,
            reason: InventoryTxType.ADMIN_ADJUST,
          },
        });
      }
      return product;
    });

    await this.audit.log({
      userId: user.id,
      branchId: user.branchId,
      action: 'CREATE_PRODUCT',
      entityType: 'Product',
      entityId: created.id,
      metadata: { name: created.name, price: created.price, stock: created.stock },
    });

    await this.redis.bumpMenuVersion();
    return created;
  }

  async adminUpdateFood(user: AuthUser, id: string, dto: UpdateFoodDto) {
    const defaultBranch =
      user.branchId ||
      (await this.prisma.branch.findFirst({ where: { isActive: true } }))?.id;

    const updated = await this.prisma.$transaction(async (tx) => {
      const current = await tx.product.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Không tìm thấy món ăn');

      const product = await tx.product.update({
        where: { id },
        data: {
          ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
          ...(dto.name !== undefined && { name: dto.name.trim() }),
          ...(dto.description !== undefined && { description: dto.description.trim() }),
          ...(dto.ingredients !== undefined && { ingredients: dto.ingredients.trim() }),
          ...(dto.calories !== undefined && { calories: dto.calories }),
          ...(dto.price !== undefined && { price: dto.price }),
          ...(dto.originalPrice !== undefined && { originalPrice: dto.originalPrice }),
          ...(dto.costPrice !== undefined && { costPrice: dto.costPrice }),
          ...(dto.stock !== undefined && { stock: dto.stock }),
          ...(dto.imageUrl !== undefined && { imageUrl: dto.imageUrl.trim() }),
          ...(dto.tags !== undefined && { tags: dto.tags }),
          ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
          ...(dto.isAvailable !== undefined && { isAvailable: dto.isAvailable }),
          version: { increment: 1 },
        },
        include: { category: true },
      });

      if (dto.stock !== undefined && dto.stock !== current.stock && defaultBranch) {
        await tx.inventoryTransaction.create({
          data: {
            branchId: defaultBranch,
            productId: id,
            changeAmount: dto.stock - current.stock,
            stockBefore: current.stock,
            stockAfter: dto.stock,
            reason: InventoryTxType.ADMIN_ADJUST,
          },
        });
      }
      return product;
    });

    await this.audit.log({
      userId: user.id,
      branchId: user.branchId,
      action: 'UPDATE_PRODUCT',
      entityType: 'Product',
      entityId: id,
      metadata: dto,
    });

    await this.redis.bumpMenuVersion();
    return updated;
  }

  async adminAdjustStock(user: AuthUser, id: string, newStock: number) {
    return this.adminUpdateFood(user, id, { stock: newStock });
  }

  async adminDeleteFood(user: AuthUser, id: string) {
    const orderItemsCount = await this.prisma.orderItem.count({ where: { productId: id } });
    if (orderItemsCount > 0) {
      const disabled = await this.prisma.product.update({
        where: { id },
        data: { isAvailable: false, stock: 0 },
      });
      await this.redis.bumpMenuVersion();
      return { deleted: false, disabled: true, food: disabled };
    }

    await this.prisma.product.delete({ where: { id } });
    await this.audit.log({
      userId: user.id,
      branchId: user.branchId,
      action: 'DELETE_PRODUCT',
      entityType: 'Product',
      entityId: id,
    });
    await this.redis.bumpMenuVersion();
    return { deleted: true };
  }

  async adminCreateCategory(dto: CreateCategoryDto) {
    const slug = toSlug(dto.name);
    const created = await this.prisma.category.create({
      data: {
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim() || null,
        icon: dto.icon?.trim() || '🍱',
        sortOrder: dto.sortOrder ?? 10,
      },
    });
    await this.redis.bumpMenuVersion();
    return created;
  }

  async adminUpdateCategory(id: string, dto: UpdateCategoryDto) {
    const cat = await this.prisma.category.findUnique({ where: { id } });
    if (!cat) throw new NotFoundException('Không tìm thấy danh mục');
    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.description !== undefined && { description: dto.description.trim() }),
        ...(dto.icon !== undefined && { icon: dto.icon.trim() }),
        ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
    await this.redis.bumpMenuVersion();
    return updated;
  }

  async adminDeleteCategory(id: string) {
    const prodCount = await this.prisma.product.count({ where: { categoryId: id } });
    if (prodCount > 0) {
      throw new ConflictException(`Danh mục đang chứa ${prodCount} món ăn, vui lòng chuyển hoặc xóa món trước.`);
    }
    await this.prisma.category.delete({ where: { id } });
    await this.redis.bumpMenuVersion();
    return { deleted: true };
  }

  // --- Promotions ---
  async adminListPromotions(user: AuthUser) {
    const where: Prisma.PromotionWhereInput =
      user.role === RoleCode.ADMIN && user.branchId
        ? { OR: [{ branchId: user.branchId }, { branchId: null }] }
        : {};
    return this.prisma.promotion.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: { branch: { select: { id: true, code: true, name: true } } },
    });
  }

  async adminCreatePromotion(user: AuthUser, dto: CreatePromotionDto) {
    const branchId = user.role === RoleCode.ADMIN ? user.branchId : dto.branchId ?? null;
    const code = dto.code.trim().toUpperCase();
    const created = await this.prisma.promotion.create({
      data: {
        code,
        name: dto.name.trim(),
        discountType: dto.discountType,
        discountValue: dto.discountValue,
        minOrderAmount: dto.minOrderAmount ?? 0,
        branchId,
      },
      include: { branch: { select: { id: true, code: true, name: true } } },
    });
    await this.audit.log({
      userId: user.id,
      branchId,
      action: 'CREATE_PROMOTION',
      entityType: 'Promotion',
      entityId: created.id,
      metadata: { code: created.code },
    });
    return created;
  }

  async adminTogglePromotion(user: AuthUser, id: string) {
    const promo = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promo) throw new NotFoundException('Không tìm thấy khuyến mãi');
    if (user.role === RoleCode.ADMIN && promo.branchId && promo.branchId !== user.branchId) {
      throw new BadRequestException('Không thể sửa khuyến mãi của chi nhánh khác');
    }
    return this.prisma.promotion.update({
      where: { id },
      data: { isActive: !promo.isActive },
    });
  }

  async adminUpdatePromotion(user: AuthUser, id: string, dto: UpdatePromotionDto) {
    const promo = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promo) throw new NotFoundException('Không tìm thấy khuyến mãi');
    if (user.role === RoleCode.ADMIN && promo.branchId && promo.branchId !== user.branchId) {
      throw new BadRequestException('Không thể sửa khuyến mãi của chi nhánh khác');
    }
    return this.prisma.promotion.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name.trim() }),
        ...(dto.discountType !== undefined && { discountType: dto.discountType }),
        ...(dto.discountValue !== undefined && { discountValue: dto.discountValue }),
        ...(dto.minOrderAmount !== undefined && { minOrderAmount: dto.minOrderAmount }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async adminDeletePromotion(user: AuthUser, id: string) {
    const promo = await this.prisma.promotion.findUnique({ where: { id } });
    if (!promo) throw new NotFoundException('Không tìm thấy khuyến mãi');
    if (user.role === RoleCode.ADMIN && promo.branchId && promo.branchId !== user.branchId) {
      throw new BadRequestException('Không thể xóa khuyến mãi của chi nhánh khác');
    }
    const orderCount = await this.prisma.order.count({ where: { promotionId: id } });
    if (orderCount > 0) {
      await this.prisma.promotion.update({ where: { id }, data: { isActive: false } });
      return { deleted: false, disabled: true };
    }
    await this.prisma.promotion.delete({ where: { id } });
    await this.audit.log({
      userId: user.id,
      branchId: user.branchId,
      action: 'DELETE_PROMOTION',
      entityType: 'Promotion',
      entityId: id,
      metadata: { code: promo.code },
    });
    return { deleted: true };
  }
}
