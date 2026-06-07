import {
  Controller,
  Get,
  Post,
  Param,
  Headers,
  Body,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SeedanceService } from './seedance.service';
import { S3Storage } from 'coze-coding-dev-sdk';

@Controller('avatar')
export class AvatarController {
  private readonly logger = new Logger(AvatarController.name);
  private readonly storage = new S3Storage();

  constructor(private readonly seedanceService: SeedanceService) {}

  /** 上传照片到 TOS，返回 photo_url */
  @Post('upload-photo')
  @UseInterceptors(FileInterceptor('file'))
  async uploadPhoto(
    @UploadedFile() file: Express.Multer.File,
    @Headers('x-user-id') userId: string,
  ) {
    if (!userId) {
      throw new BadRequestException('请先登录');
    }
    if (!file) {
      throw new BadRequestException('请选择一张照片');
    }

    const fileContent = file.buffer;
    const fileName = `avatars/user_photos/${userId}_${Date.now()}_${file.originalname || 'photo.jpg'}`;

    console.log(`[Avatar] Uploading photo for user ${userId}, size: ${fileContent.length}`);

    await this.storage.uploadFile({
      fileContent,
      fileName,
      contentType: file.mimetype || 'image/jpeg',
    });

    const photoUrl = await this.storage.generatePresignedUrl({
      key: fileName,
      expireTime: 3600 * 24 * 365, // 1 year
    });

    console.log(`[Avatar] Photo uploaded: ${photoUrl}`);

    return {
      code: 200,
      msg: '上传成功',
      data: { photo_url: photoUrl },
    };
  }

  /** 创建视频生成任务 */
  @Post('video-tasks')
  async createVideoTask(
    @Body() body: { photo_url: string; action?: string },
    @Headers('x-user-id') userId: string,
  ) {
    if (!userId) {
      throw new BadRequestException('请先登录');
    }
    if (!body.photo_url) {
      throw new BadRequestException('请先上传照片');
    }

    const action = body.action || 'smile';
    if (!this.seedanceService.isValidAction(action)) {
      throw new BadRequestException(
        `不支持的动作类型: ${action}，可选: ${this.seedanceService.getActions().join(', ')}`,
      );
    }

    console.log(
      `[Avatar] Creating video task for user ${userId}, action: ${action}`,
    );

    const result = await this.seedanceService.createVideoTask(
      userId,
      body.photo_url,
      action,
    );

    return {
      code: 200,
      msg: '任务已提交',
      data: result,
    };
  }

  /** 查询视频任务状态 */
  @Get('video-tasks/:id')
  async queryVideoTask(
    @Param('id') id: string,
    @Headers('x-user-id') userId: string,
  ) {
    if (!userId) {
      throw new BadRequestException('请先登录');
    }

    const result = await this.seedanceService.queryVideoTask(userId, id);

    return {
      code: 200,
      msg: '查询成功',
      data: result,
    };
  }

  /** 获取用户所有视频 */
  @Get('videos')
  async getUserVideos(@Headers('x-user-id') userId: string) {
    if (!userId) {
      throw new BadRequestException('请先登录');
    }

    const videos = await this.seedanceService.getUserVideos(userId);

    return {
      code: 200,
      msg: '查询成功',
      data: { videos },
    };
  }

  /** 兼容旧接口：创建虚拟形象（生成静态参考图） */
  @Post('create')
  async createAvatar(
    @Body() body: { photo_url: string },
    @Headers('x-user-id') userId: string,
  ) {
    if (!userId) {
      throw new BadRequestException('请先登录');
    }
    if (!body.photo_url) {
      throw new BadRequestException('请先上传照片');
    }

    console.log(`[Avatar] Creating avatar image for user ${userId}`);

    const imageUrl = await this.seedanceService.generateAvatarImage(
      body.photo_url,
    );

    return {
      code: 200,
      msg: '形象生成成功',
      data: { avatar_image_url: imageUrl },
    };
  }
}
