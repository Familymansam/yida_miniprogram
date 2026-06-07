// @ts-nocheck
import { Controller, Post, Get, UseInterceptors, UploadedFile, Headers, Body } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AvatarService } from './avatar.service';

@Controller('avatar')
export class AvatarController {
  constructor(private readonly avatarService: AvatarService) {}

  /** 快速上传照片（仅上传到TOS，返回URL），避免 uploadFile 超时 */
  @Post('upload-photo')
  @UseInterceptors(FileInterceptor('file'))
  async uploadPhoto(
    @Headers('x-user-id') userId: string,
    @UploadedFile() file: Express.Multer.File
  ) {
    if (!file) {
      return { code: 400, msg: '请上传照片', data: null };
    }
    if (!userId) {
      return { code: 401, msg: '请先登录', data: null };
    }
    const url = await this.avatarService.uploadUserPhoto(userId, file);
    return { code: 200, msg: '照片上传成功', data: { photo_url: url } };
  }

  /** 根据已上传的照片URL生成虚拟形象（通过 request 调用，超时更长） */
  @Post('create')
  async createAvatar(
    @Headers('x-user-id') userId: string,
    @Body() body: { photo_url: string }
  ) {
    if (!body.photo_url) {
      return { code: 400, msg: '请提供照片URL', data: null };
    }
    if (!userId) {
      return { code: 401, msg: '请先登录', data: null };
    }
    const result = await this.avatarService.createAvatarFromUrl(userId, body.photo_url);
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
