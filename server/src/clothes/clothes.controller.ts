import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UploadedFile,
  UseInterceptors,
  HttpCode,
  ParseIntPipe,
  Req,
  Headers,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ClothesService } from './clothes.service';
import { HeaderUtils } from 'coze-coding-dev-sdk';

@Controller('clothes')
export class ClothesController {
  constructor(private readonly clothesService: ClothesService) {}

  @Post('upload')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file'))
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    console.log('上传图片请求 - 文件名:', file?.originalname, '大小:', file?.size, '类型:', file?.mimetype);
    if (!file) {
      return { code: 400, msg: '请选择图片', data: null };
    }

    const result = await this.clothesService.uploadImage(file);
    console.log('上传成功 - URL:', result.url, 'Key:', result.key);
    return { code: 200, msg: 'success', data: { url: result.url, key: result.key } };
  }

  @Post('recognize')
  @HttpCode(200)
  async recognizeClothes(@Body() body: { image_url: string }) {
    console.log('AI识别请求 - image_url:', body.image_url);
    if (!body.image_url) {
      return { code: 400, msg: '请提供图片URL', data: null };
    }

    const result = await this.clothesService.recognizeClothes(body.image_url);
    console.log('AI识别结果:', JSON.stringify(result));
    return { code: 200, msg: 'success', data: result };
  }

  @Post('product-image')
  @HttpCode(200)
  async generateProductImage(
    @Body() body: { description: string; category: string; name: string },
    @Req() req: any,
  ) {
    console.log('生成白底图请求 - category:', body.category, 'name:', body.name, 'description:', body.description?.substring(0, 100));
    if (!body.description && !body.name) {
      return { code: 400, msg: '请提供衣物描述或名称', data: null };
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(req.headers as Record<string, string>);
    const result = await this.clothesService.generateProductImage(
      body.description || '',
      body.category || 'top',
      body.name || '',
      customHeaders,
    );
    return { code: 200, msg: 'success', data: { url: result.url, key: result.key } };
  }

  @Post()
  @HttpCode(200)
  async createClothes(
    @Body()
    body: {
      name: string;
      category: string;
      image_url: string;
      image_key?: string;
      color_tags: string[];
      season_tags: string[];
      style_tags: string[];
      brand: string;
    },
    @Headers('x-user-id') userId: string,
  ) {
    console.log('创建衣物请求 - user_id:', userId, JSON.stringify(body));
    if (!body.name || !body.category || !body.image_url) {
      return { code: 400, msg: '缺少必填字段', data: null };
    }

    const result = await this.clothesService.createClothes({
      name: body.name,
      category: body.category,
      image_url: body.image_url,
      image_key: body.image_key || '',
      color_tags: body.color_tags || [],
      season_tags: body.season_tags || [],
      style_tags: body.style_tags || [],
      brand: body.brand || '',
      user_id: userId || undefined,
    });
    console.log('创建衣物成功:', JSON.stringify(result));
    return { code: 200, msg: 'success', data: result };
  }

  @Post('batch')
  @HttpCode(200)
  async batchCreateClothes(
    @Body()
    body: {
      items: {
        name: string;
        category: string;
        image_url: string;
        image_key?: string;
        color_tags: string[];
        season_tags: string[];
        style_tags: string[];
        brand: string;
      }[];
    },
    @Headers('x-user-id') userId: string,
  ) {
    console.log('批量创建衣物请求 - user_id:', userId, 'items:', body.items?.length);
    if (!body.items || !Array.isArray(body.items) || body.items.length === 0) {
      return { code: 400, msg: '请提供衣物列表', data: null };
    }

    const results: any[] = [];
    const errors: { index: number; msg: string }[] = [];    

    for (let i = 0; i < body.items.length; i++) {
      const item = body.items[i];
      try {
        if (!item.name || !item.category || !item.image_url) {
          errors.push({ index: i, msg: '缺少必填字段' });
          continue;
        }
        const result = await this.clothesService.createClothes({
          name: item.name,
          category: item.category,
          image_url: item.image_url,
          image_key: item.image_key || '',
          color_tags: item.color_tags || [],
          season_tags: item.season_tags || [],
          style_tags: item.style_tags || [],
          brand: item.brand || '',
          user_id: userId || undefined,
        });
        results.push(result);
      } catch (err: any) {
        console.error(`批量创建第${i}件衣物失败:`, err);
        errors.push({ index: i, msg: err.message || '创建失败' });
      }
    }

    return {
      code: 200,
      msg: 'success',
      data: { created: results, errors, total: body.items.length },
    };
  }

  @Get()    
  async getClothes(
    @Query('category') category: string,
    @Headers('x-user-id') userId: string,
  ) {
    console.log('查询衣物请求 - user_id:', userId, 'category:', category);
    if (category) {
      const list = await this.clothesService.getClothesByCategory(category, userId);
      return { code: 200, msg: 'success', data: { list } };
    }
    // 不传category则返回该用户所有衣物
    const list = await this.clothesService.getAllClothes(userId);
    return { code: 200, msg: 'success', data: { list } };
  }

  @Get('count')
  async getClothesCount(@Headers('x-user-id') userId: string) {
    const result = await this.clothesService.getClothesCount(userId);
    return { code: 200, msg: 'success', data: result };
  }

  @Get('stats')
  async getClothesStats(@Headers('x-user-id') userId: string) {
    const result = await this.clothesService.getClothesStats(userId);
    return { code: 200, msg: 'success', data: result };
  }

  @Delete(':id')
  async deleteClothes(
    @Param('id', ParseIntPipe) id: number,
    @Headers('x-user-id') userId: string,
  ) {
    console.log('删除衣物请求 - user_id:', userId, 'id:', id);
    await this.clothesService.deleteClothes(id, userId);
    return { code: 200, msg: 'success', data: null };
  }
}
