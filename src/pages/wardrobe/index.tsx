import { useState, useEffect } from 'react'
import { View, Text, ScrollView, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { Plus, Trash2 } from 'lucide-react-taro'
import { Network } from '@/network'
import './index.css'

const CATEGORIES = [
  { key: 'all', label: '全部', en: 'ALL' },
  { key: 'top', label: '上装', en: 'TOPS' },
  { key: 'bottom', label: '下装', en: 'BOTTOMS' },
  { key: 'outerwear', label: '外套', en: 'OUTERWEAR' },
  { key: 'shoes', label: '鞋履', en: 'SHOES' },
  { key: 'accessory', label: '配饰', en: 'ACCESSORY' },
]

interface ClothingItem {
  id: string
  name: string
  category: string
  image_url: string
  color?: string
  season?: string
}

export default function WardrobePage() {
  const [activeCategory, setActiveCategory] = useState('all')
  const [clothesList, setClothesList] = useState<ClothingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState<ClothingItem | null>(null)

  const fetchClothes = async () => {
    try {
      setLoading(true)
      const res = await Network.request({
        url: activeCategory === 'all'
          ? '/api/clothes'
          : `/api/clothes?category=${activeCategory}`,
      })
      console.log('[Wardrobe] fetchClothes response:', res)
      const resData = (res as any).data || res
      const list = resData.data?.list || resData.data || []
      setClothesList(Array.isArray(list) ? list : [])
    } catch (err) {
      console.error('[Wardrobe] fetchClothes error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchClothes()
  }, [activeCategory])

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await Network.request({
        url: `/api/clothes/${deleteTarget.id}`,
        method: 'DELETE',
      })
      setDeleteTarget(null)
      fetchClothes()
    } catch (err) {
      console.error('[Wardrobe] delete error:', err)
    }
  }

  const handleGoCamera = () => {
    Taro.navigateTo({ url: '/pages/camera/index' })
  }

  return (
    <View className="h-screen flex flex-col bg-background">
      {/* Header */}
      <View className="shrink-0 border-b border-black" style={{ height: '48px' }}>
        <View className="h-full flex flex-row items-center justify-between px-4">
          <Text className="block text-lg font-black tracking-tight">我的衣橱</Text>
          <Text className="block text-xs font-medium tracking-widest" style={{ fontFamily: 'Space Grotesk, monospace', color: '#737373' }}>WARDROBE</Text>
        </View>
      </View>

      {/* 左右分栏主体 */}
      <View className="flex-1 flex flex-row overflow-hidden">
        {/* 左侧分类导航 */}
        <View
          className="shrink-0 border-r border-black bg-background flex flex-col"
          style={{ width: '80px' }}
        >
          {CATEGORIES.map(cat => {
            const isActive = activeCategory === cat.key
            return (
              <View
                key={cat.key}
                className="flex flex-col items-center justify-center border-b border-black active:opacity-60"
                style={{
                  padding: '12px 4px',
                  backgroundColor: isActive ? '#000' : '#fff',
                }}
                onClick={() => setActiveCategory(cat.key)}
              >
                <Text
                  className="block text-xs font-bold"
                  style={{ color: isActive ? '#fff' : '#000' }}
                >
                  {cat.label}
                </Text>
                <Text
                  className="block mt-1"
                  style={{
                    fontSize: '9px',
                    fontFamily: 'Space Grotesk, monospace',
                    letterSpacing: '0.05em',
                    color: isActive ? 'rgba(255,255,255,0.5)' : '#999',
                  }}
                >
                  {cat.en}
                </Text>
              </View>
            )
          })}

          {/* 底部录入按钮 */}
          <View className="flex-1 flex items-center justify-center">
            <View
              className="flex flex-col items-center justify-center active:opacity-60"
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                border: '1px solid #000',
              }}
              onClick={handleGoCamera}
            >
              <Plus size={18} color="#000" />
            </View>
          </View>
        </View>

        {/* 右侧内容区 */}
        <ScrollView
          className="flex-1"
          scrollY
          style={{ height: 'calc(100vh - 48px - 50px)' }}
        >
          {/* 品类标题 */}
          <View className="flex flex-row items-center justify-between px-3 py-2 border-b border-black">
            <View className="flex flex-row items-center">
              <Text className="block text-sm font-bold">
                {CATEGORIES.find(c => c.key === activeCategory)?.label}
              </Text>
              <Text
                className="block ml-2"
                style={{
                  fontSize: '10px',
                  fontFamily: 'Space Grotesk, monospace',
                  color: '#999',
                }}
              >
                {clothesList.length} ITEMS
              </Text>
            </View>
          </View>

          {/* 衣物网格 */}
          {clothesList.length > 0 && (
            <View
              className="flex flex-row flex-wrap p-2"
              style={{ gap: '8px' }}
            >
              {clothesList.map(item => (
                <View
                  key={item.id}
                  className="relative bg-white border border-black overflow-hidden"
                  style={{ width: 'calc(50% - 4px)' }}
                >
                  {/* 1:1 缩略图 */}
                  <View className="relative w-full" style={{ paddingBottom: '100%' }}>
                    <Image
                      src={item.image_url}
                      mode="aspectFill"
                      className="absolute top-0 left-0 w-full h-full"
                    />
                    {/* 右上角删除 */}
                    <View
                      className="absolute flex items-center justify-center active:opacity-60"
                      style={{
                        top: '4px',
                        right: '4px',
                        width: '24px',
                        height: '24px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(255,255,255,0.9)',
                        border: '1px solid #000',
                        zIndex: 2,
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setDeleteTarget(item)
                      }}
                    >
                      <Trash2 size={12} color="#000" />
                    </View>
                  </View>
                  {/* 底部信息 */}
                  <View className="border-t border-black px-2 py-1">
                    <Text className="block text-xs font-bold truncate">{item.name}</Text>
                    <Text
                      className="block truncate"
                      style={{
                        fontSize: '9px',
                        fontFamily: 'Space Grotesk, monospace',
                        color: '#999',
                      }}
                    >
                      {CATEGORIES.find(c => c.key === item.category)?.label || item.category}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* 空状态 */}
          {clothesList.length === 0 && !loading && (
            <View className="flex flex-col items-center justify-center py-16">
              <Text className="block text-4xl mb-3">👗</Text>
              <Text className="block text-base font-bold mb-1">衣橱空空如也</Text>
              <Text className="block text-sm mb-4" style={{ color: '#737373' }}>拍照录入第一件衣物吧</Text>
              <View
                className="bg-black text-white rounded-sm px-6 py-2 flex flex-row items-center"
                style={{ gap: '4px' }}
                onClick={handleGoCamera}
              >
                <Plus size={16} color="#FFFFFF" />
                <Text className="text-white text-sm font-bold">录入衣物</Text>
              </View>
            </View>
          )}
        </ScrollView>
      </View>

      {/* 删除确认弹窗 */}
      {deleteTarget && (
        <View
          className="fixed inset-0 flex items-center justify-center"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 100 }}
          onClick={() => setDeleteTarget(null)}
        >
          <View
            className="bg-white border border-black rounded-sm p-5"
            style={{ width: '280px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <Text className="block text-base font-bold mb-2">确认删除</Text>
            <Text className="block text-sm mb-4" style={{ color: '#737373' }}>
              确定要删除「{deleteTarget.name}」吗？此操作不可撤销。
            </Text>
            <View className="flex flex-row" style={{ gap: '12px' }}>
              <View className="flex-1">
                <View
                  className="w-full border border-black bg-white text-black rounded-sm flex items-center justify-center py-2"
                  onClick={() => setDeleteTarget(null)}
                >
                  <Text className="text-black text-sm">取消</Text>
                </View>
              </View>
              <View className="flex-1">
                <View
                  className="w-full bg-black text-white rounded-sm flex items-center justify-center py-2"
                  onClick={handleDelete}
                >
                  <Text className="text-white text-sm">删除</Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      )}
    </View>
  )
}
