import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  HttpCode,
} from '@nestjs/common';
import { OotdService } from './ootd.service';

@Controller('ootd')
export class OotdController {
  constructor(private readonly ootdService: OotdService) {}

  @Get('today')
  async getTodayOotd(@Query('date') date: string) {
    console.log('获取今日OOTD请求 - date:', date);
    if (!date) {
      return { code: 400, msg: '请提供日期参数', data: null };
    }

    try {
      const result = await this.ootdService.getTodayOotd(date);
      return { code: 200, msg: 'success', data: result };
    } catch (error) {
      console.error('获取今日OOTD失败:', error);
      return { code: 500, msg: error.message || '获取OOTD失败', data: null };
    }
  }

  @Post()
  @HttpCode(200)
  async createOotd(
    @Body()
    body: {
      date: string;
      recommendation_id?: number;
      scene: string;
      clothes_ids: number[];
    },
  ) {
    console.log('创建OOTD请求:', JSON.stringify(body));
    if (!body.date || !body.clothes_ids || body.clothes_ids.length === 0) {
      return { code: 400, msg: '缺少必填字段', data: null };
    }

    try {
      const result = await this.ootdService.createOotd(body);
      console.log('创建OOTD成功:', JSON.stringify(result));
      return { code: 200, msg: 'success', data: result };
    } catch (error) {
      console.error('创建OOTD失败:', error);
      return { code: 500, msg: error.message || '创建OOTD失败', data: null };
    }
  }

  @Get('list')
  async getOotdList(
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
  ) {
    console.log('获取OOTD列表请求 - start:', startDate, 'end:', endDate);
    if (!startDate || !endDate) {
      return { code: 400, msg: '请提供日期范围', data: null };
    }

    try {
      const list = await this.ootdService.getOotdList(startDate, endDate);
      return { code: 200, msg: 'success', data: { list } };
    } catch (error) {
      console.error('获取OOTD列表失败:', error);
      return { code: 500, msg: error.message || '获取OOTD列表失败', data: null };
    }
  }
}
