import { View, Text, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Plus, Trash2 } from 'lucide-react-taro'
import { Network } from '@/network'

const CATEGORIES = [
  { key: 'top', label: '上装' },
  { key: 'bottom', label: '下装' },
  { key: 'outerwear', label: '外套' },
  { key: 'shoes', label: '鞋子' },
  { key: 'bag', label: '包袋' },
  { key: 'accessory', label: '配饰' },
]

const CATEGORY_MAP: Record<string, string> = {
  top: '上装',
  bottom: '下装',
  outerwear: '外套',
  shoes: '鞋子',
  bag: '包袋',
  accessory: '配饰',
}

interface ClothesItem {
  id: number
  name: string
  category: string
  image_url: string
  color_tags: string[]
  season_tags: string[]
  style_tags: string[]
  brand: string
  created_at: string
}

export default function WardrobePage() {
  const [activeTab, setActiveTab] = useState('top')
  const [clothesList, setClothesList] = useState<ClothesItem[]>([])
  const [loading, setLoading] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ClothesItem | null>(null)

  const fetchClothes = useCallback(async (category?: string) => {
    setLoading(true)
    try {
      const cat = category || activeTab
      const res = await Network.request({
        url: `/api/clothes?category=${cat}`,
      })
      console.log('衣物列表响应:', res.data)
      if (res.data?.code === 200 && res.data?.data) {
        setClothesList(res.data.data.list || [])
      }
    } catch (err) {
      console.error('获取衣物列表失败:', err)
    } finally {
      setLoading(false)
    }
  }, [activeTab])

  useDidShow(() => {
    fetchClothes()
  })

  const handleTabChange = (value: string) => {
    setActiveTab(value)
    fetchClothes(value)
  }

  const handleAddClothes = () => {
    Taro.navigateTo({ url: '/pages/camera/index' })
  }

  const handleDeleteClick = (item: ClothesItem) => {
    setDeleteTarget(item)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return
    try {
      const res = await Network.request({
        url: `/api/clothes/${deleteTarget.id}`,
        method: 'DELETE',
      })
      console.log('删除衣物响应:', res.data)
      if (res.data?.code === 200) {
        Taro.showToast({ title: '删除成功', icon: 'success' })
        setClothesList((prev) => prev.filter((c) => c.id !== deleteTarget.id))
      } else {
        Taro.showToast({ title: '删除失败', icon: 'none' })
      }
    } catch (err) {
      console.error('删除失败:', err)
      Taro.showToast({ title: '网络错误', icon: 'none' })
    }
    setDeleteDialogOpen(false)
    setDeleteTarget(null)
  }

  return (
    <View className="min-h-screen bg-slate-50">
      {/* 品类Tabs */}
      <View className="px-4 pt-3 pb-2 bg-white">
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="w-full">
            {CATEGORIES.map((cat) => (
              <TabsTrigger key={cat.key} value={cat.key} className="flex-1 text-xs">
                {cat.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </View>

      {/* 衣物列表 */}
      <View className="px-4 py-3">
        {loading ? (
          <View className="flex items-center justify-center py-20">
            <Text className="block text-slate-400">加载中...</Text>
          </View>
        ) : clothesList.length === 0 ? (
          <View className="flex flex-col items-center justify-center py-20">
            <Text className="block text-4xl mb-3">👔</Text>
            <Text className="block text-slate-500 mb-2">还没有{CATEGORY_MAP[activeTab]}哦</Text>
            <Button
              size="sm"
              className="bg-orange-500 text-white rounded-xl"
              onClick={handleAddClothes}
            >
              <View className="flex flex-row items-center gap-1">
                <Plus size={14} color="#FFFFFF" />
                <Text className="text-white text-xs">去录入</Text>
              </View>
            </Button>
          </View>
        ) : (
          <View className="grid grid-cols-2 gap-3">
            {clothesList.map((item) => (
              <Card key={item.id} className="bg-white overflow-hidden">
                <View className="relative w-full" style={{ paddingBottom: '100%' }}>
                  <Image
                    src={item.image_url}
                    mode="aspectFill"
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
                  />
                  <View
                    className="absolute top-2 right-2 bg-black bg-opacity-40 rounded-full p-1"
                    onClick={() => handleDeleteClick(item)}
                  >
                    <Trash2 size={14} color="#FFFFFF" />
                  </View>
                </View>
                <CardContent className="p-2">
                  <Text className="block text-sm font-medium text-slate-800 truncate">
                    {item.name}
                  </Text>
                  <View className="flex flex-row flex-wrap gap-1 mt-1">
                    {item.color_tags?.slice(0, 3).map((tag) => (
                      <Badge key={tag} className="bg-slate-100 text-slate-600 text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </View>
                  <View className="flex flex-row flex-wrap gap-1 mt-1">
                    {item.season_tags?.slice(0, 2).map((tag) => (
                      <Badge key={tag} className="bg-orange-50 text-orange-600 text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </View>
                </CardContent>
              </Card>
            ))}
          </View>
        )}
      </View>

      {/* FAB 添加按钮 */}
      <View
        style={{
          position: 'fixed',
          bottom: 70,
          right: 16,
          zIndex: 100,
        }}
      >
        <Button
          className="bg-orange-500 text-white rounded-full w-12 h-12 shadow-lg"
          onClick={handleAddClothes}
        >
          <Plus size={24} color="#FFFFFF" />
        </Button>
      </View>

      {/* 删除确认弹窗 */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
          </DialogHeader>
          <Text className="block text-slate-600 mb-4">
            确定要删除「{deleteTarget?.name}」吗？此操作不可撤销。
          </Text>
          <View className="flex flex-row gap-3 justify-end">
            <Button
              variant="outline"
              className="rounded-xl"
              onClick={() => setDeleteDialogOpen(false)}
            >
              取消
            </Button>
            <Button className="bg-red-500 text-white rounded-xl" onClick={handleDeleteConfirm}>
              删除
            </Button>
          </View>
        </DialogContent>
      </Dialog>
    </View>
  )
}
