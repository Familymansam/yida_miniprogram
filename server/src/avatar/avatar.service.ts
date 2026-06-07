// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { ImageGenerationClient, Config, S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const AVATAR_IMAGE_PROMPT = `A full-body portrait of a person wearing pajamas, standing on a pure white background (#FFFFFF).

STYLE INSTRUCTION (HIGHEST PRIORITY):
- BODY from neck down: 100% REAL PHOTOGRAPH. Real skin, real fabric, real lighting. Indistinguishable from a camera photo. NOT illustrated, NOT animated, NOT cartoon, NOT 3D render, NOT cel-shaded.
- FACE only: Light 2D cartoon rendering style (like Pixar/Disney). Preserve the person's exact facial features, gender, skin tone, and hairstyle from the reference photo. The cartoon style only changes shading technique, NOT identity.

BODY DETAILS (MUST BE PHOTOREALISTIC):
- Real human skin with natural texture, pores, and subtle tone variations
- Realistic body proportions matching the reference person
- Natural hands, arms, legs, neck with anatomical accuracy
- Real cotton fabric texture on pajamas with natural wrinkles and folds
- Soft studio lighting with realistic shadows on body and clothing

CLOTHING: Cozy pajama set - soft cream/beige cotton pajama top with subtle piping, matching pajama bottoms. Real cotton fabric appearance. Gender-appropriate cut.

POSE: Standing naturally, full body visible, facing forward, gentle smile, arms relaxed at sides.

BACKGROUND: Pure white (#FFFFFF). No props, no furniture, no gradient.

COMPOSITION: Person fills about 80% of frame height. Centered.

REMINDER: Everything below the neck is a REAL PHOTO. Only the face area uses cartoon rendering. The person's gender MUST match the reference photo.`;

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

    // Generate avatar image using image-to-image (reference photo passed via `image` param)
    const imgClient = new ImageGenerationClient(new Config());
    console.log('[Avatar] 开始生成虚拟形象图片, 参考照片:', photoUrl);
    const imgResult = await imgClient.generate({
      prompt: AVATAR_IMAGE_PROMPT,
      image: photoUrl,
      size: '1K',
      watermark: false,
    });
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
