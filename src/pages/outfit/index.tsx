import { View, Text, Image } from '@tarojs/components'
import { useState, useEffect } from 'react'
import Taro from '@tarojs/taro'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ThumbsUp, ThumbsDown, Sparkles, Save } from 'lucide-react-taro'
import { Network } from '@/network'

const CATEGORY_LABELS: Record<string, string> = {
  top: '上装',
  bottom: '下装',
  outerwear: '外套',
  shoes: '鞋子',
  bag: '包袋',
  accessory: '配饰',
}

interface OutfitClothes {
  id: number
  name: string
  category: string
  image_url: string
  reason: string
}

interface OutfitData {
  id: number
  scene: string
  scene_text: string
  clothes_list: OutfitClothes[]
  overall_reason: string
  tips: string
}

export default function OutfitPage() {
  const [outfit, setOutfit] = useState<OutfitData | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const params = Taro.getCurrentInstance().router?.params
    const id = params?.id
    if (id) {
      fetchOutfit(Number(id))
    } else {
      Taro.showToast({ title: '参数错误', icon: 'none' })
      setLoading(false)
    }
  }, [])

  const fetchOutfit = async (id: number) => {
    setLoading(true)
    try {
      const res = await Network.request({
        url: `/api/recommend/${id}`,
      })
      console.log('搭配详情响应:', res.data)
      if (res.data?.code === 200 && res.data?.data) {
        setOutfit(res.data.data)
      } else {
        Taro.showToast({ title: '获取推荐失败', icon: 'none' })
      }
    } catch (err) {
      console.error('获取搭配失败:', err)
      Taro.showToast({ title: '网络错误', icon: 'none' })
    } finally {
      setLoading(false)
    }
  }

  const handleFeedback = async (liked: boolean) => {
    if (!outfit) return
    try {
      const res = await Network.request({
        url: '/api/recommend/feedback',
        method: 'POST',
        data: {
          recommendation_id: outfit.id,
          liked,
        },
      })
      console.log('反馈响应:', res.data)
      if (liked) {
        Taro.showToast({ title: '已记录喜好', icon: 'success' })
      }
    } catch (err) {
      console.error('反馈失败:', err)
    }
  }

  const handleSaveOotd = async () => {
    if (!outfit) return
    setSaving(true)
    try {
      const today = new Date().toISOString().split('T')[0]
      const res = await Network.request({
        url: '/api/ootd',
        method: 'POST',
        data: {
          date: today,
          recommendation_id: outfit.id,
          scene: outfit.scene || outfit.scene_text,
          clothes_ids: outfit.clothes_list.map((c) => c.id),
        },
      })
      console.log('保存OOTD响应:', res.data)
      if (res.data?.code === 200) {
        Taro.showToast({ title: '已记录今日穿搭', icon: 'success' })
      } else {
        Taro.showToast({ title: res.data?.msg || '保存失败', icon: 'none' })
      }
    } catch (err) {
      console.error('保存OOTD失败:', err)
      Taro.showToast({ title: '网络错误', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <View className="min-h-screen bg-slate-50 flex items-center justify-center">
        <View className="flex flex-col items-center">
          <Sparkles size={40} color="#F97316" />
          <Text className="block text-sm text-slate-500 mt-3">正在为你搭配...</Text>
        </View>
      </View>
    )
  }

  if (!outfit) {
    return (
      <View className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Text className="block text-slate-500">暂无推荐</Text>
      </View>
    )
  }

  return (
    <View className="min-h-screen bg-slate-50">
      {/* 场景标签 */}
      <View className="px-4 pt-4">
        <View className="flex flex-row items-center gap-2 mb-3">
          <Sparkles size={18} color="#F97316" />
          <Text className="block text-lg font-semibold text-slate-800">
            {outfit.scene || outfit.scene_text || '今日推荐'}
          </Text>
        </View>
      </View>

      {/* 搭配衣物列表 */}
      <View className="px-4">
        {outfit.clothes_list?.map((item) => (
          <Card key={item.id} className="bg-white mb-3">
            <CardContent className="p-3">
              <View className="flex flex-row gap-3">
                <Image
                  src={item.image_url}
                  className="w-20 h-20 rounded-lg"
                  mode="aspectFill"
                />
                <View className="flex-1">
                  <View className="flex flex-row items-center gap-2 mb-1">
                    <Badge className="bg-orange-100 text-orange-700 text-xs">
                      {CATEGORY_LABELS[item.category] || item.category}
                    </Badge>
                  </View>
                  <Text className="block text-sm font-medium text-slate-800 mb-1">
                    {item.name}
                  </Text>
                  {item.reason && (
                    <Text className="block text-xs text-slate-500 leading-relaxed">
                      {item.reason}
                    </Text>
                  )}
                </View>
              </View>
            </CardContent>
          </Card>
        ))}
      </View>

      {/* 搭配建议 */}
      {outfit.overall_reason && (
        <View className="px-4 mb-3">
          <Card className="bg-orange-50 border-orange-200">
            <CardContent className="p-3">
              <Text className="block text-sm font-semibold text-orange-700 mb-1">搭配说明</Text>
              <Text className="block text-sm text-orange-600 leading-relaxed">
                {outfit.overall_reason}
              </Text>
              {outfit.tips && (
                <Text className="block text-xs text-orange-500 mt-2 leading-relaxed">
                  小贴士: {outfit.tips}
                </Text>
              )}
            </CardContent>
          </Card>
        </View>
      )}

      {/* 操作按钮 */}
      <View className="px-4 pb-6">
        {/* 喜好反馈 */}
        <View className="flex flex-row gap-3 mb-4">
          <Button
            className="flex-1 bg-green-50 border border-green-200 text-green-700 rounded-xl"
            onClick={() => handleFeedback(true)}
          >
            <View className="flex flex-row items-center gap-1">
              <ThumbsUp size={16} color="#16A34A" />
              <Text className="text-green-700 text-sm">喜欢</Text>
            </View>
          </Button>
          <Button
            className="flex-1 bg-slate-50 border border-slate-200 text-slate-600 rounded-xl"
            onClick={() => handleFeedback(false)}
          >
            <View className="flex flex-row items-center gap-1">
              <ThumbsDown size={16} color="#64748B" />
              <Text className="text-slate-600 text-sm">换一套</Text>
            </View>
          </Button>
        </View>

        {/* 保存为今日OOTD */}
        <Button
          className="w-full bg-orange-500 text-white rounded-xl py-3"
          onClick={handleSaveOotd}
          disabled={saving}
        >
          <View className="flex flex-row items-center justify-center gap-2">
            <Save size={18} color="#FFFFFF" />
            <Text className="text-white font-medium">
              {saving ? '保存中...' : '记录为今日穿搭'}
            </Text>
          </View>
        </Button>
      </View>
    </View>
  )
}
