// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { S3Storage, LLMClient, Config, ImageGenerationClient, VideoGenerationClient, HeaderUtils } from 'coze-coding-dev-sdk';
import axios from 'axios';

const AVATAR_PROMPT = `Create a full-body virtual avatar portrait with these EXACT specifications:

- The character has a CARTOON/ANIME style head with large expressive eyes, simplified features, and smooth skin
- The body is REALISTIC and photographic - real skin texture, real proportions, real hands
- The character is wearing a cozy PAJAMA set: light beige cotton pajama top with subtle piping detail, matching pajama bottoms
- The character is standing in a professional PHOTOGRAPHY STUDIO setting
- Background: soft warm gray studio backdrop (#E8E4E0), NOT pure white or dark
- Studio props visible: a modern floor lamp with warm light on the left, a minimalist wooden side table with a small potted plant on the right, a soft area rug underfoot
- Lighting: professional three-point studio lighting, soft and warm, creating gentle shadows
- The character has a friendly, relaxed expression with a slight smile
- Full body visible from head to toe
- The overall mood is cozy, personal, and inviting

CRITICAL: The head MUST be in cartoon/anime style. The body MUST be photorealistic. This contrast is intentional and essential.`;

const ACTION_PROMPTS: Record<string, string> = {
  idle: 'The avatar is standing naturally with a gentle smile, slowly blinking and breathing. Subtle body sway. Cozy idle animation.',
  sleeping: 'The avatar is sitting on a comfortable armchair, eyes closed, head tilted slightly to one side, breathing slowly and rhythmically. A cozy blanket draped over the lap. Peaceful sleeping animation.',
  reading: 'The avatar is sitting in an elegant armchair, holding an open book with both hands, eyes focused on the pages. Occasionally turning a page, slight head tilt. Cozy reading animation.',
  yoga: 'The avatar is doing a tree pose (Vrksasana) - standing on one leg with the other foot placed on the inner thigh, arms raised above the head in a prayer position. Slow, graceful balance animation.',
};

@Injectable()
export class AvatarService {
  private storage: S3Storage;
  private imgClient: ImageGenerationClient;
  private vidClient: VideoGenerationClient;

  constructor() {
    this.storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });
    this.imgClient = new ImageGenerationClient(new Config());
    this.vidClient = new VideoGenerationClient(new Config());
  }

  async createAvatar(req: any, file: Express.Multer.File) {
    const headers = HeaderUtils.extractForwardHeaders(req.headers as Record<string, string>);
    const userId = headers.userId || headers['x-user-id'] || req.headers['x-user-id'];
    if (!userId) throw new Error('用户ID不存在');

    // Step 1: Upload user's photo
    const buffer = file.buffer;
    const uploadFileName = `avatar/original_${Date.now()}_${userId}.jpg`;
    const uploadKey = await this.storage.uploadFile({
      fileContent: buffer,
      fileName: uploadFileName,
      contentType: file.mimetype || 'image/jpeg',
    });
    const originalUrl = await this.storage.generatePresignedUrl({ key: uploadKey, expireTime: 86400 * 30 });
    console.log('用户照片上传成功:', originalUrl);

    // Step 2: Generate avatar image with user's photo as reference
    console.log('开始生成虚拟形象图...');
    const generatedUrl = await this.imgClient.generate({
      prompt: AVATAR_PROMPT,
      image: [originalUrl],
      model: 'doubao-seedream-4-5-251128',
    });
    console.log('虚拟形象图生成成功:', generatedUrl);

    // Step 3: Download and re-upload avatar image to our TOS
    const imageResponse = await axios.get(generatedUrl, { responseType: 'arraybuffer' });
    const imageBuffer = Buffer.from(imageResponse.data);
    const avatarFileName = `avatar/avatar_${Date.now()}_${userId}.png`;
    const avatarKey = await this.storage.uploadFile({
      fileContent: imageBuffer,
      fileName: avatarFileName,
      contentType: 'image/png',
    });
    const avatarImageUrl = await this.storage.generatePresignedUrl({ key: avatarKey, expireTime: 86400 * 365 });
    console.log('虚拟形象图上传成功:', avatarImageUrl);

    // Step 4: Generate idle animation video using avatar image as first frame
    console.log('开始生成待机动画视频...');
    const videoUrl = await this.generateActionVideo(avatarImageUrl, 'idle');
    console.log('待机动画视频生成成功:', videoUrl);

    // Step 5: Save to database
    const supabase = getSupabaseClient();
    await supabase
      .from('users')
      .update({
        avatar_image_url: avatarImageUrl,
        avatar_video_url: videoUrl,
        avatar_action: 'idle',
      })
      .eq('id', userId);

    return {
      avatar_image_url: avatarImageUrl,
      avatar_video_url: videoUrl,
      avatar_action: 'idle',
    };
  }

  async switchAction(req: any, action: string) {
    const headers = HeaderUtils.extractForwardHeaders(req.headers as Record<string, string>);
    const userId = headers.userId || headers['x-user-id'] || req.headers['x-user-id'];
    if (!userId) throw new Error('用户ID不存在');

    const validActions = ['idle', 'sleeping', 'reading', 'yoga'];
    if (!validActions.includes(action)) throw new Error('无效的动作类型');

    const supabase = getSupabaseClient();
    const { data: user } = await supabase.from('users').select('avatar_image_url').eq('id', userId).single();
    if (!user?.avatar_image_url) throw new Error('请先创建虚拟形象');

    console.log('切换动作:', action);
    const videoUrl = await this.generateActionVideo(user.avatar_image_url, action);

    await supabase
      .from('users')
      .update({
        avatar_video_url: videoUrl,
        avatar_action: action,
      })
      .eq('id', userId);

    return {
      avatar_video_url: videoUrl,
      avatar_action: action,
    };
  }

  private async generateActionVideo(avatarImageUrl: string, action: string): Promise<string> {
    const prompt = ACTION_PROMPTS[action] || ACTION_PROMPTS.idle;

    const result = await this.vidClient.videoGeneration(
      [{ type: 'image_url', image_url: { url: avatarImageUrl } }],
      {
        prompt,
        model: 'doubao-seedance-1-5-pro-251215',
        duration: 5,
        ratio: '9:16',
        watermark: false,
        maxWaitTime: 300,
      }
    );

    // Download and re-upload video to our TOS
    const videoResponse = await axios.get(result, { responseType: 'arraybuffer' });
    const videoBuffer = Buffer.from(videoResponse.data);
    const videoFileName = `avatar/video_${action}_${Date.now()}.mp4`;
    const videoKey = await this.storage.uploadFile({
      fileContent: videoBuffer,
      fileName: videoFileName,
      contentType: 'video/mp4',
    });
    const videoUrl = await this.storage.generatePresignedUrl({ key: videoKey, expireTime: 86400 * 365 });
    console.log(`动作视频[${action}]上传成功:`, videoUrl);
    return videoUrl;
  }

  async getAvatar(req: any) {
    const headers = HeaderUtils.extractForwardHeaders(req.headers as Record<string, string>);
    const userId = headers.userId || headers['x-user-id'] || req.headers['x-user-id'];
    if (!userId) throw new Error('用户ID不存在');

    const supabase = getSupabaseClient();
    const { data: user } = await supabase
      .from('users')
      .select('avatar_image_url, avatar_video_url, avatar_action')
      .eq('id', userId)
      .single();

    return {
      avatar_image_url: user?.avatar_image_url || null,
      avatar_video_url: user?.avatar_video_url || null,
      avatar_action: user?.avatar_action || null,
    };
  }
}
