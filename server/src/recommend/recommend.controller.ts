import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseIntPipe,
  HttpCode,
} from '@nestjs/common';
import { RecommendService } from './recommend.service';

@Controller('recommend')
export class RecommendController {
  constructor(private readonly recommendService: RecommendService) {}

  @Post()
  @HttpCode(200)
  async generateRecommendation(
    @Body() body: { scene: string; scene_type: string; scene_text?: string },
  ) {
    console.log('推荐请求:', JSON.stringify(body));
    if (!body.scene) {
      return { code: 400, msg: '请提供场景信息', data: null };
    }

    try {
      const result = await this.recommendService.generateRecommendation(
        body.scene,
        body.scene_type || 'tag',
        body.scene_text,
      );
      console.log('推荐结果:', JSON.stringify(result));
      return { code: 200, msg: 'success', data: result };
    } catch (error) {
      console.error('推荐失败:', error);
      return { code: 500, msg: error.message || '推荐生成失败', data: null };
    }
  }

  @Get(':id')
  async getRecommendation(@Param('id', ParseIntPipe) id: number) {
    console.log('获取推荐详情请求 - id:', id);
    try {
      const result = await this.recommendService.getRecommendation(id);
      return { code: 200, msg: 'success', data: result };
    } catch (error) {
      console.error('获取推荐详情失败:', error);
      return { code: 500, msg: error.message || '获取推荐详情失败', data: null };
    }
  }

  @Post('feedback')
  @HttpCode(200)
  async submitFeedback(
    @Body() body: { recommendation_id: number; liked: boolean },
  ) {
    console.log('反馈请求:', JSON.stringify(body));
    if (!body.recommendation_id) {
      return { code: 400, msg: '请提供推荐ID', data: null };
    }

    try {
      await this.recommendService.submitFeedback(body.recommendation_id, body.liked);
      return { code: 200, msg: 'success', data: null };
    } catch (error) {
      console.error('提交反馈失败:', error);
      return { code: 500, msg: error.message || '提交反馈失败', data: null };
    }
  }
}
