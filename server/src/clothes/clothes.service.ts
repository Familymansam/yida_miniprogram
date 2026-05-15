import { Injectable } from '@nestjs/common';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { S3Storage } from 'coze-coding-dev-sdk';
import { LLMClient, Config } from 'coze-coding-dev-sdk';

const CATEGORY_LABELS: Record<string, string> = {
  top: '上装',
  bottom: '下装',
  outerwear: '外套',
  shoes: '鞋子',
  bag: '包袋',
  accessory: '配饰',
};

@Injectable()
export class ClothesService {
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

  async uploadImage(file: Express.Multer.File): Promise<{ url: string; key: string }> {
    const buffer = file.buffer;
    const fileName = `clothes/${Date.now()}_${file.originalname}`;
    const contentType = file.mimetype || 'image/jpeg';

    const key = await this.storage.uploadFile({
      fileContent: buffer,
      fileName,
      contentType,
    });

    const url = await this.storage.generatePresignedUrl({
      key,
      expireTime: 86400 * 30,
    });

    return { url, key };
  }

  async recognizeClothes(imageUrl: string): Promise<{
    category: string;
    name: string;
    color_tags: string[];
    season_tags: string[];
    style_tags: string[];
  }> {
    const config = new Config();
    const client = new LLMClient(config);

    const prompt = `你是一个服装识别专家。请根据图片识别这件衣物的信息，返回JSON格式。
要求：
1. category: 品类，只能是以下之一: top(上装), bottom(下装), outerwear(外套), shoes(鞋子), bag(包袋), accessory(配饰)
2. name: 衣物名称，简短描述，如"白色圆领T恤"
3. color_tags: 颜色标签数组，从以下选取: ["黑","白","灰","红","蓝","绿","黄","棕","粉","紫","米","卡其"]
4. season_tags: 季节标签数组，从以下选取: ["春","夏","秋","冬","四季"]
5. style_tags: 风格标签数组，从以下选取: ["休闲","正式","运动","街头","优雅","甜美","复古","简约"]

只返回JSON，不要其他内容。格式如下：
{"category":"top","name":"白色圆领T恤","color_tags":["白"],"season_tags":["春","夏","秋"],"style_tags":["休闲","简约"]}`;

    const messages = [
      {
        role: 'user' as const,
        content: [
          { type: 'text' as const, text: prompt },
          {
            type: 'image_url' as const,
            image_url: { url: imageUrl, detail: 'high' as const },
          },
        ],
      },
    ];

    try {
      const response = await client.invoke(messages, {
        model: 'doubao-seed-2-0-lite-260215',
        temperature: 0.3,
      });

      console.log('AI识别原始结果:', response.content);

      // 解析JSON
      let jsonStr = response.content.trim();
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        jsonStr = jsonMatch[0];
      }

      const result = JSON.parse(jsonStr);

      return {
        category: result.category || 'top',
        name: result.name || '未识别衣物',
        color_tags: result.color_tags || [],
        season_tags: result.season_tags || [],
        style_tags: result.style_tags || [],
      };
    } catch (error) {
      console.error('AI识别失败:', error);
      return {
        category: 'top',
        name: '未识别衣物',
        color_tags: [],
        season_tags: [],
        style_tags: [],
      };
    }
  }

  async createClothes(data: {
    name: string;
    category: string;
    image_url: string;
    image_key: string;
    color_tags: string[];
    season_tags: string[];
    style_tags: string[];
    brand: string;
  }) {
    const supabase = getSupabaseClient();
    const { data: result, error } = await supabase
      .from('clothes')
      .insert({
        name: data.name,
        category: data.category,
        image_url: data.image_url,
        image_key: data.image_key,
        color_tags: data.color_tags,
        season_tags: data.season_tags,
        style_tags: data.style_tags,
        brand: data.brand,
      })
      .select()
      .single();

    if (error) {
      console.error('创建衣物失败:', error);
      throw new Error(`创建衣物失败: ${error.message}`);
    }

    return result;
  }

  async getClothesByCategory(category: string) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('clothes')
      .select('*')
      .eq('category', category)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('查询衣物失败:', error);
      throw new Error(`查询衣物失败: ${error.message}`);
    }

    // 为每个衣物生成新的签名URL
    const listWithUrls = await Promise.all(
      (data || []).map(async (item) => {
        if (item.image_key) {
          try {
            item.image_url = await this.storage.generatePresignedUrl({
              key: item.image_key,
              expireTime: 86400,
            });
          } catch (e) {
            console.error('生成URL失败:', e);
          }
        }
        return item;
      }),
    );

    return listWithUrls;
  }

  async deleteClothes(id: number) {
    const supabase = getSupabaseClient();

    // 先获取衣物信息以删除存储中的图片
    const { data: clothes } = await supabase
      .from('clothes')
      .select('image_key')
      .eq('id', id)
      .single();

    if (clothes?.image_key) {
      try {
        await this.storage.deleteFile({ fileKey: clothes.image_key });
      } catch (e) {
        console.error('删除存储文件失败:', e);
      }
    }

    const { error } = await supabase.from('clothes').delete().eq('id', id);

    if (error) {
      console.error('删除衣物失败:', error);
      throw new Error(`删除衣物失败: ${error.message}`);
    }

    return true;
  }

  async getClothesCount() {
    const supabase = getSupabaseClient();
    const { count, error } = await supabase
      .from('clothes')
      .select('*', { count: 'exact', head: true });

    if (error) {
      console.error('获取衣物数量失败:', error);
      return { total: 0 };
    }

    return { total: count || 0 };
  }

  async getClothesStats() {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase.from('clothes').select('category');

    if (error) {
      console.error('获取衣物统计失败:', error);
      return { total: 0, by_category: {} };
    }

    const byCategory: Record<string, number> = {};
    let total = 0;
    (data || []).forEach((item) => {
      total++;
      byCategory[item.category] = (byCategory[item.category] || 0) + 1;
    });

    return { total, by_category: byCategory };
  }

  async getAllClothes() {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('clothes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('查询全部衣物失败:', error);
      throw new Error(`查询全部衣物失败: ${error.message}`);
    }

    // 为每个衣物生成新的签名URL
    const listWithUrls = await Promise.all(
      (data || []).map(async (item) => {
        if (item.image_key) {
          try {
            item.image_url = await this.storage.generatePresignedUrl({
              key: item.image_key,
              expireTime: 86400,
            });
          } catch (e) {
            console.error('生成URL失败:', e);
          }
        }
        return item;
      }),
    );

    return listWithUrls;
  }
}
