import { Injectable } from '@nestjs/common';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { ClothesService } from '../clothes/clothes.service';
import { S3Storage } from 'coze-coding-dev-sdk';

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

  async generateRecommendation(
    scene: string,
    sceneType: string,
    sceneText?: string,
  ): Promise<{ id: number }> {
    // 1. 获取所有衣物
    const allClothes = await this.clothesService.getAllClothes();

    if (allClothes.length < 3) {
      throw new Error('衣物不足3件，无法生成推荐');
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

    // 4. 调用LLM推荐
    const config = new Config();
    const client = new LLMClient(config);

    const systemPrompt = `你是一个专业的服装搭配师。根据用户的场景需求和衣橱中的衣物，为用户推荐一套合适的穿搭搭配。

要求：
1. 从提供的衣橱中选择合适的衣物组合
2. 每套搭配至少包含上装和下装，尽量包含鞋子和配饰
3. 考虑颜色搭配的和谐性、风格的统一性、季节的适配性
4. 为每件衣物说明选择理由
5. 给出整体搭配说明和穿搭小贴士

返回JSON格式，严格遵循以下结构：
{
  "clothes_list": [
    {"id": 1, "reason": "白色T恤简洁百搭，是通勤内搭的不错选择"}
  ],
  "overall_reason": "这套搭配以简约为主，白色T恤搭配深色西裤...",
  "tips": "可以搭配一条细腰带增加层次感"
}`;

    const userPrompt = `场景需求：${sceneDescription}

我的衣橱中有以下衣物：
${JSON.stringify(clothesDescList, null, 2)}

请为我推荐一套搭配，只返回JSON。`;

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: userPrompt },
    ];

    const response = await client.invoke(messages, {
      model: 'doubao-seed-2-0-lite-260215',
      temperature: 0.7,
    });

    console.log('LLM推荐原始结果:', response.content);

    // 5. 解析结果
    let jsonStr = response.content.trim();
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }

    let recommendResult;
    try {
      recommendResult = JSON.parse(jsonStr);
    } catch (e) {
      console.error('解析推荐结果失败:', e);
      recommendResult = {
        clothes_list: allClothes.slice(0, 3).map((c) => ({ id: c.id, reason: '推荐搭配' })),
        overall_reason: '智能推荐搭配',
        tips: '',
      };
    }

    // 6. 保存推荐记录到数据库
    const supabase = getSupabaseClient();

    // 构建outfit_data（衣物ID列表）
    const clothesIds = (recommendResult.clothes_list || []).map((c: { id: number }) => c.id);

    // 获取推荐衣物的详细信息
    const recommendedClothes = allClothes.filter((c) => clothesIds.includes(c.id));

    // 为图片生成签名URL
    const clothesWithUrls = await Promise.all(
      recommendedClothes.map(async (item) => {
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

    // 构建衣物列表（包含选择理由）
    const clothesList = clothesWithUrls.map((item) => {
      const matched = (recommendResult.clothes_list || []).find(
        (c: { id: number }) => c.id === item.id,
      );
      return {
        id: item.id,
        name: item.name,
        category: item.category,
        image_url: item.image_url,
        reason: matched?.reason || '',
      };
    });

    const { data: record, error } = await supabase
      .from('recommendations')
      .insert({
        scene,
        scene_text: sceneText || '',
        scene_type: sceneType,
        clothes_ids: clothesIds,
        outfit_data: clothesList,
        overall_reason: recommendResult.overall_reason || '',
        tips: recommendResult.tips || '',
      })
      .select()
      .single();

    if (error) {
      console.error('保存推荐记录失败:', error);
      throw new Error(`保存推荐记录失败: ${error.message}`);
    }

    return { id: record.id };
  }

  async getRecommendation(id: number) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('recommendations')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('获取推荐详情失败:', error);
      throw new Error(`获取推荐详情失败: ${error.message}`);
    }

    // 刷新签名URL
    if (data.outfit_data && Array.isArray(data.outfit_data)) {
      const updatedOutfit = await Promise.all(
        data.outfit_data.map(async (item: any) => {
          // 尝试从clothes表获取最新的image_key
          if (item.id) {
            const { data: clothesItem } = await supabase
              .from('clothes')
              .select('image_key, image_url')
              .eq('id', item.id)
              .single();

            if (clothesItem?.image_key) {
              try {
                item.image_url = await this.storage.generatePresignedUrl({
                  key: clothesItem.image_key,
                  expireTime: 86400,
                });
              } catch (e) {
                console.error('刷新URL失败:', e);
              }
            }
          }
          return item;
        }),
      );
      data.outfit_data = updatedOutfit;
    }

    return {
      id: data.id,
      scene: data.scene,
      scene_text: data.scene_text,
      clothes_list: data.outfit_data || [],
      overall_reason: data.overall_reason || '',
      tips: data.tips || '',
    };
  }

  async submitFeedback(recommendationId: number, liked: boolean) {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('outfit_feedback').insert({
      recommendation_id: recommendationId,
      liked,
    });

    if (error) {
      console.error('提交反馈失败:', error);
      throw new Error(`提交反馈失败: ${error.message}`);
    }

    return true;
  }
}
