import { useState, useEffect, useRef } from 'react'
import { View, Text, Video } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Network } from '@/network'
import {
  Smile,
  Hand,
  UserCheck,
  RotateCcw,
  Camera,

  Loader,
} from 'lucide-react-taro'
import './index.css'

type TaskStatus =
  | 'idle'
  | 'uploading'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'

interface VideoTask {
  id: string
  action: string
  status: string
  photo_url: string
  video_url: string | null
  created_at: string
}

const ACTION_LIST = [
  { key: 'smile', label: '微笑', icon: Smile },
  { key: 'wave', label: '挥手', icon: Hand },
  { key: 'nod', label: '点头', icon: UserCheck },
  { key: 'turn', label: '转身', icon: RotateCcw },
] as const

const STATUS_TEXT: Record<TaskStatus, string> = {
  idle: '',
  uploading: '正在上传照片...',
  queued: '排队中，请稍候...',
  processing: '视频生成中，预计 1-3 分钟...',
  completed: '',
  failed: '生成失败，请重试',
}

const isMiniApp = (Taro.getEnv() === Taro.ENV_TYPE.WEAPP || Taro.getEnv() === Taro.ENV_TYPE.TT)

export default function ProfilePage() {
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('idle')
  const [photoUrl, setPhotoUrl] = useState<string>('')
  const [currentVideoUrl, setCurrentVideoUrl] = useState<string>('')
  const [videos, setVideos] = useState<VideoTask[]>([])
  const [activeAction, setActiveAction] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string>('')
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // 加载用户已有视频
  useEffect(() => {
    loadVideos()
    return () => stopPolling()
  }, [])

  const loadVideos = async () => {
    try {
      const res = await Network.request({ url: '/api/avatar/videos' })
      console.log('[Avatar] Load videos response:', res.data)
      const data = res.data?.data
      if (data?.videos?.length) {
        setVideos(data.videos)
        // 找到最新的已完成视频自动播放
        const latest = data.videos.find(
          (v: VideoTask) => v.status === 'completed' && v.video_url,
        )
        if (latest) {
          setCurrentVideoUrl(latest.video_url!)
          setActiveAction(latest.action)
        }
      }
    } catch (err) {
      console.log('[Avatar] Load videos failed:', err)
    }
  }

  const stopPolling = () => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
  }

  // 选择照片
  const handleChooseImage = () => {
    Taro.showActionSheet({
      itemList: ['拍照', '从相册选择'],
      success: (res) => {
        const sourceType: ('camera' | 'album')[] =
          res.tapIndex === 0 ? ['camera'] : ['album']
        Taro.chooseImage({
          count: 1,
          sourceType,
          sizeType: ['compressed'],
          success: (imgRes) => {
            const tempPath = imgRes.tempFilePaths[0]
            uploadAndCreateTask(tempPath)
          },
        })
      },
    })
  }

  // 上传照片并创建首个视频任务
  const uploadAndCreateTask = async (tempFilePath: string) => {
    try {
      setTaskStatus('uploading')
      setErrorMessage('')

      // Step 1: 上传照片
      const uploadRes = await Network.uploadFile({
        url: '/api/avatar/upload-photo',
        filePath: tempFilePath,
        name: 'file',
      })
      console.log('[Avatar] Upload response:', uploadRes.data)
      const uploadData =
        typeof uploadRes.data === 'string'
          ? JSON.parse(uploadRes.data)
          : uploadRes.data
      const pUrl = uploadData?.data?.photo_url
      if (!pUrl) {
        throw new Error('上传照片失败')
      }
      setPhotoUrl(pUrl)

      // Step 2: 创建 smile 动作视频任务
      await createVideoTask(pUrl, 'smile')
    } catch (err) {
      console.error('[Avatar] Upload failed:', err)
      setTaskStatus('failed')
      setErrorMessage(err.message || '上传失败，请重试')
    }
  }

  // 创建视频任务
  const createVideoTask = async (pUrl: string, action: string) => {
    try {
      setTaskStatus('queued')
      setActiveAction(action)
      setErrorMessage('')

      const res = await Network.request({
        url: '/api/avatar/video-tasks',
        method: 'POST',
        data: { photo_url: pUrl, action },
      })
      console.log('[Avatar] Create task response:', res.data)
      const data = res.data?.data
      if (!data?.id) {
        throw new Error(data?.msg || '创建任务失败')
      }

      setTaskStatus('processing')

      // 开始轮询
      startPolling(data.id)
    } catch (err) {
      console.error('[Avatar] Create task failed:', err)
      setTaskStatus('failed')
      setErrorMessage(err.message || '创建任务失败，请重试')
    }
  }

  // 轮询任务状态
  const startPolling = (taskId: string) => {
    stopPolling()
    let elapsed = 0
    const MAX_POLL_TIME = 3 * 60 * 1000 // 3 分钟
    const POLL_INTERVAL = 3000 // 3 秒

    pollingRef.current = setInterval(async () => {
      elapsed += POLL_INTERVAL
      if (elapsed >= MAX_POLL_TIME) {
        stopPolling()
        setTaskStatus('failed')
        setErrorMessage('生成超时，请稍后回来查看')
        return
      }

      try {
        const res = await Network.request({
          url: `/api/avatar/video-tasks/${taskId}`,
        })
        console.log('[Avatar] Poll response:', res.data)
        const data = res.data?.data

        if (data?.status === 'completed' && data?.video_url) {
          stopPolling()
          setCurrentVideoUrl(data.video_url)
          setTaskStatus('completed')
          setActiveAction(data.action)
          loadVideos()
        } else if (data?.status === 'failed') {
          stopPolling()
          setTaskStatus('failed')
          setErrorMessage(data?.error_message || '视频生成失败')
        }
        // queued / processing → 继续轮询
      } catch (err) {
        console.error('[Avatar] Poll error:', err)
      }
    }, POLL_INTERVAL)
  }

  // 点击动作按钮
  const handleAction = async (action: string) => {
    if (taskStatus === 'uploading' || taskStatus === 'queued' || taskStatus === 'processing') {
      Taro.showToast({ title: '请等待当前任务完成', icon: 'none' })
      return
    }

    // 如果已有该动作的完成视频，直接播放
    const existing = videos.find(
      (v) => v.action === action && v.status === 'completed' && v.video_url,
    )
    if (existing) {
      setCurrentVideoUrl(existing.video_url!)
      setActiveAction(action)
      return
    }

    // 需要上传照片才能生成
    if (!photoUrl) {
      // 检查是否有历史 photo_url
      const anyVideo = videos.find((v) => v.status !== 'failed')
      if (!anyVideo) {
        Taro.showToast({ title: '请先上传照片创建形象', icon: 'none' })
        return
      }
    }

    // 创建新任务
    const pUrl = photoUrl || videos[0]?.photo_url || ''
    if (!pUrl) {
      Taro.showToast({ title: '请先上传照片', icon: 'none' })
      return
    }

    await createVideoTask(pUrl, action)
  }

  // 渲染状态提示
  const renderStatus = () => {
    if (taskStatus === 'idle' && !currentVideoUrl) return null
    if (taskStatus === 'completed') return null
    if (taskStatus === 'failed') {
      return (
        <View className="flex items-center justify-center py-2">
          <Text className="block text-sm text-red-500">{errorMessage}</Text>
        </View>
      )
    }
    return (
      <View className="flex flex-col items-center justify-center py-8">
        <Loader size={32} color="#000" className="animate-spin mb-3" />
        <Text className="block text-sm text-gray-600">
          {STATUS_TEXT[taskStatus]}
        </Text>
      </View>
    )
  }

  return (
    <View className="flex flex-col min-h-screen bg-white">
      {/* 标题 */}
      <View className="px-5 pt-12 pb-4">
        <Text className="block text-xl font-bold text-black">我的虚拟形象</Text>
      </View>

      {/* 形象展示区 */}
      <View className="px-5 mb-4">
        <Card className="border border-gray-200 rounded-2xl overflow-hidden">
          <CardContent className="p-0">
            {currentVideoUrl ? (
              <View className="w-full aspect-square bg-gray-50">
                {isMiniApp ? (
                  <Video
                    src={currentVideoUrl}
                    className="w-full h-full"
                    autoplay
                    loop
                    muted
                    controls={false}
                    objectFit="cover"
                  />
                ) : (
                  <Video
                    src={currentVideoUrl}
                    className="w-full h-full"
                    autoplay
                    loop
                    muted
                    controls={false}
                    objectFit="cover"
                  />
                )}
              </View>
            ) : taskStatus === 'idle' ? (
              <View
                className="flex flex-col items-center justify-center aspect-square bg-gray-50"
                onClick={handleChooseImage}
              >
                <View className="w-16 h-16 rounded-full bg-gray-200 flex items-center justify-center mb-4">
                  <Camera size={28} color="#999" />
                </View>
                <Text className="block text-sm text-gray-500 mb-1">
                  点击创建虚拟形象
                </Text>
                <Text className="block text-xs text-gray-400">
                  上传照片，生成你的卡通虚拟人物
                </Text>
              </View>
            ) : (
              <View className="flex flex-col items-center justify-center aspect-square bg-gray-50">
                {renderStatus()}
              </View>
            )}
          </CardContent>
        </Card>
      </View>

      {/* 动作按钮 */}
      {(currentVideoUrl || taskStatus !== 'idle') && (
        <View className="px-5 mb-6">
          <Text className="block text-sm font-medium text-gray-700 mb-3">
            选择动作
          </Text>
          <View className="grid grid-cols-4 gap-3">
            {ACTION_LIST.map(({ key, label, icon: Icon }) => {
              const isActive = activeAction === key
              const isDisabled =
                taskStatus === 'uploading' ||
                taskStatus === 'queued' ||
                taskStatus === 'processing'
              return (
                <View
                  key={key}
                  className={`flex flex-col items-center justify-center py-3 rounded-xl border ${
                    isActive
                      ? 'border-black bg-black'
                      : 'border-gray-200 bg-white'
                  } ${isDisabled ? 'opacity-50' : ''}`}
                  onClick={() => !isDisabled && handleAction(key)}
                >
                  <Icon
                    size={20}
                    color={isActive ? '#fff' : '#000'}
                    className="mb-1"
                  />
                  <Text
                    className={`block text-xs mt-1 ${
                      isActive ? 'text-white' : 'text-black'
                    }`}
                  >
                    {label}
                  </Text>
                </View>
              )
            })}
          </View>
        </View>
      )}

      {/* 创建按钮 */}
      {!currentVideoUrl && taskStatus === 'idle' && (
        <View className="px-5 mb-6">
          <Button
            className="w-full bg-black text-white rounded-xl py-3"
            onClick={handleChooseImage}
          >
            <Text className="text-white font-medium">创建虚拟形象</Text>
          </Button>
        </View>
      )}

      {/* 视频列表 */}
      {videos.length > 1 && (
        <View className="px-5 mb-6">
          <Text className="block text-sm font-medium text-gray-700 mb-3">
            已生成的视频
          </Text>
          <View className="flex flex-col gap-2">
            {videos
              .filter((v) => v.status === 'completed' && v.video_url)
              .map((v) => {
                const actionLabel =
                  ACTION_LIST.find((a) => a.key === v.action)?.label ||
                  v.action
                return (
                  <View
                    key={v.id}
                    className="flex flex-row items-center justify-between py-2 px-3 rounded-lg bg-gray-50"
                    onClick={() => {
                      setCurrentVideoUrl(v.video_url!)
                      setActiveAction(v.action)
                    }}
                  >
                    <Text className="block text-sm text-black">{actionLabel}</Text>
                    <Text className="block text-xs text-gray-400">点击播放</Text>
                  </View>
                )
              })}
          </View>
        </View>
      )}

      {/* 错误提示 */}
      {taskStatus === 'failed' && errorMessage && (
        <View className="px-5 mb-4">
          <Button
            className="w-full bg-black text-white rounded-xl py-3"
            onClick={handleChooseImage}
          >
            <Text className="text-white font-medium">重新创建</Text>
          </Button>
        </View>
      )}
    </View>
  )
}
