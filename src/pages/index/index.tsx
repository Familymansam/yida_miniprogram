import { View, Text, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { ChevronRight, Plus } from 'lucide-react-taro'
import './index.css'

export default function IndexPage() {
  const handleGoRecommend = () => {
    Taro.switchTab({ url: '/pages/recommend/index' })
  }

  const handleGoCamera = () => {
    Taro.navigateTo({ url: '/pages/camera/index' })
  }


  return (
    <View className="min-h-screen bg-background">
      {/* 顶部 Header */}
      <View className="bg-background flex flex-row items-center justify-between px-4 border-b border-black" style={{ height: '48px' }}>
        <Text className="title-heavy text-base">YIDA</Text>
        <Text className="sku-text">TODAY&apos;S OUTFIT</Text>
      </View>

      <ScrollView scrollY className="flex-1" style={{ height: 'calc(100vh - 48px - 56px)' }}>
        {/* 今日穿搭推荐模块 */}
        <View className="px-4 pt-4">
          <View className="flex flex-row items-baseline" style={{ gap: '8px', marginBottom: '12px' }}>
            <Text className="title-heavy text-xl">今日穿搭</Text>
            <Text className="subtitle-uppercase">TODAY&apos;S OUTFIT</Text>
          </View>

          {/* 推荐卡片 - 点击跳转推荐页 */}
          <View className="inv-card rounded-sm overflow-hidden" onClick={handleGoRecommend}>
            <View className="flex flex-row">
              {/* 左侧40%：穿搭信息清单 */}
              <View className="flex flex-col justify-between border-r border-black p-3" style={{ width: '40%' }}>
                <View>
                  <Text className="subtitle-uppercase border border-black px-2 py-1 mb-3" style={{ display: 'inline-block' }}>
                    DAILY
                  </Text>
                  <Text className="title-heavy text-sm block mb-1" style={{ lineHeight: '1.3' }}>
                    日常通勤
                  </Text>
                  <Text className="sku-text block">
                    OUTFIT-000000-000
                  </Text>
                </View>
                {/* 单品清单占位 */}
                <View className="mt-3" style={{ gap: '6px', display: 'flex', flexDirection: 'column' }}>
                  {[
                    { id: 1, name: '丝绒西装外套', category: 'outerwear' },
                    { id: 2, name: '真丝衬衫', category: 'top' },
                    { id: 3, name: '直筒西裤', category: 'bottom' },
                    { id: 4, name: '乐福鞋', category: 'shoes' },
                    { id: 5, name: '极简腕表', category: 'accessory' },
                  ].map((c) => (
                    <View key={c.id} className="flex flex-row items-center" style={{ gap: '6px' }}>
                      <Text className="inv-qty rounded-sm">1x</Text>
                      <Text className="truncate" style={{ fontSize: '11px', fontWeight: 500 }}>{c.name}</Text>
                    </View>
                  ))}
                </View>
              </View>
              {/* 右侧60%：穿搭效果图占位 */}
              <View className="relative overflow-hidden" style={{ width: '60%', minHeight: '360px', backgroundColor: '#FFFFFF' }}>
                <View className="absolute top-0 left-0 w-full h-full flex items-center justify-center" style={{ backgroundColor: '#fafafa' }}>
                  <View className="flex flex-col items-center">
                    <Text className="block text-3xl mb-2">👗</Text>
                    <Text className="block text-xs" style={{ color: '#999' }}>点击获取AI穿搭推荐</Text>
                    <Text className="block sku-text mt-1">STUDIO SET · NATURAL LIGHT</Text>
                  </View>
                </View>
                {/* 底部标注 */}
                <View className="absolute bottom-2 left-2 right-2 flex flex-row justify-between items-end">
                  <Text className="sku-text">STUDIO SET · NATURAL LIGHT</Text>
                  <Text className="inv-qty rounded-sm">LOOK 01</Text>
                </View>
              </View>
            </View>
            {/* 底部查看更多 */}
            <View className="border-t border-black px-3 py-2 flex flex-row items-center justify-between">
              <Text className="sku-text">
                AI GENERATED · 5 ITEMS · MATCH 96%
              </Text>
              <View className="flex flex-row items-center" style={{ gap: '4px' }}>
                <Text style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em' }}>获取推荐</Text>
                <ChevronRight size={12} color="#000" />
              </View>
            </View>
          </View>
        </View>

        {/* 快捷操作 */}
        <View className="px-4 pt-4">
          <View className="flex flex-row" style={{ gap: '12px' }}>
            <View
              className="flex-1 inv-card rounded-sm p-3 flex flex-row items-center"
              style={{ gap: '8px' }}
              onClick={handleGoRecommend}
            >
              <Text className="inv-qty rounded-sm">3</Text>
              <View>
                <Text className="block text-sm font-bold">获取推荐</Text>
                <Text className="block sku-text">AI SMART PICK</Text>
              </View>
              <View className="ml-auto">
                <ChevronRight size={14} color="#000" />
              </View>
            </View>
            <View
              className="flex-1 inv-card rounded-sm p-3 flex flex-row items-center"
              style={{ gap: '8px' }}
              onClick={handleGoCamera}
            >
              <Plus size={14} color="#000" />
              <View>
                <Text className="block text-sm font-bold">录入衣物</Text>
                <Text className="block sku-text">ADD NEW ITEM</Text>
              </View>
              <View className="ml-auto">
                <ChevronRight size={14} color="#000" />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>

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
