import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Sparkles, Camera, CloudSun } from 'lucide-react-taro'
import { Network } from '@/network'
import './index.css'

const SCENE_TAGS = [
  { label: '通勤', icon: '💼' },
  { label: '约会', icon: '💕' },
  { label: '休闲', icon: '☕' },
  { label: '运动', icon: '🏃' },
  { label: '聚会', icon: '🎉' },
  { label: '面试', icon: '🎯' },
]

interface TodayOotd {
  id: number
  date: string
  outfit_data: Array<{ clothes_id: number; category: string }>
  scene: string
}

export default function IndexPage() {
  const [sceneText, setSceneText] = useState('')
  const [todayOotd, setTodayOotd] = useState<TodayOotd | null>(null)
  const [clothesCount, setClothesCount] = useState<number>(0)
  const [loading, setLoading] = useState(false)

  const fetchTodayData = useCallback(async () => {
    try {
      const today = new Date().toISOString().split('T')[0]
      const ootdRes = await Network.request({
        url: `/api/ootd/today?date=${today}`,
      })
      console.log('今日OOTD响应:', ootdRes.data)
      if (ootdRes.data?.code === 200 && ootdRes.data?.data) {
        setTodayOotd(ootdRes.data.data)
      }

      const countRes = await Network.request({
        url: '/api/clothes/count',
      })
      console.log('衣物数量响应:', countRes.data)
      if (countRes.data?.code === 200 && countRes.data?.data) {
        setClothesCount(countRes.data.data.total)
      }
    } catch (err) {
      console.log('获取数据失败:', err)
    }
  }, [])

  useDidShow(() => {
    fetchTodayData()
  })

  const handleSceneSelect = async (scene: string) => {
    if (clothesCount < 3) {
      Taro.showToast({ title: '请先录入3件以上衣物', icon: 'none' })
      return
    }
    setLoading(true)
    try {
      const res = await Network.request({
        url: '/api/recommend',
        method: 'POST',
        data: { scene, scene_type: 'tag' },
      })
      console.log('推荐响应:', res.data)
      if (res.data?.code === 200 && res.data?.data) {
        Taro.navigateTo({
          url: `/pages/outfit/index?id=${res.data.data.id}`,
        })
      } else {
        Taro.showToast({ title: res.data?.msg || '推荐失败', icon: 'none' })
      }
    } catch (err) {
      console.error('推荐请求失败:', err)
      Taro.showToast({ title: '网络错误', icon: 'none' })
    } finally {
      setLoading(false)
    }
  }

  const handleTextScene = async () => {
    if (!sceneText.trim()) {
      Taro.showToast({ title: '请描述你的场景', icon: 'none' })
      return
    }
    if (clothesCount < 3) {
      Taro.showToast({ title: '请先录入3件以上衣物', icon: 'none' })
      return
    }
    setLoading(true)
    try {
      const res = await Network.request({
        url: '/api/recommend',
        method: 'POST',
        data: { scene: sceneText, scene_type: 'text', scene_text: sceneText },
      })
      console.log('文字推荐响应:', res.data)
      if (res.data?.code === 200 && res.data?.data) {
        Taro.navigateTo({
          url: `/pages/outfit/index?id=${res.data.data.id}`,
        })
      } else {
        Taro.showToast({ title: res.data?.msg || '推荐失败', icon: 'none' })
      }
    } catch (err) {
      console.error('推荐请求失败:', err)
      Taro.showToast({ title: '网络错误', icon: 'none' })
    } finally {
      setLoading(false)
    }
  }

  const handleGoCamera = () => {
    Taro.navigateTo({ url: '/pages/camera/index' })
  }

  return (
    <View className="min-h-screen bg-orange-50">
      {/* 顶部区域 */}
      <View className="px-4 pt-4 pb-2">
        <View className="flex flex-row items-center justify-between mb-4">
          <View>
            <Text className="block text-2xl font-bold text-slate-800">今天穿什么？</Text>
            <Text className="block text-sm text-slate-500 mt-1">已有 {clothesCount} 件衣物</Text>
          </View>
          <Button
            size="sm"
            className="bg-orange-500 text-white rounded-xl"
            onClick={handleGoCamera}
          >
            <View className="flex flex-row items-center gap-1">
              <Camera size={16} color="#FFFFFF" />
              <Text className="text-white text-sm">录入</Text>
            </View>
          </Button>
        </View>

        {/* 今日OOTD提示 */}
        {todayOotd && (
          <Card className="mb-4 border-orange-200 bg-white">
            <CardContent className="p-3">
              <View className="flex flex-row items-center justify-between">
                <View className="flex flex-row items-center gap-2">
                  <Sparkles size={18} color="#F97316" />
                  <Text className="block text-sm font-semibold text-slate-800">
                    今天已选: {todayOotd.scene || '自定义场景'}
                  </Text>
                </View>
                <Badge className="bg-green-100 text-green-700 text-xs">已搭配</Badge>
              </View>
            </CardContent>
          </Card>
        )}
      </View>

      {/* 场景选择区域 */}
      <View className="px-4 mb-4">
        <Text className="block text-lg font-semibold text-slate-800 mb-3">
          选择今天的场景
        </Text>
        <View className="grid grid-cols-3 gap-3">
          {SCENE_TAGS.map((tag) => (
            <Card
              key={tag.label}
              className="bg-white cursor-pointer active:scale-95 transition-transform"
              onClick={() => !loading && handleSceneSelect(tag.label)}
            >
              <CardContent className="p-3 flex flex-col items-center">
                <Text className="block text-2xl mb-1">{tag.icon}</Text>
                <Text className="block text-sm font-medium text-slate-700">{tag.label}</Text>
              </CardContent>
            </Card>
          ))}
        </View>
      </View>

      {/* 自定义场景输入 */}
      <View className="px-4 mb-4">
        <Text className="block text-lg font-semibold text-slate-800 mb-3">
          自由描述场景
        </Text>
        <View className="flex flex-row gap-2">
          <View className="flex-1 bg-white rounded-xl px-3 py-2">
            <Input
              className="w-full bg-transparent text-sm"
              placeholder="明天见客户，想正式但不死板"
              value={sceneText}
              onInput={(e) => setSceneText(e.detail.value)}
            />
          </View>
          <Button
            className="bg-orange-500 text-white rounded-xl px-4"
            onClick={handleTextScene}
            disabled={loading}
          >
            <View className="flex flex-row items-center gap-1">
              <CloudSun size={16} color="#FFFFFF" />
              <Text className="text-white text-sm">推荐</Text>
            </View>
          </Button>
        </View>
      </View>

      {/* 首次使用引导 */}
      {clothesCount < 5 && (
        <View className="px-4">
          <Card className="bg-orange-50 border-orange-200">
            <CardContent className="p-4">
              <View className="flex flex-row items-center justify-between">
                <View className="flex-1">
                  <Text className="block text-sm font-semibold text-orange-700 mb-1">
                    先录5件试试？
                  </Text>
                  <Text className="block text-xs text-orange-600">
                    随时可以补，录入越多推荐越准
                  </Text>
                </View>
                <Button
                  size="sm"
                  className="bg-orange-500 text-white rounded-xl"
                  onClick={handleGoCamera}
                >
                  <View className="flex flex-row items-center gap-1">
                    <Camera size={14} color="#FFFFFF" />
                    <Text className="text-white text-xs">去录入</Text>
                  </View>
                </Button>
              </View>
            </CardContent>
          </Card>
        </View>
      )}
    </View>
  )
}
