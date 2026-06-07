// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { ImageGenerationClient, Config, S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

const AVATAR_IMAGE_PROMPT = `Create a full-body portrait based on the reference photo. The person's GENDER, AGE, BODY TYPE, and SKIN TONE must exactly match the reference photo.

CRITICAL RULES - FOLLOW EXACTLY:

1. GENDER MATCH (MOST IMPORTANT): The generated person MUST be the SAME GENDER as the person in the reference photo. If the reference is female, generate female. If male, generate male. Match the body shape, shoulder width, hip width, and overall silhouette accordingly.

2. BACKGROUND: Pure white background (#FFFFFF), like a professional product photo. No gradient, no texture. No props, no furniture. Just the person on white.

3. BODY: 100% PHOTOREALISTIC human body. NOT cartoon, NOT illustrated, NOT 3D rendered. The body must look like a REAL PHOTOGRAPH taken with a camera:
   - Real human skin texture with natural pores and subtle variations
   - Realistic body proportions matching the reference person's build
   - Natural anatomical details on hands, arms, legs, neck
   - Real fabric texture on clothing with natural wrinkles and folds
   - Realistic lighting and shadows on the body

4. FACE ONLY: Apply a subtle 2D cel-shaded cartoon filter to the FACE AREA ONLY. The face should look like a Pixar/Disney character BUT must preserve the EXACT identity from the reference photo:
   - Same gender (CRITICAL)
   - Same face shape and contour
   - Same eye shape, eye size, eye color
   - Same nose shape and bridge
   - Same mouth shape and lip proportions
   - Same eyebrow shape, thickness, and color
   - Same skin tone as reference
   - Same hairstyle, hair color, hair length, and hair texture
   - The cartoon effect only changes the RENDERING STYLE (cleaner lines, flatter shading on face), NOT the person's identity, gender, or facial structure

5. CLOTHING: The person wears a cozy pajama set - soft cream/beige cotton pajama top with subtle piping, matching pajama bottoms. Fabric must look like real cotton with natural folds. The pajama style should match the person's gender (feminine cut for female, masculine cut for male).

6. POSE: Standing naturally, full body visible from head to toe, facing forward, relaxed posture with a gentle smile. Arms relaxed at sides.

7. LIGHTING: Soft, even studio lighting from the front. No harsh shadows. Clean product-photo lighting on the body.

8. COMPOSITION: The person fills about 80% of the frame height. Centered. White space around all edges.

CRITICAL: The body, skin, clothing, and everything below the neck is 100% PHOTOREALISTIC. Only the FACE has a cartoon filter. The person's GENDER must match the reference photo exactly.`;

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
