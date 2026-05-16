import { Injectable } from '@nestjs/common';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { S3Storage } from 'coze-coding-dev-sdk';

@Injectable()
export class OotdService {
  private storage: S3Storage;

  constructor() {
    this.storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });
  }

  async getTodayOotd(date: string, userId?: string) {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('ootd_records')
      .select('*')
      .eq('date', date);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { data, error } = await query.single();

    if (error) {
      if (error.code === 'PGRST116') {
        // 没有找到记录
        return null;
      }
      console.error('获取今日OOTD失败:', error);
      throw new Error(`获取今日OOTD失败: ${error.message}`);
    }

    // 刷新衣物图片URL
    if (data.outfit_data && Array.isArray(data.outfit_data)) {
      data.outfit_data = await this.refreshImageUrls(data.outfit_data);
    }

    return data;
  }

  async createOotd(data: {
    date: string;
    recommendation_id?: number;
    scene: string;
    clothes_ids: number[];
    user_id?: string;
  }) {
    const supabase = getSupabaseClient();

    // 获取衣物详细信息（按用户隔离）
    let clothesList: any[] = [];
    if (data.clothes_ids && data.clothes_ids.length > 0) {
      let clothesQuery = supabase
        .from('clothes')
        .select('*')
        .in('id', data.clothes_ids);
      if (data.user_id) {
        clothesQuery = clothesQuery.eq('user_id', data.user_id);
      }
      const { data: clothesData, error: clothesError } = await clothesQuery;

      if (clothesError) {
        console.error('查询衣物失败:', clothesError);
      } else {
        clothesList = await this.refreshImageUrls(clothesData || []);
      }
    }

    // 检查当天是否已有记录（按用户隔离）
    let existQuery = supabase
      .from('ootd_records')
      .select('id')
      .eq('date', data.date);
    if (data.user_id) {
      existQuery = existQuery.eq('user_id', data.user_id);
    }
    const { data: existing } = await existQuery.single();

    if (existing) {
      // 更新
      const { data: result, error } = await supabase
        .from('ootd_records')
        .update({
          scene: data.scene,
          clothes_ids: data.clothes_ids,
          outfit_data: clothesList,
          recommendation_id: data.recommendation_id || null,
        })
        .eq('id', existing.id)
        .select()
        .single();

      if (error) {
        console.error('更新OOTD失败:', error);
        throw new Error(`更新OOTD失败: ${error.message}`);
      }
      return result;
    } else {
      // 新建
      const { data: result, error } = await supabase
        .from('ootd_records')
        .insert({
          date: data.date,
          scene: data.scene,
          clothes_ids: data.clothes_ids,
          outfit_data: clothesList,
          recommendation_id: data.recommendation_id || null,
          user_id: data.user_id || undefined,
        })
        .select()
        .single();

      if (error) {
        console.error('创建OOTD失败:', error);
        throw new Error(`创建OOTD失败: ${error.message}`);
      }
      return result;
    }
  }

  async getOotdList(startDate: string, endDate: string, userId?: string) {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('ootd_records')
      .select('*')
      .gte('date', startDate)
      .lte('date', endDate);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { data, error } = await query.order('date', { ascending: true });

    if (error) {
      console.error('获取OOTD列表失败:', error);
      throw new Error(`获取OOTD列表失败: ${error.message}`);
    }

    // 刷新图片URL
    const listWithUrls = await Promise.all(
      (data || []).map(async (item) => {
        if (item.outfit_data && Array.isArray(item.outfit_data)) {
          item.outfit_data = await this.refreshImageUrls(item.outfit_data);
        }
        return item;
      }),
    );

    return listWithUrls;
  }

  private async refreshImageUrls(items: any[]): Promise<any[]> {
    return Promise.all(
      items.map(async (item) => {
        if (item.image_key) {
          try {
            item.image_url = await this.storage.generatePresignedUrl({
              key: item.image_key,
              expireTime: 86400,
            });
          } catch (e) {
            console.error('刷新图片URL失败:', e);
          }
        }
        return item;
      }),
    );
  }
}
