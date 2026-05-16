import { Controller, Post, Body, HttpCode, Headers } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * 登录/注册
   * - code: 微信小程序登录凭证（优先）
   * - device_id: 设备唯一标识（降级方案）
   */
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() body: { code?: string; device_id?: string },
    @Headers() headers: Record<string, string>,
  ) {
    const userIdHeader = headers['x-user-id'];
    const { code, device_id } = body;

    console.log('登录请求 - code:', code ? '有' : '无', 'device_id:', device_id ? '有' : '无', 'x-user-id:', userIdHeader ? '有' : '无');

    try {
      // 如果header中已有user_id且有效，直接返回
      if (userIdHeader) {
        const userId = await this.authService.getOrCreateUser(userIdHeader);
        if (userId === userIdHeader) {
          return { code: 200, msg: 'success', data: { user_id: userId, is_new: false } };
        }
      }

      // 优先使用微信code
      if (code) {
        const result = await this.authService.loginByWxCode(code);
        return { code: 200, msg: 'success', data: result };
      }

      // 降级使用device_id
      if (device_id) {
        const result = await this.authService.loginByDeviceId(device_id);
        return { code: 200, msg: 'success', data: result };
      }

      return { code: 400, msg: '请提供code或device_id', data: null };
    } catch (error) {
      console.error('登录失败:', error);
      return { code: 500, msg: error.message || '登录失败', data: null };
    }
  }
}
