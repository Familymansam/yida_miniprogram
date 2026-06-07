// @ts-nocheck
import { Controller, Post, Get, UseInterceptors, UploadedFile, Headers, Body } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AvatarService } from './avatar.service';

@Controller('avatar')
export class AvatarController {
  constructor(private readonly avatarService: AvatarService) {}

  @Post('create')
  @UseInterceptors(FileInterceptor('file'))
  async createAvatar(
    @Headers('x-user-id') userId: string,
    @UploadedFile() file: Express.Multer.File
  ) {
    if (!file) {
      return { code: 400, msg: '请上传照片', data: null };
    }
    if (!userId) {
      return { code: 401, msg: '请先登录', data: null };
    }
    const result = await this.avatarService.createAvatar(userId, file);
    return { code: 200, msg: '虚拟形象创建成功', data: result };
  }

  @Post('action')
  async switchAction(
    @Headers('x-user-id') userId: string,
    @Body() body: { action: string }
  ) {
    if (!userId) {
      return { code: 401, msg: '请先登录', data: null };
    }
    if (!body.action) {
      return { code: 400, msg: '请指定动作类型', data: null };
    }
    const result = await this.avatarService.switchAction(userId, body.action);
    return { code: 200, msg: '动作切换成功', data: result };
  }

  @Get()
  async getAvatar(@Headers('x-user-id') userId: string) {
    if (!userId) {
      return { code: 401, msg: '请先登录', data: null };
    }
    const result = await this.avatarService.getAvatar(userId);
    return { code: 200, msg: 'success', data: result };
  }
}
