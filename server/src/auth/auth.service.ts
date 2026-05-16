import { Injectable } from '@nestjs/common';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import axios from 'axios';

@Injectable()
export class AuthService {
  /**
   * 通过设备ID登录（适用于H5/开发环境）
   */
  async loginByDeviceId(deviceId: string): Promise<{ user_id: string; is_new: boolean }> {
    const supabase = getSupabaseClient();

    // 查找已有用户
    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('device_id', deviceId)
      .single();

    if (existing) {
      return { user_id: existing.id, is_new: false };
    }

    // 创建新用户
    const { data: newUser, error } = await supabase
      .from('users')
      .insert({ device_id: deviceId, nickname: '新用户' })
      .select('id')
      .single();

    if (error || !newUser) {
      console.error('创建用户失败:', error);
      throw new Error(`创建用户失败: ${error?.message}`);
    }

    console.log('新用户注册成功 - device_id:', deviceId, 'user_id:', newUser.id);
    return { user_id: newUser.id, is_new: true };
  }

  /**
   * 通过微信code登录（适用于小程序生产环境）
   */
  async loginByWxCode(code: string): Promise<{ user_id: string; is_new: boolean }> {
    const appid = process.env.WX_APPID;
    const secret = process.env.WX_SECRET;

    if (!appid || !secret) {
      // 没有配置微信AppID/Secret，降级为device_id模式
      console.log('未配置WX_APPID/WX_SECRET，降级为device_id登录');
      return this.loginByDeviceId(`wx_${code}`);
    }

    try {
      const wxRes = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
        params: {
          appid,
          secret,
          js_code: code,
          grant_type: 'authorization_code',
        },
      });

      const openid = wxRes.data?.openid;
      if (!openid) {
        console.error('微信登录失败:', wxRes.data);
        throw new Error('微信登录失败');
      }

      const supabase = getSupabaseClient();

      // 查找已有用户
      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .eq('openid', openid)
        .single();

      if (existing) {
        return { user_id: existing.id, is_new: false };
      }

      // 创建新用户
      const { data: newUser, error } = await supabase
        .from('users')
        .insert({ openid, nickname: '新用户' })
        .select('id')
        .single();

      if (error || !newUser) {
        console.error('创建用户失败:', error);
        throw new Error(`创建用户失败: ${error?.message}`);
      }

      console.log('微信用户注册成功 - openid:', openid, 'user_id:', newUser.id);
      return { user_id: newUser.id, is_new: true };
    } catch (err) {
      console.error('微信登录异常，降级为device_id:', err);
      return this.loginByDeviceId(`wx_fallback_${code}`);
    }
  }

  /**
   * 获取或验证用户
   */
  async getOrCreateUser(userId?: string, deviceId?: string): Promise<string> {
    if (userId) {
      const supabase = getSupabaseClient();
      const { data } = await supabase.from('users').select('id').eq('id', userId).single();
      if (data) return data.id;
    }

    // userId无效，通过deviceId获取或创建
    const result = await this.loginByDeviceId(deviceId || `auto_${Date.now()}`);
    return result.user_id;
  }
}
