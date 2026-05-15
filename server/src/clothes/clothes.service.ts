import { Injectable } from '@nestjs/common';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { S3Storage, LLMClient, Config, ImageGenerationClient, HeaderUtils } from 'coze-coding-dev-sdk';
import axios from 'axios';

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
    description: string;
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
6. description: 对衣物的详细英文描述，用于AI生成白底商品图，需包含: 类型、颜色、材质感、领型/袖型、图案/纹理、款式细节等，例如: "A white cotton crew-neck short-sleeve T-shirt with a clean minimal design, smooth fabric texture, no patterns"

重要：只返回一个JSON对象，不要返回数组。只返回JSON，不要其他内容。格式如下：
{"category":"top","name":"白色圆领T恤","color_tags":["白"],"season_tags":["春","夏","秋"],"style_tags":["休闲","简约"],"description":"A white cotton crew-neck short-sleeve T-shirt with a clean minimal design, smooth fabric texture, no patterns"}`;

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

      // 解析JSON - LLM可能返回 {..} 或 [..] 或 包含markdown代码块的格式
      let jsonStr = response.content.trim();
      // 移除markdown代码块
      jsonStr = jsonStr.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();

      // 尝试提取JSON对象或数组
      let parsed: any = null;

      // 先尝试直接解析
      try {
        parsed = JSON.parse(jsonStr);
        // 如果解析结果是数组，取第一个元素
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsed = parsed[0];
        }
      } catch {
        // 尝试提取第一个JSON对象
        const objectMatch = jsonStr.match(/\{[\s\S]*\}/);
        if (objectMatch) {
          try {
            parsed = JSON.parse(objectMatch[0]);
          } catch {
            // 尝试提取JSON数组并取第一个元素
            const arrayMatch = jsonStr.match(/\[[\s\S]*\]/);
            if (arrayMatch) {
              try {
                const arr = JSON.parse(arrayMatch[0]);
                if (Array.isArray(arr) && arr.length > 0) {
                  parsed = arr[0];
                }
              } catch {
                // 解析完全失败
              }
            }
          }
        }
      }

      if (!parsed) {
        console.error('AI识别结果解析失败，原始内容:', response.content);
        throw new Error('AI识别结果解析失败');
      }

      const result = parsed;
      console.log('AI识别解析结果:', JSON.stringify(result));

      return {
        category: result.category || 'top',
        name: result.name || '未识别衣物',
        color_tags: Array.isArray(result.color_tags) ? result.color_tags : [],
        season_tags: Array.isArray(result.season_tags) ? result.season_tags : [],
        style_tags: Array.isArray(result.style_tags) ? result.style_tags : [],
        description: result.description || '',
      };
    } catch (error) {
      console.error('AI识别失败:', error);
      return {
        category: 'top',
        name: '未识别衣物',
        color_tags: [],
        season_tags: [],
        style_tags: [],
        description: '',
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

  async generateProductImage(
    description: string,
    category: string,
    name: string,
    headers?: Record<string, string>,
  ): Promise<{ url: string; key: string }> {
    const categoryLabel = CATEGORY_LABELS[category] || '衣物';
    const clothingDesc = description || `${name || categoryLabel}`;
    const prompt = `Professional e-commerce product photography of ${clothingDesc}, displayed on a pure clean white background, studio soft lighting, no shadows, high-end fashion product shot, centered composition, clean and minimal aesthetic, flat lay style, crisp details, professional catalog photo`;

    console.log('生成白底图 - prompt:', prompt);

    const config = new Config();
    const customHeaders = headers || {};
    const client = new ImageGenerationClient(config, customHeaders);

    const response = await client.generate({
      prompt,
      size: '2K',
      watermark: false,
    });

    const helper = client.getResponseHelper(response);

    if (!helper.success || !helper.imageUrls?.[0]) {
      console.error('白底图生成失败:', helper.errorMessages);
      throw new Error(`白底图生成失败: ${helper.errorMessages.join(', ')}`);
    }

    const generatedUrl = helper.imageUrls[0];
    console.log('白底图生成成功 - URL:', generatedUrl);

    // 下载生成的图片并重新上传到我们的TOS存储，确保URL持久可用
    const imageResponse = await axios.get(generatedUrl, { responseType: 'arraybuffer' });
    const imageBuffer = Buffer.from(imageResponse.data);
    const fileName = `clothes/product_${Date.now()}_${category}.png`;
    const contentType = 'image/png';

    const key = await this.storage.uploadFile({
      fileContent: imageBuffer,
      fileName,
      contentType,
    });

    const url = await this.storage.generatePresignedUrl({
      key,
      expireTime: 86400 * 30,
    });

    console.log('白底图上传成功 - Key:', key, 'URL:', url);
    return { url, key };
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
