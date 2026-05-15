import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Shirt, Sparkles, Info, Shield } from 'lucide-react-taro'
import { Network } from '@/network'

interface WardrobeStats {
  total: number
  by_category: Record<string, number>
}

export default function ProfilePage() {
  const [stats, setStats] = useState<WardrobeStats | null>(null)

  const fetchStats = useCallback(async () => {
    try {
      const res = await Network.request({
        url: '/api/clothes/stats',
      })
      console.log('衣橱统计响应:', res.data)
      if (res.data?.code === 200 && res.data?.data) {
        setStats(res.data.data)
      }
    } catch (err) {
      console.error('获取统计失败:', err)
    }
  }, [])

  useDidShow(() => {
    fetchStats()
  })

  const CATEGORY_LABELS: Record<string, string> = {
    top: '上装',
    bottom: '下装',
    outerwear: '外套',
    shoes: '鞋子',
    bag: '包袋',
    accessory: '配饰',
  }

  return (
    <View className="min-h-screen bg-slate-50">
      {/* 用户头像区 */}
      <View className="bg-orange-500 px-4 pt-6 pb-8 rounded-b-3xl">
        <View className="flex flex-col items-center">
          <View className="w-16 h-16 rounded-full bg-white bg-opacity-20 flex items-center justify-center mb-2">
            <Shirt size={32} color="#FFFFFF" />
          </View>
          <Text className="block text-xl font-bold text-white">衣搭用户</Text>
          <Text className="block text-sm text-orange-100 mt-1">你的智能穿搭助手</Text>
        </View>
      </View>

      {/* 衣橱统计 */}
      <View className="px-4 -mt-4">
        <Card className="bg-white shadow-md">
          <CardContent className="p-4">
            <View className="flex flex-row items-center gap-2 mb-3">
              <Sparkles size={18} color="#F97316" />
              <Text className="block text-base font-semibold text-slate-800">衣橱统计</Text>
            </View>
            <View className="flex flex-row items-center justify-center py-2 mb-3">
              <Text className="block text-3xl font-bold text-orange-500">
                {stats?.total || 0}
              </Text>
              <Text className="block text-sm text-slate-500 ml-1">件衣物</Text>
            </View>
            <Separator />
            <View className="grid grid-cols-3 gap-3 mt-3">
              {stats?.by_category &&
                Object.entries(stats.by_category).map(([key, count]) => (
                  <View key={key} className="flex flex-col items-center">
                    <Text className="block text-lg font-semibold text-slate-700">{count}</Text>
                    <Text className="block text-xs text-slate-400">
                      {CATEGORY_LABELS[key] || key}
                    </Text>
                  </View>
                ))}
            </View>
          </CardContent>
        </Card>
      </View>

      {/* 功能菜单 */}
      <View className="px-4 mt-4">
        <Card className="bg-white">
          <CardContent className="p-0">
            <View className="flex flex-row items-center gap-3 px-4 py-3" onClick={() => {
              Taro.showModal({ title: '关于衣搭', content: '衣搭是一款AI驱动的服装搭配推荐小程序，帮助你每天轻松穿搭。', showCancel: false })
            }}
            >
              <Info size={18} color="#64748B" />
              <Text className="block flex-1 text-sm text-slate-700">关于衣搭</Text>
              <Text className="block text-xs text-slate-400">›</Text>
            </View>
            <Separator />
            <View className="flex flex-row items-center gap-3 px-4 py-3" onClick={() => {
              Taro.showModal({ title: '隐私政策', content: '你的衣物数据仅用于搭配推荐，我们不会将你的数据分享给第三方。', showCancel: false })
            }}
            >
              <Shield size={18} color="#64748B" />
              <Text className="block flex-1 text-sm text-slate-700">隐私政策</Text>
              <Text className="block text-xs text-slate-400">›</Text>
            </View>
          </CardContent>
        </Card>
      </View>

      {/* 版本号 */}
      <View className="flex items-center justify-center mt-8 mb-4">
        <Text className="block text-xs text-slate-300">衣搭 v1.0.0</Text>
      </View>
    </View>
  )
}
