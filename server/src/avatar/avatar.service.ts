// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { ImageGenerationClient, Config, S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const AVATAR_IMAGE_PROMPT = `Create a full-body portrait of a person based on the reference photo.

CRITICAL RULES - FOLLOW EXACTLY:

1. BACKGROUND: Pure white background (#FFFFFF), like a professional product photo. No gradient, no texture. Minimal props only if needed for context (e.g. a yoga mat for yoga pose, a chair for seated pose). Keep props photorealistic, not cartoon.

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

  /** 根据已上传的照片 URL 生成虚拟形象静态图片 */
  async createAvatarFromUrl(userId: string, photoUrl: string) {
    if (!userId) throw new Error('用户ID不存在');

    // Generate avatar image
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

    // Upload avatar image to TOS
    const finalImageUrl = await this.downloadAndUpload(
      avatarImageUrl,
      `avatars/static/${userId}_${Date.now()}.png`,
      'image/png',
    );
    console.log('[Avatar] 形象图片上传TOS完成:', finalImageUrl);

    // Save to database
    await getSupabaseClient()
      .from('users')
      .update({ avatar_image_url: finalImageUrl })
      .eq('id', userId);

    return { avatar_image_url: finalImageUrl };
  }

  async getAvatar(userId: string) {
    if (!userId) throw new Error('用户ID不存在');

    const { data, error } = await getSupabaseClient()
      .from('users')
      .select('avatar_image_url')
      .eq('id', userId)
      .single();

    if (error || !data) return null;
    return data;
  }
}
