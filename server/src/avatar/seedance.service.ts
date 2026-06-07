import { Injectable, Logger } from '@nestjs/common';
import {
  VideoGenerationClient,
  ImageGenerationClient,
  Content,
} from 'coze-coding-dev-sdk';
import { getSupabaseClient } from '../storage/database/supabase-client';

const ACTIONS = ['smile', 'wave', 'nod', 'turn'] as const;
type ActionType = (typeof ACTIONS)[number];

const ACTION_PROMPTS: Record<ActionType, string> = {
  smile:
    'The person smiles gently, showing a warm and natural smile. Eyes slightly squinted with joy. Subtle head tilt.',
  wave:
    'The person raises one hand and waves hello with a friendly gesture. Natural arm movement, relaxed posture.',
  nod:
    'The person nods their head slowly and gently in agreement. Subtle and natural downward-upward head movement.',
  turn:
    'The person slowly turns their body to the side, then turns back to face front. Smooth rotation showing profile then front view.',
};

const BASE_VIDEO_PROMPT = `A short video of a virtual avatar character standing in a studio with pure white (#FFFFFF) background.

STYLE RULES (HIGHEST PRIORITY):
- The body, clothes, skin, hands, and any props must be 100% PHOTOREALISTIC — real photographic quality, NOT cartoon, NOT illustrated, NOT 3D rendered.
- ONLY the face uses a light 3D cartoon rendering style (similar to Pixar/Disney character style).
- The cartoon face MUST preserve the original photo's facial structure: face shape, eye shape, nose shape, mouth shape, eyebrow shape, skin tone, hairstyle, and glasses if any. Only the rendering STYLE changes, NOT the identity.
- The transition between cartoon face and realistic body must be seamless and natural.
- NO exaggerated anime features. NO fully cartoon body. NO made-up facial features. NO text or watermarks. NO cluttered background.
- The person wears comfortable white pajamas (matching the gender and body type from the reference photo).

ACTION: `;

@Injectable()
export class SeedanceService {
  private readonly logger = new Logger(SeedanceService.name);
  private readonly videoClient: VideoGenerationClient;
  private readonly imgClient: ImageGenerationClient;

  constructor() {
    this.videoClient = new VideoGenerationClient();
    this.imgClient = new ImageGenerationClient();
  }

  isValidAction(action: string): action is ActionType {
    return ACTIONS.includes(action as ActionType);
  }

  getActions(): string[] {
    return [...ACTIONS];
  }

  /** 生成虚拟形象静态参考图（图生图） */
  async generateAvatarImage(photoUrl: string): Promise<string> {
    const prompt = `A full-body portrait of a virtual avatar character standing in a studio with pure white (#FFFFFF) background.

STYLE RULES (HIGHEST PRIORITY):
- The body, clothes, skin, hands must be 100% PHOTOREALISTIC — real photographic quality. NOT cartoon, NOT illustrated, NOT 3D rendered, NOT cel-shaded.
- ONLY the face uses a light 3D cartoon rendering style (similar to Pixar/Disney character style).
- The cartoon face MUST preserve the original photo's facial structure: face shape, eye shape, nose shape, mouth shape, eyebrow shape, skin tone, hairstyle, and glasses if any. Only the rendering STYLE changes, NOT the identity.
- The transition between cartoon face and realistic body must be seamless and natural.
- NO exaggerated anime features. NO fully cartoon body. NO made-up facial features. NO text or watermarks. NO cluttered background.
- The person wears comfortable white pajamas (matching the gender and body type from the reference photo).
- The person stands naturally with arms at sides, facing the camera directly.`;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const response = await (this.imgClient as any).generate({
      model: 'doubao-seedream-4-5-251128',
      prompt,
      image: photoUrl,
      size: '1K',
    });

    const helper = this.imgClient.getResponseHelper(response);
    if (!helper.success || !helper.imageUrls?.length) {
      throw new Error(
        `Avatar image generation failed: ${helper.errorMessages?.join(', ') || 'Unknown error'}`,
      );
    }
    return helper.imageUrls[0];
  }

