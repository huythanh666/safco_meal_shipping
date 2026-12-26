import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../common/auth-guards';
import {
  ChangePasswordDto,
  CreateAddressDto,
  LoginDto,
  RegisterDto,
  UpdateProfileDto,
} from './auth.dto';
import { AuthService } from './auth.service';

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('branches')
  listPublicBranches() {
    return this.authService.listPublicBranches();
  }

  @Get('branches/:codeOrId')
  getPublicBranch(@Param('codeOrId') codeOrId: string) {
    return this.authService.getPublicBranch(codeOrId);
  }

  @Post('auth/register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('auth/login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('auth/me')
  getMe(@CurrentUser() user: AuthUser) {
    return this.authService.getMe(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('auth/profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('auth/password')
  changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('auth/addresses')
  listAddresses(@CurrentUser() user: AuthUser) {
    return this.authService.listAddresses(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('auth/addresses')
  addAddress(@CurrentUser() user: AuthUser, @Body() dto: CreateAddressDto) {
    return this.authService.addAddress(user.id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('auth/addresses/:id')
  deleteAddress(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.authService.deleteAddress(user.id, id);
  }
}
