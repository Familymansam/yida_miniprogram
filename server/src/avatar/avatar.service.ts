// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { ImageGenerationClient, VideoGenerationClient, Config, S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const AVATAR_IMAGE_PROMPT = `Create a full-body portrait of a person based on the reference photo.

CRITICAL RULES - FOLLOW EXACTLY:

1. BACKGROUND: Pure white background (#FFFFFF), like a professional product photo. No gradient, no texture, no props, no furniture. Just clean white.

2. BODY: Completely PHOTOREALISTIC human body. Real skin texture, real muscle tone, real proportions. Real fabric texture on clothing. The body must look like a real photograph.

3. FACE: The face should be rendered in a soft 2D cel-shaded cartoon style (Pixar/Disney inspired), BUT it MUST preserve the EXACT facial identity from the reference photo:
   - Same face shape and contour
   - Same eye shape, eye size relative to face
   - Same nose shape and bridge
   - Same mouth shape and lip proportions
   - Same eyebrow shape and thickness
   - Same skin tone
   - Same hairstyle, hair color, and hair texture
   - The cartoonization only changes the RENDERING STYLE (flat shading, clean lines), NOT the person's identity

4. CLOTHING: The person is wearing a cozy pajama set - light beige/cream cotton pajama top with subtle piping, matching pajama bottoms. The fabric must look like real cotton with natural folds and texture.

5. POSE: Standing naturally, full body visible from head to toe, facing forward, relaxed posture with a gentle smile.

6. LIGHTING: Soft, even studio lighting from the front. No harsh shadows. Clean product-photo lighting.

7. COMPOSITION: The person should fill about 80% of the frame height. Centered. White space around all edges.

IMPORTANT: Only the FACE is cartoon-styled. Everything else (body, skin, clothing, hair texture) is photorealistic.`;

const ACTION_PROMPTS: Record<string, string> = {
  idle: 'The person is standing naturally on a pure white background, gently smiling, with subtle natural breathing motion and a very slight body sway. No props. The body and clothing remain photorealistic, only the face is cartoon-styled. Clean, minimal idle animation.',
  sleeping: 'The person is sleeping peacefully on a pure white background. A real photorealistic bed or sofa is visible beneath them, with a real photorealistic pillow and a cozy blanket. The furniture and bedding must be real photographic objects, not cartoon. The person has eyes closed, breathing slowly and rhythmically. Peaceful sleeping animation.',
  reading: 'The person is sitting in a real photorealistic armchair on a pure white background, holding a real photorealistic open book with both hands, eyes focused on the pages. Occasionally turning a page, slight head tilt. The armchair and book must be real photographic objects, not cartoon. Cozy reading animation.',
  yoga: 'The person is doing a yoga pose on a pure white background. A real photorealistic yoga mat (purple or dark blue, with realistic rubber texture) is visible on the floor beneath them. The person is doing a tree pose (Vrksasana) - standing on one leg with the other foot placed on the inner thigh, arms raised above the head in a prayer position. The yoga mat must be a real photographic object, not cartoon. Slow, graceful balance animation.',
};

/** Extract video URL from SDK response, handling various response formats */
function extractVideoUrl(videoResponse: unknown): string {
  if (typeof videoResponse === 'string') return videoResponse;
  const r = videoResponse as Record<string, unknown>;
  if (typeof r?.videoUrl === 'string') return r.videoUrl;
  if (typeof r?.response?.content?.video_url === 'string') return r.response.content.video_url;
  if (typeof r?.video_url === 'string') return r.video_url;
  if (typeof r?.data?.video_url === 'string') return r.data.video_url;
  if (typeof r?.data?.url === 'string') return r.data.url;
  if (typeof r?.url === 'string') return r.url;
  console.error('[Avatar] 视频生成结果格式异常:', JSON.stringify(videoResponse).substring(0, 500));
  throw new Error('视频生成结果格式异常');
}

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

  private async uploadBuffer(buffer: Buffer, fileName: string, contentType: string): Promise<string> {
    const key = await this.storage.uploadFile({ fileContent: buffer, fileName, contentType });
    return this.storage.generatePresignedUrl({ key, expireTime: 86400 * 30 });
  }

  private async downloadAndUpload(sourceUrl: string, fileName: string, contentType: string): Promise<string> {
    const response = await fetch(sourceUrl);
    const buffer = Buffer.from(await response.arrayBuffer());
    return this.uploadBuffer(buffer, fileName, contentType);
  }

  /** 仅上传用户照片到 TOS，快速返回 URL（避免 uploadFile 超时） */
  async uploadUserPhoto(userId: string, file: Express.Multer.File): Promise<string> {
    const url = await this.uploadBuffer(
      file.buffer,
      `avatars/user_photos/${userId}_${Date.now()}.jpg`,
      file.mimetype || 'image/jpeg',
    );
    console.log('[Avatar] 用户照片上传完成:', url);
    return url;
  }

  /** 根据已上传的照片 URL 生成虚拟形象（通过 request 调用，超时更长） */
  async createAvatarFromUrl(userId: string, photoUrl: string) {
    if (!userId) throw new Error('用户ID不存在');

    // Step 1: Generate avatar image
    const imgClient = new ImageGenerationClient(new Config());
    const prompt = `${AVATAR_IMAGE_PROMPT}\n\nReference photo: ${photoUrl}`;
    console.log('[Avatar] 开始生成虚拟形象图片...');
    const imgResult = await imgClient.generate({ prompt, size: '1K', watermark: false });
    const imgHelper = imgClient.getResponseHelper(imgResult);
    if (!imgHelper.success || !imgHelper.imageUrls?.[0]) {
      console.error('[Avatar] 形象图片生成失败:', imgHelper.errorMessages);
      throw new Error(`形象图片生成失败: ${imgHelper.errorMessages?.join(', ') || '未知错误'}`);
    }
    const avatarImageUrl = imgHelper.imageUrls[0];
    console.log('[Avatar] 形象图片生成完成:', avatarImageUrl);

    // Step 2: Upload avatar image to TOS
    const finalImageUrl = await this.downloadAndUpload(
      avatarImageUrl,
      `avatars/static/${userId}_${Date.now()}.png`,
      'image/png',
    );
    console.log('[Avatar] 形象图片上传TOS完成:', finalImageUrl);

    // Step 3: Generate idle video
    const vidClient = new VideoGenerationClient(new Config());
    console.log('[Avatar] 开始生成待机视频...');
    const videoResult = await vidClient.videoGeneration(
      [
        { type: 'image_url', image_url: { url: finalImageUrl } },
        { type: 'text', text: ACTION_PROMPTS['idle'] },
      ],
      { model: 'doubao-seedance-1-5-pro-251215', ratio: '1:1' }
    );
    const videoUrl = extractVideoUrl(await videoResult);
    console.log('[Avatar] 视频生成完成:', videoUrl);

    // Step 4: Upload video to TOS
    const finalVideoUrl = await this.downloadAndUpload(
      videoUrl,
      `avatars/videos/${userId}_idle_${Date.now()}.mp4`,
      'video/mp4',
    );
    console.log('[Avatar] 视频上传TOS完成:', finalVideoUrl);

    // Step 5: Save to database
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

    const { data: user } = await getSupabaseClient()
      .from('users')
      .select('avatar_image_url')
      .eq('id', userId)
      .single();

    if (!user?.avatar_image_url) {
      throw new Error('请先创建虚拟形象');
    }

    const vidClient = new VideoGenerationClient(new Config());
    console.log(`[Avatar] 开始生成动作视频[${action}]...`);
    const videoResult = await vidClient.videoGeneration(
      [
        { type: 'image_url', image_url: { url: user.avatar_image_url } },
        { type: 'text', text: ACTION_PROMPTS[action] },
      ],
      { model: 'doubao-seedance-1-5-pro-251215', ratio: '1:1' }
    );
    const videoUrl = extractVideoUrl(await videoResult);
    console.log(`[Avatar] 动作视频[${action}]生成完成:`, videoUrl);

    const finalVideoUrl = await this.downloadAndUpload(
      videoUrl,
      `avatars/videos/${userId}_${action}_${Date.now()}.mp4`,
      'video/mp4',
    );
    console.log(`[Avatar] 动作视频[${action}]上传TOS完成:`, finalVideoUrl);

    await getSupabaseClient()
      .from('users')
      .update({ avatar_video_url: finalVideoUrl, avatar_action: action })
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
