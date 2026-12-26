import { OrderStatus, PaymentMethod } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class OrderItemInputDto {
  @IsUUID('all', { message: 'foodId phải là UUID hợp lệ' })
  foodId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Số lượng tối thiểu là 1' })
  quantity!: number;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CreateOrderDto {
  @IsOptional()
  @IsUUID('all', { message: 'branchId phải là UUID hợp lệ' })
  branchId?: string;

  @IsOptional()
  @IsString()
  branchCode?: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Vui lòng chọn ít nhất 1 phần ăn' })
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  items!: OrderItemInputDto[];

  @IsOptional()
  @IsString()
  receiverName?: string;

  @IsString({ message: 'Vui lòng nhập số điện thoại' })
  @MinLength(9, { message: 'Số điện thoại tối thiểu 9 chữ số' })
  receiverPhone!: string;

  @IsOptional()
  @IsString()
  deliveryAddress?: string;

  @IsOptional()
  @IsString()
  deliverySlot?: string;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsString()
  promoCode?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CancelOrderDto {
  @IsOptional()
  @IsString()
  reason?: string;

  @IsOptional()
  @IsString()
  token?: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;

  @IsOptional()
  @IsString()
  note?: string;
}

export class AssignShipperDto {
  @IsUUID()
  shipperId!: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CompleteDeliveryDto {
  @IsOptional()
  @IsString()
  deliveryNote?: string;
}
