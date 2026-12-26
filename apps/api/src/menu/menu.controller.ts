import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { RoleCode } from '@prisma/client';
import type { Response } from 'express';
import {
  AuthUser,
  CurrentUser,
  JwtAuthGuard,
  RequirePermissions,
  Roles,
  RolesGuard,
} from '../common/auth-guards';
import {
  AdjustStockDto,
  CreateCategoryDto,
  CreateFoodDto,
  CreatePromotionDto,
  ListFoodsQueryDto,
  UpdateCategoryDto,
  UpdateFoodDto,
  UpdatePromotionDto,
} from './menu.dto';
import { MenuService } from './menu.service';

@Controller()
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get('menu/categories')
  async getCategories(@Res({ passthrough: true }) res: Response) {
    const { data, cacheHit } = await this.menuService.getCategories();
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    return data;
  }

  @Get('menu/foods')
  async getFoods(@Query() query: ListFoodsQueryDto, @Res({ passthrough: true }) res: Response) {
    const { data, cacheHit } = await this.menuService.getFoods(query);
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    return data;
  }

  @Get('menu/foods/:idOrSlug')
  async getFoodDetail(
    @Param('idOrSlug') idOrSlug: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { data, cacheHit } = await this.menuService.getFoodDetail(idOrSlug);
    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    return data;
  }

  @Get('menu/promotions/validate')
  validatePromotion(
    @Query('code') code: string,
    @Query('subtotal') subtotal: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.menuService.validatePromotion(code || '', Number(subtotal || 0), branchId);
  }

  // Admin & Super Admin Food Management
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @Get('admin/foods')
  adminListFoods(@CurrentUser() user: AuthUser) {
    return this.menuService.adminListFoods(user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Post('admin/foods')
  adminCreateFood(@CurrentUser() user: AuthUser, @Body() dto: CreateFoodDto) {
    return this.menuService.adminCreateFood(user, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Patch('admin/foods/:id')
  adminUpdateFood(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateFoodDto,
  ) {
    return this.menuService.adminUpdateFood(user, id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Patch('admin/foods/:id/stock')
  adminAdjustStock(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AdjustStockDto,
  ) {
    return this.menuService.adminAdjustStock(user, id, dto.stock);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Delete('admin/foods/:id')
  adminDeleteFood(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.menuService.adminDeleteFood(user, id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Post('admin/uploads/cloudinary-signature')
  createCloudinarySignature() {
    let cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    let apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    let apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    const rawUrl = process.env.CLOUDINARY_URL?.trim();
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        cloudName = cloudName || parsed.hostname;
        apiKey = apiKey || decodeURIComponent(parsed.username);
        apiSecret = apiSecret || decodeURIComponent(parsed.password);
      } catch {
        throw new ServiceUnavailableException('Cấu hình CLOUDINARY_URL trên máy chủ không hợp lệ.');
      }
    }

    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException(
        'Máy chủ chưa cấu hình CLOUDINARY_URL để tải ảnh lên Cloudinary.',
      );
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = 'safco-foods';
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;
    const signature = createHash('sha1').update(`${paramsToSign}${apiSecret}`).digest('hex');

    return {
      cloudName,
      apiKey,
      timestamp,
      folder,
      signature,
    };
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Post('admin/categories')
  adminCreateCategory(@Body() dto: CreateCategoryDto) {
    return this.menuService.adminCreateCategory(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Patch('admin/categories/:id')
  adminUpdateCategory(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.menuService.adminUpdateCategory(id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('foods.manage')
  @Delete('admin/categories/:id')
  adminDeleteCategory(@Param('id') id: string) {
    return this.menuService.adminDeleteCategory(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @Get('admin/promotions')
  adminListPromotions(@CurrentUser() user: AuthUser) {
    return this.menuService.adminListPromotions(user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('promotions.manage')
  @Post('admin/promotions')
  adminCreatePromotion(@CurrentUser() user: AuthUser, @Body() dto: CreatePromotionDto) {
    return this.menuService.adminCreatePromotion(user, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('promotions.manage')
  @Patch('admin/promotions/:id/toggle')
  adminTogglePromotion(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.menuService.adminTogglePromotion(user, id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('promotions.manage')
  @Patch('admin/promotions/:id')
  adminUpdatePromotion(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdatePromotionDto,
  ) {
    return this.menuService.adminUpdatePromotion(user, id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleCode.SUPER_ADMIN, RoleCode.ADMIN)
  @RequirePermissions('promotions.manage')
  @Delete('admin/promotions/:id')
  adminDeletePromotion(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.menuService.adminDeletePromotion(user, id);
  }
}
