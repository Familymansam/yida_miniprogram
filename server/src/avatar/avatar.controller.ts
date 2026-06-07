// @ts-nocheck
import { Controller, Post, Get, UseInterceptors, UploadedFile, Req, Body } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AvatarService } from './avatar.service';

@Controller('avatar')
export class AvatarController {
  constructor(private readonly avatarService: AvatarService) {}

  @Post('create')
  @UseInterceptors(FileInterceptor('file'))
  async createAvatar(@Req() req: any, @UploadedFile() file: Express.Multer.File) {
    if (!file) {
      return { code: 400, msg: '请上传照片', data: null };
    }
    const result = await this.avatarService.createAvatar(req, file);
    return { code: 200, msg: '虚拟形象创建成功', data: result };
  }

  @Post('action')
  async switchAction(@Req() req: any, @Body() body: { action: string }) {
    if (!body.action) {
      return { code: 400, msg: '请指定动作类型', data: null };
    }
    const result = await this.avatarService.switchAction(req, body.action);
    return { code: 200, msg: '动作切换成功', data: result };
  }

  @Get()
  async getAvatar(@Req() req: any) {
    const result = await this.avatarService.getAvatar(req);
    return { code: 200, msg: 'success', data: result };
  }
}
