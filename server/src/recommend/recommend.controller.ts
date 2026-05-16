import {
  Controller,
  Post,
  Body,
  HttpCode,
  Req,
  Headers,
} from '@nestjs/common';
import { RecommendService } from './recommend.service';
import { HeaderUtils } from 'coze-coding-dev-sdk';

@Controller('recommend')
export class RecommendController {
  constructor(private readonly recommendService: RecommendService) {}

  /**
   * 生成3套穿搭卡片（含穿搭效果图），用于Tinder式左右滑动
   */
  @Post('cards')
  @HttpCode(200)
  async generateOutfitCards(
    @Body() body: { scene: string; scene_type: string; scene_text?: string },
    @Req() req: any,
    @Headers('x-user-id') userId: string,
  ) {
    console.log('穿搭卡片请求 - user_id:', userId, JSON.stringify(body));
    if (!body.scene) {
      return { code: 400, msg: '请提供场景信息', data: null };
    }

    try {
      const customHeaders = HeaderUtils.extractForwardHeaders(req.headers);
      const result = await this.recommendService.generateOutfitCards(
        body.scene,
        body.scene_type || 'tag',
        body.scene_text,
        customHeaders,
        userId || undefined,
      );
      console.log('穿搭卡片生成完成, 方案数:', result.options.length);
      return { code: 200, msg: 'success', data: result };
    } catch (error) {
      console.error('穿搭卡片生成失败:', error);
      return { code: 500, msg: error.message || '推荐生成失败', data: null };
    }
  }
}
