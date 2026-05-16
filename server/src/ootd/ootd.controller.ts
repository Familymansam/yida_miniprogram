import { Controller, Get, Post, Body, Query, HttpCode, Headers } from '@nestjs/common';
import { OotdService } from './ootd.service';

@Controller('ootd')
export class OotdController {
  constructor(private readonly ootdService: OotdService) {}

  @Get('today')
  async getTodayOotd(
    @Query('date') date: string,
    @Headers('x-user-id') userId: string,
  ) {
    if (!date) {
      return { code: 400, msg: '请提供日期参数', data: null };
    }
    const result = await this.ootdService.getTodayOotd(date, userId);
    return { code: 200, msg: 'success', data: result };
  }

  @Post()
  @HttpCode(200)
  async createOotd(
    @Body() body: { date: string; scene: string; clothes_ids: number[]; recommendation_id?: number },
    @Headers('x-user-id') userId: string,
  ) {
    if (!body.date) {
      return { code: 400, msg: '请提供日期', data: null };
    }
    const result = await this.ootdService.createOotd({
      date: body.date,
      scene: body.scene,
      clothes_ids: body.clothes_ids,
      recommendation_id: body.recommendation_id,
      user_id: userId || undefined,
    });
    return { code: 200, msg: 'success', data: result };
  }

  @Get('list')
  async getOotdList(
    @Query('start_date') startDate: string,
    @Query('end_date') endDate: string,
    @Headers('x-user-id') userId: string,
  ) {
    if (!startDate || !endDate) {
      return { code: 400, msg: '请提供起止日期', data: null };
    }
    const result = await this.ootdService.getOotdList(startDate, endDate, userId);
    return { code: 200, msg: 'success', data: result };
  }
}
