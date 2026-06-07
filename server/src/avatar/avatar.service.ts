// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { ImageGenerationClient, Config, S3Storage } from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// Step 1 prompt: 写实全身照（穿睡衣、白底）
const BODY_PROMPT = `A full-body photograph of a person wearing cozy pajamas, standing on a pure white background (#FFFFFF).

STYLE: 100% REAL PHOTOGRAPH taken with a professional camera. NOT cartoon, NOT illustrated, NOT animated, NOT 3D rendered. Photorealistic in every detail.

BODY DETAILS:
- Real human skin with natural texture, pores, and subtle tone variations
- Realistic body proportions, natural hands, arms, legs with anatomical accuracy
- Real cotton fabric texture on pajamas with natural wrinkles and folds
- Soft studio lighting with realistic shadows

CLOTHING: Cozy pajama set - soft cream/beige cotton pajama top with subtle piping, matching pajama bottoms. Real cotton fabric appearance. Gender-appropriate cut matching the reference photo.

POSE: Standing naturally, full body visible from head to toe, facing forward, relaxed posture, gentle smile, arms relaxed at sides.

BACKGROUND: Pure white (#FFFFFF). No props, no furniture, no gradient.

COMPOSITION: Person fills about 80% of frame height. Centered with white space around edges.

CRITICAL: This must look like a REAL PHOTO. The person's gender, body type, skin tone, and hairstyle MUST match the reference photo exactly.`;

// Step 2 prompt: 卡通头像（仅头部肩部）
const FACE_PROMPT = `A portrait illustration of a person's head and shoulders in 3D cartoon style (Pixar/Disney animation style).

CRITICAL RULES:
1. The face MUST preserve the EXACT identity from the reference photo: same face shape, eye shape and color, nose shape, mouth shape, eyebrow shape and color, skin tone, and hairstyle/color/length.
2. Only the RENDERING STYLE changes to 3D cartoon (smooth skin, larger expressive eyes, clean lines). The person's identity and gender MUST remain the same.
3. The person wears the same cream/beige pajama top visible at the shoulders.
4. Background: Pure white (#FFFFFF).
5. The face should be clearly visible from a front-facing angle, showing the full face and hair.
6. The cartoon style should be a LIGHT transformation - recognizable as the same person, just in an animated rendering style.`;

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

  /** 仅上传用户照片到 TOS，快速返回 URL */
  async uploadUserPhoto(userId: string, file: Express.Multer.File): Promise<string> {
    const url = await this.uploadBuffer(
      file.buffer,
      `avatars/user_photos/${userId}_${Date.now()}.jpg`,
      file.mimetype || 'image/jpeg',
    );
    console.log('[Avatar] 用户照片上传完成:', url);
    return url;
  }

  /** 两步生成虚拟形象：1)写实全身照 2)卡通头像 → 前端合成 */
  async createAvatarFromUrl(userId: string, photoUrl: string) {
    if (!userId) throw new Error('用户ID不存在');

    const imgClient = new ImageGenerationClient(new Config());
    const timestamp = Date.now();

    // ===== Step 1: 生成写实全身照 =====
    console.log('[Avatar] Step 1: 生成写实全身照, 参考照片:', photoUrl);
    const bodyResult = await imgClient.generate({
      prompt: BODY_PROMPT,
      image: photoUrl,
      size: '1K',
      watermark: false,
    });
    const bodyHelper = imgClient.getResponseHelper(bodyResult);
    if (!bodyHelper.success || !bodyHelper.imageUrls?.[0]) {
      console.error('[Avatar] 写实全身照生成失败:', bodyHelper.errorMessages);
      throw new Error(`写实全身照生成失败: ${bodyHelper.errorMessages?.join(', ') || '未知错误'}`);
    }
    const bodyImageUrl = bodyHelper.imageUrls[0];
    console.log('[Avatar] 写实全身照生成完成:', bodyImageUrl);

    // 上传写实全身照到 TOS
    const finalBodyUrl = await this.downloadAndUpload(
      bodyImageUrl,
      `avatars/body/${userId}_${timestamp}.png`,
      'image/png',
    );
    console.log('[Avatar] 写实全身照上传TOS完成:', finalBodyUrl);

    // ===== Step 2: 生成卡通头像 =====
    console.log('[Avatar] Step 2: 生成卡通头像, 参考照片:', photoUrl);
    const faceResult = await imgClient.generate({
      prompt: FACE_PROMPT,
      image: photoUrl,
      size: '1K',
      watermark: false,
    });
    const faceHelper = imgClient.getResponseHelper(faceResult);
    if (!faceHelper.success || !faceHelper.imageUrls?.[0]) {
      console.error('[Avatar] 卡通头像生成失败:', faceHelper.errorMessages);
      throw new Error(`卡通头像生成失败: ${faceHelper.errorMessages?.join(', ') || '未知错误'}`);
    }
    const faceImageUrl = faceHelper.imageUrls[0];
    console.log('[Avatar] 卡通头像生成完成:', faceImageUrl);

    // 上传卡通头像到 TOS
    const finalFaceUrl = await this.downloadAndUpload(
      faceImageUrl,
      `avatars/face/${userId}_${timestamp}.png`,
      'image/png',
    );
    console.log('[Avatar] 卡通头像上传TOS完成:', finalFaceUrl);

    // ===== 保存到数据库 =====
    await getSupabaseClient()
      .from('users')
      .update({
        avatar_image_url: finalBodyUrl,
        avatar_face_url: finalFaceUrl,
      })
      .eq('id', userId);

    return {
      avatar_image_url: finalBodyUrl,
      avatar_face_url: finalFaceUrl,
    };
  }

  async getAvatar(userId: string) {
    if (!userId) throw new Error('用户ID不存在');

    const { data, error } = await getSupabaseClient()
      .from('users')
      .select('avatar_image_url, avatar_face_url')
      .eq('id', userId)
      .single();

    if (error || !data) return null;
    return data;
  }
}
