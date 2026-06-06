import { Injectable } from '@nestjs/common';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { LLMClient, Config, ImageGenerationClient, S3Storage } from 'coze-coding-dev-sdk';
import { ClothesService } from '../clothes/clothes.service';
import axios from 'axios';

const CATEGORY_LABELS: Record<string, string> = {
  top: '上装',
  bottom: '下装',
  outerwear: '外套',
  shoes: '鞋子',
  bag: '包袋',
  accessory: '配饰',
};

const SCENE_DESCRIPTIONS: Record<string, string> = {
  通勤: '上班通勤，需要正式但不死板，体现专业感',
  约会: '浪漫约会，展现个人魅力，精致有品味',
  休闲: '日常休闲，舒适自在，轻松随意',
  运动: '运动健身，功能性与舒适度优先',
  聚会: '朋友聚会，时尚有型，吸引眼球',
  面试: '正式面试，专业稳重，给人信赖感',
};

export interface OutfitOption {
  clothes_ids: number[];
  clothes_list: Array<{
    id: number;
    name: string;
    category: string;
    category_label: string;
    reason: string;
  }>;
  overall_reason: string;
  image_url: string;
  image_key: string;
}

@Injectable()
export class RecommendService {
  private storage: S3Storage;

  constructor(private readonly clothesService: ClothesService) {
    this.storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });
  }

  /**
   * 生成3套穿搭方案 + 每套的穿搭效果图
   */
  async generateOutfitCards(
    scene: string,
    sceneType: string,
    sceneText?: string,
    headers?: Record<string, string>,
    userId?: string,
  ): Promise<{ options: OutfitOption[]; scene: string }> {
    // 1. 获取所有衣物（按用户隔离）
    const allClothes = await this.clothesService.getAllClothes(userId);

    if (allClothes.length < 2) {
      throw new Error('衣物不足2件，无法生成推荐');
    }

    // 2. 构建衣物描述
    const clothesDescList = allClothes.map((c) => ({
      id: c.id,
      name: c.name,
      category: c.category,
      category_label: CATEGORY_LABELS[c.category] || c.category,
      colors: c.color_tags || [],
      seasons: c.season_tags || [],
      styles: c.style_tags || [],
      brand: c.brand || '',
    }));

    // 3. 构建场景描述
    let sceneDescription = '';
    if (sceneType === 'tag' && SCENE_DESCRIPTIONS[scene]) {
      sceneDescription = SCENE_DESCRIPTIONS[scene];
    } else {
      sceneDescription = sceneText || scene;
    }

    // 4. 调用LLM推荐5套搭配
    const config = new Config();
    const client = new LLMClient(config);

    const systemPrompt = `你是一个专业的服装搭配师。根据用户的场景需求和衣橱中的衣物，为用户推荐3套不同的穿搭搭配方案。

要求：
1. 从提供的衣橱中选择合适的衣物组合，3套方案要各有风格差异
2. 每套搭配至少包含上装和下装，尽量包含鞋子和配饰
3. 考虑颜色搭配的和谐性、风格的统一性、季节的适配性
4. 每套方案给出整体风格描述（用于生成穿搭效果图）

返回JSON数组格式，严格遵循以下结构：
[
  {
    "clothes_ids": [1, 2, 3],
    "clothes_list": [
      {"id": 1, "name": "白色T恤", "category": "top", "category_label": "上装", "reason": "简洁百搭"}
    ],
    "overall_reason": "简约休闲风，白色T恤搭配牛仔裤，干净利落",
    "style_description": "An Asian model wearing a white crew-neck t-shirt paired with dark blue slim-fit jeans and white canvas sneakers, standing in a pure white photography studio with a white chair and potted plant, clean white background, real furniture props, full body shot, fashion photography"
  }
]

style_description要求：
- 用英文描述，包含人物穿着各单品的完整效果
- 必须描述为Asian model（亚洲面孔模特），在纯白影棚背景中展示穿搭
- 场景中必须有真实的家具道具装饰（如白色椅子、绿植盆栽、时尚杂志、耳机、落地灯等实物），营造专业摄影棚氛围
- 强调pure white studio background, full body shot, fashion photography, editorial style
- 描述要具体到每件衣物的颜色、款式、材质
- 禁止户外场景、禁止杂乱背景、禁止卡通/插画风格

只返回JSON数组，不要其他内容。`;

    const userPrompt = `场景需求：${sceneDescription}

我的衣橱中有以下衣物：
${JSON.stringify(clothesDescList, null, 2)}

请为我推荐3套不同的搭配方案，只返回JSON数组。`;

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: userPrompt },
    ];

    const response = await client.invoke(messages, {
      model: 'doubao-seed-2-0-lite-260215',
      temperature: 0.8,
    });

    console.log('LLM推荐原始结果:', response.content);

    // 5. 解析结果
    let jsonStr = response.content.trim();
    jsonStr = jsonStr.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();

    let outfitOptions: any[] = [];
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) {
        outfitOptions = parsed;
      } else if (parsed && typeof parsed === 'object') {
        outfitOptions = [parsed];
      }
    } catch {
      const arrayMatch = jsonStr.match(/\[[\s\S]*\]/);
      if (arrayMatch) {
        try {
          outfitOptions = JSON.parse(arrayMatch[0]);
        } catch {
          // fallback
        }
      }
    }

    // 限制最多3套
    outfitOptions = outfitOptions.slice(0, 3);

    if (outfitOptions.length === 0) {
      throw new Error('AI搭配推荐解析失败');
    }

    console.log(`解析出 ${outfitOptions.length} 套搭配方案`);

    // 6. 为每套方案生成穿搭效果图（使用豆包seedream 3.0，平衡速度与质量）
    const imageGenConfig = new Config();
    const customHeaders = headers || {};
    const imageClient = new ImageGenerationClient(imageGenConfig, customHeaders);

    const results: OutfitOption[] = [];

    // 全部并行生成（3张）
    const imageResults = await Promise.all(
      outfitOptions.map(async (option, idx) => {
        try {
          const styleDesc = option.style_description || option.overall_reason || 'casual everyday outfit';
          const prompt = `Fashion outfit photography, ${styleDesc}, Asian model standing in a pure white photography studio with real furniture props (white chair, potted plant, fashion magazines, headphones, floor lamp), clean white background, professional fashion editorial style, well-lit studio with soft natural lighting, vibrant colors, detailed fabric textures, stylish composition, full body shot`;

          console.log(`方案${idx + 1} 生成效果图 - prompt:`, prompt);

          const imgResponse = await imageClient.generate({
              prompt,
              size: '1024x1024',
              watermark: false,
            });

          const helper = imageClient.getResponseHelper(imgResponse);

          if (!helper.success || !helper.imageUrls?.[0]) {
              console.error(`方案${idx + 1} 效果图生成失败:`, helper.errorMessages);
              return { option, imageUrl: '', imageKey: '' };
            }

            const generatedUrl = helper.imageUrls[0];
            console.log(`方案${idx + 1} 效果图生成成功`);

            // 下载并重新上传到TOS
            const imageResponse = await axios.get(generatedUrl, { responseType: 'arraybuffer' });
            const imageBuffer = Buffer.from(imageResponse.data);
            const fileName = `outfit/outfit_${Date.now()}_${idx}.png`;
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

            console.log(`方案${idx + 1} 效果图上传成功 - Key:`, key);
            return { option, imageUrl: url, imageKey: key };
          } catch (err) {
            console.error(`方案${idx + 1} 效果图生成异常:`, err);
            return { option, imageUrl: '', imageKey: '' };
          }
        }),
      );

    for (const r of imageResults) {
      const clothesList = (r.option.clothes_list || []).map((c: any) => ({
        id: c.id,
        name: c.name,
        category: c.category,
        category_label: c.category_label || CATEGORY_LABELS[c.category] || c.category,
        reason: c.reason || '',
      }));

      results.push({
        clothes_ids: r.option.clothes_ids || [],
        clothes_list: clothesList,
        overall_reason: r.option.overall_reason || '',
        image_url: r.imageUrl,
        image_key: r.imageKey,
      });
    }

    return { options: results, scene: sceneDescription };
  }
}
