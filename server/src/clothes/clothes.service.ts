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
  }[]> {
    const config = new Config();
    const client = new LLMClient(config);

    const prompt = `你是一个专业的服装视觉识别系统。请仔细查看这张图片，识别出图片中**所有**独立可见的服饰单品。

关键要求：
1. 识别图片中每一件独立可见的衣物、鞋子、包袋、配饰，不要遗漏
2. 每件必须是独立的单品，不要将多件合并为一个
3. 返回JSON数组格式，每件衣物一个对象
4. 只返回JSON数组，不要其他内容（不要markdown代码块，不要解释文字）
5. 如果图片中没有衣物，返回空数组 []

衣物对象包含以下字段：
- category: 品类，只能是以下之一: top(上装), bottom(下装), outerwear(外套), shoes(鞋子), bag(包袋), accessory(配饰)
- name: 衣物名称，简短描述，如"白色圆领T恤"
- color_tags: 颜色标签数组，从以下选取: ["黑","白","灰","红","蓝","绿","黄","棕","粉","紫","米","卡其"]
- season_tags: 季节标签数组，从以下选取: ["春","夏","秋","冬","四季"]
- style_tags: 风格标签数组，从以下选取: ["休闲","正式","运动","街头","优雅","甜美","复古","简约"]
- description: 对该单件衣物的详细英文描述，用于AI生成电商正视图白底商品图。必须从正面角度描述该衣物在纯白背景下、居中展示的完整外观。包含: 类型、颜色、材质感、领型/袖型/裤型/裙型、图案/纹理、版型细节、长度等。格式参考: "A [color] [material] [type] with [collar/sleeve details], [pattern/texture], [fit details], front view, product photography style, isolated on pure white background, centered, no mannequin, no other items"

示例返回格式：
[{"category":"top","name":"白色圆领T恤","color_tags":["白"],"season_tags":["春","夏","秋"],"style_tags":["休闲","简约"],"description":"A white cotton crew-neck short-sleeve T-shirt with clean minimal design, smooth fabric texture, no patterns, regular fit, front view, product photography style, isolated on pure white background, centered, no mannequin, no other items"}]`;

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

      // 解析JSON - LLM可能返回数组或包含markdown代码块的格式
      let jsonStr = response.content.trim();
      // 移除markdown代码块
      jsonStr = jsonStr.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();

      let parsedItems: any[] = [];

      // 修复 LLM 输出的常见 JSON 格式错误
      // 模式1: "category":"accessory":"黑框眼镜" → "category":"accessory","name":"黑框眼镜"
      // 模式2: "accessory":"name":"黑框眼镜" → "accessory","name":"黑框眼镜"
      const fixMalformedJson = (str: string): string => {
        const categories = ['accessory', 'top', 'bottom', 'outerwear', 'shoes', 'bag'];
        let result = str;

        // Fix: "category":"accessory":"someName" → "category":"accessory","name":"someName"
        for (const cat of categories) {
          const regex = new RegExp('"category":"' + cat + '":"', 'g');
          result = result.replace(regex, '"category":"' + cat + '","name":"');
        }

        // Fix: "accessory":"name":"someName" → "accessory","name":"someName"
        for (const cat of categories) {
          const regex = new RegExp('"' + cat + '":"name":', 'g');
          result = result.replace(regex, '"' + cat + '","name":');
        }

        // Fix: generic "key":"value":"value2" → "key":"value","name":"value2"
        for (let i = 0; i < 5; i++) {
          const prev = result;
          result = result.replace(
            /"([^"]{1,40})":"([^"]{1,60})":"([^"]{1,60})"/g,
            '"$1":"$2","name":"$3"'
          );
          if (prev === result) break;
        }

        return result;
      };

      jsonStr = fixMalformedJson(jsonStr);

      // 先尝试直接解析
      try {
        const parsed = JSON.parse(jsonStr);
        if (Array.isArray(parsed)) {
          parsedItems = parsed;
        } else if (parsed && typeof parsed === 'object') {
          // 如果是单个对象，包装为数组
          parsedItems = [parsed];
        }
      } catch {
        // 尝试提取JSON数组
        const arrayMatch = jsonStr.match(/\[[\s\S]*\]/);
        if (arrayMatch) {
          try {
            const arr = JSON.parse(arrayMatch[0]);
            if (Array.isArray(arr)) {
              parsedItems = arr;
            }
          } catch {
            // 尝试提取单个JSON对象
            const objectMatch = jsonStr.match(/\{[\s\S]*\}/);
            if (objectMatch) {
              try {
                const obj = JSON.parse(objectMatch[0]);
                if (obj && typeof obj === 'object') {
                  parsedItems = [obj];
                }
              } catch {
                // 解析完全失败
              }
            }
          }
        } else {
          // 尝试提取单个JSON对象
          const objectMatch = jsonStr.match(/\{[\s\S]*\}/);
          if (objectMatch) {
            try {
              const obj = JSON.parse(objectMatch[0]);
              if (obj && typeof obj === 'object') {
                parsedItems = [obj];
              }
            } catch {
              // 解析完全失败
            }
          }
        }
      }

      if (parsedItems.length === 0) {
        console.error('AI识别结果解析失败，原始内容:', response.content);
        throw new Error('AI识别结果解析失败');
      }

      console.log('AI识别解析结果:', JSON.stringify(parsedItems));

      // 标准化每个识别结果
      const results = parsedItems.map((item) => ({
        category: item.category || 'top',
        name: item.name || '未识别衣物',
        color_tags: Array.isArray(item.color_tags) ? item.color_tags : [],
        season_tags: Array.isArray(item.season_tags) ? item.season_tags : [],
        style_tags: Array.isArray(item.style_tags) ? item.style_tags : [],
        description: item.description || '',
      }));

      return results;
    } catch (error) {
      console.error('AI识别失败:', error);
      return [];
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
    user_id?: string;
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
        user_id: data.user_id || undefined,
      })
      .select()
      .single();

    if (error) {
      console.error('创建衣物失败:', error);
      throw new Error(`创建衣物失败: ${error.message}`);
    }

    return result;
  }

  async getClothesByCategory(category: string, userId?: string) {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('clothes')
      .select('*')
      .eq('category', category);

    if (userId) {
      query = query.eq('user_id', userId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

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

  async deleteClothes(id: number, userId?: string) {
    const supabase = getSupabaseClient();

    // 先获取衣物信息以删除存储中的图片，同时校验用户权限
    let query = supabase
      .from('clothes')
      .select('image_key')
      .eq('id', id);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { data: clothes } = await query.single();

    if (clothes?.image_key) {
      try {
        await this.storage.deleteFile({ fileKey: clothes.image_key });
      } catch (e) {
        console.error('删除存储文件失败:', e);
      }
    }

    let deleteQuery = supabase.from('clothes').delete().eq('id', id);
    if (userId) {
      deleteQuery = deleteQuery.eq('user_id', userId);
    }
    const { error } = await deleteQuery;

    if (error) {
      console.error('删除衣物失败:', error);
      throw new Error(`删除衣物失败: ${error.message}`);
    }

    return true;
  }

  async getClothesCount(userId?: string) {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('clothes')
      .select('*', { count: 'exact', head: true });
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { count, error } = await query;

    if (error) {
      console.error('获取衣物数量失败:', error);
      return { total: 0 };
    }

    return { total: count || 0 };
  }

  async getClothesStats(userId?: string) {
    const supabase = getSupabaseClient();
    let query = supabase.from('clothes').select('category');
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { data, error } = await query;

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
    // 关键：生成电商正视图微灰底商品图，单件产品，不超边缘，不包含其他物品
    const prompt = `Professional e-commerce product photography. STRICT RULES - YOU MUST FOLLOW ALL OF THESE:
1. EXACTLY ONE single ${clothingDesc} in the image, NOTHING ELSE - no other clothing, no accessories, no props, no other objects of any kind. If the item is a bag, show ONLY the bag. If the item is shoes, show ONLY the shoes. NO outfit combinations, NO styled looks.
2. STRICTLY FRONT VIEW - the item must face the camera directly, centered and symmetrical. For shoes: top-down or front view showing the full shoe. For bags: front view showing the main face. For all items: the viewer sees the item as it would appear on a product listing page.
3. COMPLETE AND CONTAINED - the entire item must be fully visible and contained within the frame with a safe margin (8-10% padding on all sides). NOTHING may exceed, touch, or be cropped by the image edges. If the item does not fit, scale it down rather than cropping.
4. CLEAN BACKGROUND - very light gray background (#FAFAFA), NOT pure white, NO text, NO watermark, NO logo, NO brand name, NO writing of any kind on the image. The image must be a pure product photo.
5. PRODUCT ONLY - no person wearing it, no mannequin, no body parts, no hands, no hangers visible, no display stand, no shadow.
6. FILL THE FRAME - the item should be as large as possible while maintaining the safe margin, professional studio soft even lighting, no wrinkles (unless the item itself is naturally wrinkled), fabric texture clearly visible, high-end fashion catalog product photo, clean minimal aesthetic.`;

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

  async getAllClothes(userId?: string) {
    const supabase = getSupabaseClient();
    let query = supabase
      .from('clothes')
      .select('*');
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { data, error } = await query.order('created_at', { ascending: false });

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
