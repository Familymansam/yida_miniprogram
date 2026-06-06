import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Network } from '@/network'
import { Plus, Trash2, ChevronRight } from 'lucide-react-taro'
import './index.css'

const CATEGORIES = [
  { key: 'all', label: '全部' },
  { key: 'top', label: '上装' },
  { key: 'bottom', label: '下装' },
  { key: 'outerwear', label: '外套' },
  { key: 'shoes', label: '鞋履' },
  { key: 'accessory', label: '配饰' },
]

const CATEGORY_SKU_MAP: Record<string, string> = {
  top: 'TOP',
  bottom: 'BTM',
  outerwear: 'OUT',
  shoes: 'SHS',
  bag: 'BAG',
  accessory: 'ACC',
}

const CATEGORY_LABEL_MAP: Record<string, string> = {
  top: '上装',
  bottom: '下装',
  outerwear: '外套',
  shoes: '鞋履',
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
  const [activeTab, setActiveTab] = useState('all')
  const [clothesList, setClothesList] = useState<ClothesItem[]>([])
  const [allClothes, setAllClothes] = useState<ClothesItem[]>([])
  const [loading, setLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ClothesItem | null>(null)

  const fetchClothes = useCallback(async () => {
    setLoading(true)
    try {
      const res = await Network.request({ url: '/api/clothes/list' })
      console.log('衣物列表响应:', res.data)
      const resData = res.data as any
      if (resData?.code === 200 && resData?.data?.list) {
        setAllClothes(resData.data.list)
        filterByTab(activeTab, resData.data.list)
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

  const filterByTab = (tab: string, list?: ClothesItem[]) => {
    const source = list || allClothes
    if (tab === 'all') {
      setClothesList(source)
    } else {
      setClothesList(source.filter((c) => c.category === tab))
    }
  }

  const handleTabChange = (tab: string) => {
    setActiveTab(tab)
    filterByTab(tab)
  }

  const handleGoCamera = () => {
    Taro.navigateTo({ url: '/pages/camera/index' })
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      const res = await Network.request({
        url: `/api/clothes/${deleteTarget.id}`,
        method: 'DELETE',
      })
      const resData = res.data as any
      if (resData?.code === 200) {
        Taro.showToast({ title: '已删除', icon: 'success' })
        setDeleteTarget(null)
        fetchClothes()
      } else {
        Taro.showToast({ title: '删除失败', icon: 'none' })
      }
    } catch (err) {
      console.error('删除衣物失败:', err)
      Taro.showToast({ title: '删除失败', icon: 'none' })
    }
  }

  const generateSku = (item: ClothesItem, index: number) => {
    const prefix = CATEGORY_SKU_MAP[item.category] || 'ITM'
    const colorCode = item.color_tags?.[0]?.slice(0, 2)?.toUpperCase() || 'XX'
    return `${prefix}-${colorCode}-${String(index + 1).padStart(3, '0')}`
  }

  return (
    <View className="min-h-screen bg-background">
      {/* 顶部 Header */}
      <View className="bg-background flex flex-row items-center justify-between px-4 border-b border-black" style={{ height: '48px' }}>
        <View className="flex flex-row items-baseline" style={{ gap: '8px' }}>
          <Text className="title-heavy text-base">我的衣橱</Text>
          <Text className="subtitle-uppercase">WARDROBE</Text>
        </View>
        <Text className="sku-text">{`${clothesList.length} ITEMS`}</Text>
      </View>

      {/* 品类Tab栏 */}
      <View className="px-4 pt-3 pb-2 border-b border-black">
        <ScrollView scrollX className="flex flex-row" style={{ gap: '8px' }}>
          {CATEGORIES.map((cat) => (
            <View
              key={cat.key}
              className={`flex-shrink-0 border rounded-sm px-4 py-2 ${activeTab === cat.key ? 'category-tab-active' : 'category-tab-inactive'}`}
              style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.1em' }}
              onClick={() => handleTabChange(cat.key)}
            >
              <Text className={activeTab === cat.key ? 'text-white' : 'text-black'} style={{ fontSize: '11px', fontWeight: 700 }}>
                {cat.label}
              </Text>
            </View>
          ))}
        </ScrollView>
      </View>

      <ScrollView scrollY className="flex-1" style={{ height: 'calc(100vh - 48px - 48px - 56px)' }}>
        {/* 列表式衣物展示 */}
        <View className="px-4 pt-3">
          {clothesList.map((item, index) => (
            <View key={item.id} className="inv-card rounded-sm mb-3 flex flex-row overflow-hidden">
              {/* 左侧1:1缩略图 */}
              <View className="flex-shrink-0 border-r border-black" style={{ width: '80px', position: 'relative', paddingBottom: '80px', backgroundColor: '#fafafa' }}>
                {item.image_url ? (
                  <Image
                    src={item.image_url}
                    mode="aspectFill"
                    style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
                  />
                ) : (
                  <View className="absolute top-0 left-0 w-full h-full flex items-center justify-center" style={{ backgroundColor: '#fafafa' }}>
                    <Text className="block text-2xl">👗</Text>
                  </View>
                )}
                <View className="absolute top-1 left-1">
                  <Text className="inv-qty rounded-sm">1x</Text>
                </View>
              </View>

              {/* 右侧信息 */}
              <View className="flex-1 p-3 flex flex-col justify-between">
                <View>
                  <View className="flex flex-row items-center justify-between">
                    <Text className="block text-sm font-bold truncate" style={{ maxWidth: '70%' }}>{item.name}</Text>
                    <View onClick={() => setDeleteTarget(item)}>
                      <Trash2 size={14} color="#999" />
                    </View>
                  </View>
                  <View className="flex flex-row items-center mt-1" style={{ gap: '6px' }}>
                    <Text className="sku-text">{generateSku(item, index)}</Text>
                    <Text className="sku-text">·</Text>
                    <Text className="sku-text">{CATEGORY_LABEL_MAP[item.category] || item.category}</Text>
                  </View>
                </View>
                <View className="flex flex-row items-center justify-between mt-2">
                  <View className="flex flex-row flex-wrap" style={{ gap: '4px' }}>
                    {item.color_tags?.slice(0, 2).map((tag) => (
                      <Text key={tag} className="sku-text border border-black px-1">{tag}</Text>
                    ))}
                    {item.season_tags?.slice(0, 1).map((tag) => (
                      <Text key={tag} className="sku-text border border-black px-1">{tag}</Text>
                    ))}
                  </View>
                  <ChevronRight size={14} color="#999" />
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* 空状态 */}
        {clothesList.length === 0 && !loading && (
          <View className="flex flex-col items-center justify-center py-16">
            <Text className="block text-4xl mb-3">👗</Text>
            <Text className="block text-base font-bold mb-1">衣橱空空如也</Text>
            <Text className="block text-sm mb-4" style={{ color: '#737373' }}>拍照录入第一件衣物吧</Text>
            <Button className="bg-black text-white rounded-sm" onClick={handleGoCamera}>
              <View className="flex flex-row items-center" style={{ gap: '4px' }}>
                <Plus size={16} color="#FFFFFF" />
                <Text className="text-white text-sm">录入衣物</Text>
              </View>
            </Button>
          </View>
        )}
      </ScrollView>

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
                <Button className="w-full border border-black bg-white text-black rounded-sm" onClick={() => setDeleteTarget(null)}>
                  <Text className="text-black text-sm">取消</Text>
                </Button>
              </View>
              <View className="flex-1">
                <Button className="w-full bg-black text-white rounded-sm" onClick={handleDelete}>
                  <Text className="text-white text-sm">删除</Text>
                </Button>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* 右下角浮动添加按钮 */}
      <View
        className="rounded-full border border-black bg-background flex items-center justify-center"
        style={{
          position: 'fixed',
          bottom: 68,
          right: 16,
          width: '48px',
          height: '48px',
          zIndex: 50,
        }}
        onClick={handleGoCamera}
      >
        <Plus size={20} color="#000" />
      </View>
    </View>
  )
}