  /** 创建视频生成任务（异步提交 + 写入 DB） */
  async createVideoTask(
    userId: string,
    photoUrl: string,
    action: ActionType,
  ): Promise<{ id: string; task_id: string; status: string }> {
    const actionPrompt = ACTION_PROMPTS[action];
    const fullPrompt = BASE_VIDEO_PROMPT + actionPrompt;

    // 构建 Content 数组（图生视频：photoUrl 作为 first_frame）
    const content: Content[] = [
      {
        type: 'image_url',
        image_url: { url: photoUrl },
        role: 'first_frame',
      },
      {
        type: 'text',
        text: fullPrompt,
      },
    ];

    // 先写入 DB 记录
    const supabase = getSupabaseClient();
    const { data: record, error: dbError } = await supabase
      .from('avatar_video_tasks')
      .insert({
        user_id: userId,
        action,
        photo_url: photoUrl,
        status: 'queued',
      })
      .select('id')
      .single();

    if (dbError || !record) {
      this.logger.error(`[Seedance] DB insert failed: ${dbError?.message}`);
      throw new Error(`Failed to save task: ${dbError?.message}`);
    }

    // 异步启动视频生成（不等待完成）
    this.generateVideoAsync(record.id, content, userId).catch((err) => {
      this.logger.error(`[Seedance] Async video generation failed: ${err.message}`);
    });

    return {
      id: record.id,
      task_id: record.id, // 使用 DB record id 作为 task_id
      status: 'queued',
    };
  }

  /** 后台异步生成视频 */
  private async generateVideoAsync(
    recordId: string,
    content: Content[],
    userId: string,
  ): Promise<void> {
    const supabase = getSupabaseClient();

    // 更新状态为 processing
    await supabase
      .from('avatar_video_tasks')
      .update({ status: 'processing', updated_at: new Date().toISOString() })
      .eq('id', recordId);

    try {
      // 调试：打印请求参数
      this.logger.log(`[Seedance] Creating video task ${recordId}, content: ${JSON.stringify(content).substring(0, 200)}`);

      // 调用同步 API（SDK 内部会轮询直到完成）
      const response = await this.videoClient.videoGeneration(
        content,
        {
          model: 'doubao-seedance-2-0-260128',
          resolution: '720p',
          duration: 5,
          maxWaitTime: 300,
          watermark: false,
          generateAudio: false,
        },
      );

      if (response.videoUrl) {
        // 生成成功，更新 DB
        await supabase
          .from('avatar_video_tasks')
          .update({
            status: 'completed',
            video_url: response.videoUrl,
            task_id: response.response?.id || recordId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', recordId);

        this.logger.log(
          `[Seedance] Video task ${recordId} completed, video: ${response.videoUrl}`,
        );
      } else {
        // 生成失败
        const errMsg = response.response?.error_message || 'Video generation returned no URL';
        await supabase
          .from('avatar_video_tasks')
          .update({
            status: 'failed',
            error_message: errMsg,
            task_id: response.response?.id || recordId,
            updated_at: new Date().toISOString(),
          })
          .eq('id', recordId);

        this.logger.error(`[Seedance] Video task ${recordId} failed: ${errMsg}`);
      }
    } catch (err) {
      // 异常
      const errMsg = err?.response?.data?.error_message || err?.response?.data?.message || err?.message || 'Unknown error';
      const errDetail = err?.response?.data ? JSON.stringify(err.response.data) : '';
      const errFull = JSON.stringify(err, Object.getOwnPropertyNames(err), 2).substring(0, 500);
      await supabase
        .from('avatar_video_tasks')
        .update({
          status: 'failed',
          error_message: `${errMsg} ${errDetail}`,
          updated_at: new Date().toISOString(),
        })
        .eq('id', recordId);

      this.logger.error(`[Seedance] Video task ${recordId} exception: ${errMsg} ${errDetail}`);
      this.logger.error(`[Seedance] Full error: ${errFull}`);
    }
  }

  /** 查询视频任务状态 */
  async queryVideoTask(
    userId: string,
    recordId: string,
  ): Promise<{
    id: string;
    action: string;
    status: string;
    video_url: string | null;
    error_message: string | null;
  }> {
    const supabase = getSupabaseClient();

    const { data: record, error } = await supabase
      .from('avatar_video_tasks')
      .select('*')
      .eq('id', recordId)
      .eq('user_id', userId)
      .single();

    if (error || !record) {
      throw new Error('Task not found');
    }

    return {
      id: record.id,
      action: record.action,
      status: record.status,
      video_url: record.video_url,
      error_message: record.error_message,
    };
  }

  /** 获取用户所有视频 */
  async getUserVideos(userId: string): Promise<
    Array<{
      id: string;
      action: string;
      status: string;
      video_url: string | null;
      photo_url: string | null;
      created_at: string;
    }>
  > {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('avatar_video_tasks')
      .select('id, action, status, video_url, photo_url, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch videos: ${error.message}`);
    }
    return data || [];
  }
}
