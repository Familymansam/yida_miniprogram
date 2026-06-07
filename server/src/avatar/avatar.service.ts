// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { ImageGenerationClient, VideoGenerationClient, Config, S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const AVATAR_PROMPT_PREFIX = `Create a portrait-style avatar character based on the reference photo.

STYLE REQUIREMENTS:
- The head/face is in a CARTOON/ANIME illustration style (2D cel-shaded, Pixar-inspired, cute and expressive with large eyes)
- The body is PHOTOREALISTIC - real skin texture, real proportions, real clothing fabric
- Full body visible from head to toe
- The character is wearing a cozy PAJAMA set: light beige cotton pajama top with subtle piping detail, matching pajama bottoms
- The character is standing in a professional PHOTOGRAPHY STUDIO setting
- Background: soft warm gray studio backdrop (#E8E4E0), NOT pure white or dark
- Studio props visible: a modern floor lamp with warm light on the left, a minimalist wooden side table with a small potted plant on the right, a soft area rug underfoot
- Lighting: professional three-point studio lighting, soft and warm, creating gentle shadows
- The character has a friendly, relaxed expression with a slight smile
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

  constructor() {
    this.storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: '',
      secretKey: '',
      bucketName: process.env.COZE_BUCKET_NAME,
      region: 'cn-beijing',
    });
  }

  /** Upload buffer to TOS, return presigned URL */
  private async uploadBuffer(
    buffer: Buffer,
    fileName: string,
    contentType: string,
  ): Promise<string> {
    const key = await this.storage.uploadFile({
      fileContent: buffer,
      fileName,
      contentType,
    });
    const url = await this.storage.generatePresignedUrl({
      key,
      expireTime: 86400 * 30,
    });
    return url;
  }

  /** Download from URL and upload to TOS, return presigned URL */
  private async downloadAndUpload(
    sourceUrl: string,
    fileName: string,
    contentType: string,
  ): Promise<string> {
    const response = await fetch(sourceUrl);
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    return this.uploadBuffer(buffer, fileName, contentType);
  }

  async createAvatar(userId: string, file: Express.Multer.File) {
    if (!userId) throw new Error('用户ID不存在');

    // Step 1: Upload user's photo to TOS
    const userPhotoUrl = await this.uploadBuffer(
      file.buffer,
      `avatars/user_photos/${userId}_${Date.now()}.jpg`,
      file.mimetype || 'image/jpeg',
    );
    console.log('[Avatar] 用户照片上传完成:', userPhotoUrl);

    // Step 2: Generate avatar image with cartoon head + real body
    const imgClient = new ImageGenerationClient(new Config());
    const avatarPrompt = `${AVATAR_PROMPT_PREFIX}\n\nUse this reference photo for the character's face and appearance: ${userPhotoUrl}`;
    console.log('[Avatar] 开始生成虚拟形象图片...');
    const imgResult = await imgClient.generate({ prompt: avatarPrompt, size: '16:9' });
    const imgHelper = imgClient.getResponseHelper(imgResult);
    if (!imgHelper.success || !imgHelper.imageUrls?.[0]) {
      console.error('[Avatar] 形象图片生成失败:', imgHelper.errorMessages);
      throw new Error(`形象图片生成失败: ${imgHelper.errorMessages?.join(', ') || '未知错误'}`);
    }
    const avatarImageUrl = imgHelper.imageUrls[0];
    console.log('[Avatar] 形象图片生成完成:', avatarImageUrl);

    // Step 3: Download avatar image and upload to TOS
    const finalImageUrl = await this.downloadAndUpload(
      avatarImageUrl,
      `avatars/static/${userId}_${Date.now()}.png`,
      'image/png',
    );
    console.log('[Avatar] 形象图片上传TOS完成:', finalImageUrl);

    // Step 4: Generate idle animation video using the avatar image as first frame
    const vidClient = new VideoGenerationClient(new Config());
    const idlePrompt = ACTION_PROMPTS['idle'];
    console.log('[Avatar] 开始生成待机视频...');
    const videoResult = await vidClient.videoGeneration(
      [
        { type: 'image_url', image_url: { url: finalImageUrl } },
        { type: 'text', text: idlePrompt },
      ],
      { model: 'doubao-seedance-1-5-pro-251215', ratio: '16:9' }
    );

    const videoResponse = await videoResult;
    console.log('[Avatar] 视频生成原始响应:', JSON.stringify(videoResponse).substring(0, 300));

    let videoUrl: string;
    if (typeof videoResponse === 'string') {
      videoUrl = videoResponse;
    } else if (videoResponse?.videoUrl) {
      videoUrl = videoResponse.videoUrl;
    } else if (videoResponse?.response?.content?.video_url) {
      videoUrl = videoResponse.response.content.video_url;
    } else if (videoResponse?.video_url) {
      videoUrl = videoResponse.video_url;
    } else if (videoResponse?.data?.video_url) {
      videoUrl = videoResponse.data.video_url;
    } else if (videoResponse?.data?.url) {
      videoUrl = videoResponse.data.url;
    } else if (videoResponse?.url) {
      videoUrl = videoResponse.url;
    } else {
      console.error('[Avatar] 视频生成结果格式异常:', JSON.stringify(videoResponse).substring(0, 500));
      throw new Error('视频生成结果格式异常');
    }
    console.log('[Avatar] 视频生成完成:', videoUrl);

    // Step 5: Download video and upload to TOS
    const finalVideoUrl = await this.downloadAndUpload(
      videoUrl,
      `avatars/videos/${userId}_${Date.now()}.mp4`,
      'video/mp4',
    );
    console.log('[Avatar] 视频上传TOS完成:', finalVideoUrl);

    // Step 6: Save to database
    await getSupabaseClient()
      .from('users')
      .update({
        avatar_image_url: finalImageUrl,
        avatar_video_url: finalVideoUrl,
        avatar_action: 'idle',
      })
      .eq('id', userId);

    return { avatar_image_url: finalImageUrl, avatar_video_url: finalVideoUrl, action: 'idle' };
  }

  async switchAction(userId: string, action: string) {
    if (!userId) throw new Error('用户ID不存在');

    const validActions = ['idle', 'sleeping', 'reading', 'yoga'];
    if (!validActions.includes(action)) {
      throw new Error('不支持的动作类型');
    }

    // Get user's avatar image
    const { data: user } = await getSupabaseClient()
      .from('users')
      .select('avatar_image_url')
      .eq('id', userId)
      .single();

    if (!user?.avatar_image_url) {
      throw new Error('请先创建虚拟形象');
    }

    // Generate new video with the action
    const vidClient = new VideoGenerationClient(new Config());
    const actionPrompt = ACTION_PROMPTS[action];
    console.log(`[Avatar] 开始生成动作视频[${action}]...`);
    const videoResult = await vidClient.videoGeneration(
      [
        { type: 'image_url', image_url: { url: user.avatar_image_url } },
        { type: 'text', text: actionPrompt },
      ],
      { model: 'doubao-seedance-1-5-pro-251215', ratio: '16:9' }
    );

    const videoResponse = await videoResult;
    console.log(`[Avatar] 动作视频[${action}]原始响应:`, JSON.stringify(videoResponse).substring(0, 300));

    let videoUrl: string;
    if (typeof videoResponse === 'string') {
      videoUrl = videoResponse;
    } else if (videoResponse?.videoUrl) {
      videoUrl = videoResponse.videoUrl;
    } else if (videoResponse?.response?.content?.video_url) {
      videoUrl = videoResponse.response.content.video_url;
    } else if (videoResponse?.video_url) {
      videoUrl = videoResponse.video_url;
    } else if (videoResponse?.data?.video_url) {
      videoUrl = videoResponse.data.video_url;
    } else if (videoResponse?.data?.url) {
      videoUrl = videoResponse.data.url;
    } else if (videoResponse?.url) {
      videoUrl = videoResponse.url;
    } else {
      console.error('[Avatar] 视频生成结果格式异常:', JSON.stringify(videoResponse).substring(0, 500));
      throw new Error('视频生成结果格式异常');
    }

    // Download and upload to TOS
    const finalVideoUrl = await this.downloadAndUpload(
      videoUrl,
      `avatars/videos/${userId}_${action}_${Date.now()}.mp4`,
      'video/mp4',
    );
    console.log(`[Avatar] 动作视频[${action}]上传TOS完成:`, finalVideoUrl);

    // Update database
    await getSupabaseClient()
      .from('users')
      .update({
        avatar_video_url: finalVideoUrl,
        avatar_action: action,
      })
      .eq('id', userId);

    return { avatar_video_url: finalVideoUrl, action };
  }

  async getAvatar(userId: string) {
    if (!userId) throw new Error('用户ID不存在');

    const { data, error } = await getSupabaseClient()
      .from('users')
      .select('avatar_image_url, avatar_video_url, avatar_action')
      .eq('id', userId)
      .single();

    if (error || !data) return null;
    return data;
  }
}
