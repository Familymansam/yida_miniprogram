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

  async createAvatar(userId: string, file: Express.Multer.File) {
    if (!userId) throw new Error('用户ID不存在');

    // Step 1: Upload user's photo to TOS
    const buffer = file.buffer;
    const contentType = file.mimetype || 'image/jpeg';
    const ext = contentType.split('/')[1] || 'jpg';
    const uploadResult = await this.storage.uploadFromBuffer({
      buffer,
      key: `avatars/user_photos/${userId}_${Date.now()}.${ext}`,
      contentType,
    });
    const userPhotoUrl = uploadResult.url || uploadResult;

    // Step 2: Generate avatar image with cartoon head + real body
    const imgClient = new ImageGenerationClient(new Config());
    const avatarPrompt = `${AVATAR_PROMPT_PREFIX}\n\nUse this reference photo for the character's face and appearance: ${userPhotoUrl}`;
    const imgResult = await imgClient.generate({ prompt: avatarPrompt, size: '16:9' });
    const avatarImageUrl = imgClient.getResponseHelper(imgResult);

    // Step 3: Upload avatar image to TOS
    const avatarUploadResult = await this.storage.uploadFromUrl({
      url: avatarImageUrl,
      key: `avatars/static/${userId}_${Date.now()}.png`,
      contentType: 'image/png',
    });
    const avatarImageKey = avatarUploadResult.url || avatarUploadResult;

    // Step 4: Generate idle animation video using the avatar image as first frame
    const vidClient = new VideoGenerationClient(new Config());
    const idlePrompt = ACTION_PROMPTS['idle'];
    const videoResult = await vidClient.videoGeneration(
      [
        { type: 'image_url', image_url: { url: avatarImageKey } },
        { type: 'text', text: idlePrompt },
      ],
      { model: 'doubao-seedance-1-5-pro-251215', ratio: '16:9' }
    );

    let videoUrl: string;
    const videoResponse = await videoResult;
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

    // Step 5: Upload video to TOS
    const videoUploadResult = await this.storage.uploadFromUrl({
      url: videoUrl,
      key: `avatars/videos/${userId}_${Date.now()}.mp4`,
      contentType: 'video/mp4',
    });
    const finalVideoUrl = videoUploadResult.url || videoUploadResult;

    // Step 6: Save to database
    await getSupabaseClient()
      .from('users')
      .update({
        avatar_image_url: avatarImageKey,
        avatar_video_url: finalVideoUrl,
        avatar_action: 'idle',
      })
      .eq('id', userId);

    return { avatar_image_url: avatarImageKey, avatar_video_url: finalVideoUrl, action: 'idle' };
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
    const videoResult = await vidClient.videoGeneration(
      [
        { type: 'image_url', image_url: { url: user.avatar_image_url } },
        { type: 'text', text: actionPrompt },
      ],
      { model: 'doubao-seedance-1-5-pro-251215', ratio: '16:9' }
    );

    let videoUrl: string;
    const videoResponse = await videoResult;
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

    // Upload to TOS
    const videoUploadResult = await this.storage.uploadFromUrl({
      url: videoUrl,
      key: `avatars/videos/${userId}_${action}_${Date.now()}.mp4`,
      contentType: 'video/mp4',
    });
    const finalVideoUrl = videoUploadResult.url || videoUploadResult;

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
