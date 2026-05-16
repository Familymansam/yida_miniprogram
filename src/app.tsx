import { PropsWithChildren, useEffect } from 'react';
import Taro from '@tarojs/taro';
import { LucideTaroProvider } from 'lucide-react-taro';
import { Network } from '@/network';
import '@/app.css';
import { Toaster } from '@/components/ui/toast';
import { Preset } from './presets';

/** 确保用户已登录，获取 user_id 并存储到本地 */
async function ensureLogin() {
  // 检查本地是否已有 user_id
  const existingUserId = Taro.getStorageSync('user_id');
  if (existingUserId) {
    console.log('[Auth] 已有用户ID:', existingUserId);
    return;
  }

  try {
    // 尝试微信登录获取 code
    let loginData: Record<string, string> = {};

    try {
      const loginRes = await Taro.login();
      if (loginRes.code) {
        loginData.code = loginRes.code;
      }
    } catch {
      // H5环境不支持Taro.login，忽略
    }

    // 生成设备ID作为降级方案
    if (!loginData.code) {
      let deviceId = Taro.getStorageSync('device_id');
      if (!deviceId) {
        deviceId = `dev_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
        Taro.setStorageSync('device_id', deviceId);
      }
      loginData.device_id = deviceId;
    }

    console.log('[Auth] 登录请求:', loginData);

    const res = await Network.request({
      url: '/api/auth/login',
      method: 'POST',
      data: loginData,
    });

    const resData = res.data as any;
    console.log('[Auth] 登录响应:', resData);

    if (resData?.code === 200 && resData?.data?.user_id) {
      Taro.setStorageSync('user_id', resData.data.user_id);
      console.log('[Auth] 登录成功, user_id:', resData.data.user_id, 'is_new:', resData.data.is_new);
    } else {
      console.error('[Auth] 登录失败:', resData);
    }
  } catch (err) {
    console.error('[Auth] 登录异常:', err);
  }
}

const App = ({ children }: PropsWithChildren) => {
  useEffect(() => {
    ensureLogin();
  }, []);

  return (
    <LucideTaroProvider defaultColor="#000" defaultSize={24}>
      <Preset>{children}</Preset>
      <Toaster />
    </LucideTaroProvider>
  );
};

export default App;
