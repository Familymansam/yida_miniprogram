import { View, Text, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Network } from '@/network'
import { X, Heart, Loader } from 'lucide-react-taro'
import './index.css'

const SCENE_TAGS = [
  { label: '约会', en: 'DATE' },
  { label: '通勤', en: 'COMMUTE' },
  { label: '休闲', en: 'CASUAL' },
  { label: '运动', en: 'SPORT' },
  { label: '派对', en: 'PARTY' },
]

interface OutfitOption {
  clothes_ids: number[]
  clothes_list: Array<{
    id: number
    name: string
    category: string
    category_label: string
  }>
  overall_reason: string
  image_url: string
}

export default function RecommendPage() {
  const [clothesCount, setClothesCount] = useState(0)
  const [activeScene, setActiveScene] = useState('约会')
  const [sceneText, setSceneText] = useState('')
  const [loading, setLoading] = useState(false)
  const [outfitCards, setOutfitCards] = useState<OutfitOption[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [scene, setScene] = useState('')
  const [swiping, setSwiping] = useState(false)
  const [dragStyle, setDragStyle] = useState<Record<string, string>>({})
  const [likeHint, setLikeHint] = useState<'like' | 'dislike' | 'none'>('none')

  const startX = useRef(0)
  const currentX = useRef(0)
  const dragOffset = useRef(0)
  const screenWidth = Taro.getSystemInfoSync().windowWidth

  const fetchClothesCount = useCallback(async () => {
    try {
      const res = await Network.request({ url: '/api/clothes' })
      const resData = res.data as any
      if (resData?.code === 200) {
        const list = resData?.data?.list || resData?.data || []
        setClothesCount(Array.isArray(list) ? list.length : 0)
      }
    } catch (err) {
      console.error('获取衣物数量失败:', err)
    }
  }, [])

  useDidShow(() => {
    fetchClothesCount()
  })

  const handleSceneSelect = async (label: string) => {
    setActiveScene(label)
    setSceneText('')
    await generateCards(label)
  }

  const handleTextScene = async () => {
    if (!sceneText.trim()) {
      Taro.showToast({ title: '请描述你的场景', icon: 'none' })
      return
    }
    await generateCards(sceneText)
  }

  const generateCards = async (sceneValue: string) => {
    if (clothesCount < 3) {
      Taro.showToast({ title: '至少需要3件衣物', icon: 'none' })
      return
    }
    setLoading(true)
    setOutfitCards([])
    setCurrentIndex(0)
    try {
      const res = await Network.request({
        url: '/api/recommend/cards',
        method: 'POST',
        data: {
          scene: activeScene,
          scene_text: sceneValue,
        },
      })
      console.log('穿搭卡片响应:', JSON.stringify(res.data))
      const resData = res.data as any
      if (resData?.code === 200 && resData?.data?.options?.length > 0) {
        setOutfitCards(resData.data.options)
        setScene(resData.data.scene || sceneValue)
        Taro.showToast({ title: `已生成${resData.data.options.length}套穿搭`, icon: 'success' })
      } else {
        Taro.showToast({ title: resData?.msg || '推荐失败', icon: 'none' })
      }
    } catch (err) {
      console.error('穿搭卡片请求失败:', err)
      Taro.showToast({ title: '网络错误', icon: 'none' })
    } finally {
      setLoading(false)
    }
  }

  const saveOutfit = async (option: OutfitOption) => {
    try {
      const today = new Date().toISOString().split('T')[0]
      const res: any = await Network.request({
        url: '/api/ootd',
        method: 'POST',
        data: {
          date: today,
          scene: scene,
          clothes_ids: option.clothes_ids,
        },
      })
      const resData = res.data as any
      if (resData?.code === 200) {
        Taro.showToast({ title: '已收藏穿搭', icon: 'success' })
      } else {
        Taro.showToast({ title: '收藏失败', icon: 'none' })
      }
    } catch (err) {
      console.error('收藏穿搭失败:', err)
    }
  }

  const handleTouchStart = (e: any) => {
    if (swiping || currentIndex >= outfitCards.length) return
    startX.current = e.touches[0].clientX
    currentX.current = e.touches[0].clientX
  }

  const handleTouchMove = (e: any) => {
    if (swiping || currentIndex >= outfitCards.length) return
    currentX.current = e.touches[0].clientX
    dragOffset.current = currentX.current - startX.current

    const rotation = dragOffset.current * 0.1
    const opacity = 1 - Math.abs(dragOffset.current) / 400
    setDragStyle({
      transform: `translateX(${dragOffset.current}px) rotate(${rotation}deg)`,
      opacity: String(Math.max(0.3, opacity)),
    })

    if (dragOffset.current > 50) {
      setLikeHint('like')
    } else if (dragOffset.current < -50) {
      setLikeHint('dislike')
    } else {
      setLikeHint('none')
    }
  }

  const handleTouchEnd = () => {
    if (swiping || currentIndex >= outfitCards.length) return
    const threshold = 100

    if (dragOffset.current > threshold) {
      setSwiping(true)
      setDragStyle({
        transform: `translateX(${screenWidth}px) rotate(30deg)`,
        opacity: '0',
      })
      setLikeHint('like')
      setTimeout(() => {
        saveOutfit(outfitCards[currentIndex])
        setCurrentIndex((prev) => prev + 1)
        resetDragState()
      }, 300)
    } else if (dragOffset.current < -threshold) {
      setSwiping(true)
      setDragStyle({
        transform: `translateX(-${screenWidth}px) rotate(-30deg)`,
        opacity: '0',
      })
      setLikeHint('dislike')
      setTimeout(() => {
        setCurrentIndex((prev) => prev + 1)
        resetDragState()
      }, 300)
    } else {
      setDragStyle({ transform: 'translateX(0) rotate(0deg)', opacity: '1' })
      setLikeHint('none')
    }
  }

  const resetDragState = () => {
    dragOffset.current = 0
    setDragStyle({ transform: '', opacity: '1' })
    setLikeHint('none')
    setSwiping(false)
  }

  const handleSwipeLeft = () => {
    if (swiping || currentIndex >= outfitCards.length) return
    setSwiping(true)
    setDragStyle({
      transform: `translateX(-${screenWidth}px) rotate(-30deg)`,
      opacity: '0',
    })
    setLikeHint('dislike')
    setTimeout(() => {
      setCurrentIndex((prev) => prev + 1)
      resetDragState()
    }, 300)
  }

  const handleSwipeRight = () => {
    if (swiping || currentIndex >= outfitCards.length) return
    setSwiping(true)
    setDragStyle({
      transform: `translateX(${screenWidth}px) rotate(30deg)`,
      opacity: '0',
    })
    setLikeHint('like')
    setTimeout(() => {
      saveOutfit(outfitCards[currentIndex])
      setCurrentIndex((prev) => prev + 1)
      resetDragState()
    }, 300)
  }

  const handleReset = () => {
    setOutfitCards([])
    setCurrentIndex(0)
    setScene('')
    setSceneText('')
  }

  const currentCard = currentIndex < outfitCards.length ? outfitCards[currentIndex] : null
  const nextCard = currentIndex + 1 < outfitCards.length ? outfitCards[currentIndex + 1] : null
  const cardHeight = (screenWidth - 32) * 0.85

  const getSceneEn = (sceneLabel: string) => {
    const tag = SCENE_TAGS.find((t) => t.label === sceneLabel)
    return tag?.en || 'CUSTOM'
  }

  return (
    <View className="min-h-screen bg-background">
      {/* 场景输入区域 */}
      {!loading && outfitCards.length === 0 && (
        <View className="px-4 pt-6 pb-4">
          <Text className="title-heavy block" style={{ fontSize: '2.5rem', lineHeight: 1 }}>OUTFIT</Text>
          <Text className="subtitle-uppercase block mt-1">SMART WARDROBE</Text>

          {/* 场景标签选择 */}
          <View className="flex flex-row flex-wrap mt-5" style={{ gap: '8px' }}>
            {SCENE_TAGS.map((tag) => (
              <View
                key={tag.label}
                className={`border rounded-sm px-3 py-2 ${activeScene === tag.label ? 'category-tab-active' : 'category-tab-inactive'}`}
                style={{ fontSize: '12px', fontWeight: 500, letterSpacing: '0.05em' }}
                onClick={() => handleSceneSelect(tag.label)}
              >
                <Text className={activeScene === tag.label ? 'text-white' : 'text-black'} style={{ fontSize: '12px', fontWeight: 500 }}>
                  {tag.label}
                </Text>
              </View>
            ))}
          </View>

          {/* 自由描述输入框 */}
          <View className="mt-4 border border-black bg-white">
            <Textarea
              style={{ width: '100%', backgroundColor: 'transparent', fontSize: '14px' }}
              className="px-3 py-3"
              placeholder="描述你的场景需求…"
              value={sceneText}
              onInput={(e) => setSceneText(e.detail.value)}
              maxlength={200}
            />
          </View>

          {/* 生成推荐按钮 */}
          <Button
            className="w-full bg-primary text-on-primary py-3 mt-3 rounded-none"
            onClick={() => sceneText ? handleTextScene() : handleSceneSelect(activeScene)}
            disabled={loading}
          >
            <Text className="text-white text-sm font-semibold" style={{ letterSpacing: '0.1em' }}>生成推荐</Text>
          </Button>

          {clothesCount < 3 && (
            <View className="inv-card rounded-sm mt-4 p-3">
              <Text className="block text-sm font-bold mb-1">先录3件试试？</Text>
              <Text className="block text-xs" style={{ color: '#737373' }}>录入越多推荐越准</Text>
            </View>
          )}
        </View>
      )}

      {/* 加载中 */}
      {loading && (
        <View className="flex flex-col items-center justify-center py-20" style={{ gap: '12px' }}>
          <Loader size={32} color="#000" className="animate-spin" />
          <Text className="block text-base">AI正在为你搭配...</Text>
          <Text className="block sku-text">生成穿搭效果图需要一点时间</Text>
        </View>
      )}

      {/* Tinder式卡片区域 */}
      {outfitCards.length > 0 && !loading && (
        <View className="px-4 pt-5 pb-2">
          {/* 卡片计数器 */}
          <View className="flex flex-row items-center justify-between mb-3">
            <Text className="block text-sm" style={{ color: '#737373' }}>
              {currentIndex < outfitCards.length
                ? `${currentIndex + 1} / ${outfitCards.length}`
                : '已看完所有搭配'}
            </Text>
            <View onClick={handleReset}>
              <Text className="block text-sm font-bold">重新选择</Text>
            </View>
          </View>

          {currentCard ? (
            <View className="relative" style={{ height: `${cardHeight}px` }}>
              {/* 下一张卡片（底层） */}
              {nextCard && (
                <View
                  className="absolute top-0 left-0 right-0"
                  style={{ zIndex: 1, padding: '0 6px', transform: 'scale(0.94) translateY(10px)', opacity: 0.5 }}
                >
                  <View className="inv-card rounded-sm overflow-hidden" style={{ height: `${cardHeight}px` }}>
                    <View className="flex flex-row h-full">
                      <View className="border-r border-black p-3" style={{ width: '40%' }}>
                        <Text className="subtitle-uppercase block mb-2">{getSceneEn(scene)}</Text>
                        {nextCard.clothes_list?.slice(0, 4).map((c) => (
                          <View key={c.id} className="flex flex-row items-center mb-2" style={{ gap: '6px' }}>
                            <Text className="inv-qty rounded-sm">1x</Text>
                            <Text className="truncate" style={{ fontSize: '11px', fontWeight: 500 }}>{c.name}</Text>
                          </View>
                        ))}
                      </View>
                      <View className="relative overflow-hidden" style={{ width: '60%', backgroundColor: '#fafafa' }}>
                        {nextCard.image_url ? (
                          <Image src={nextCard.image_url} mode="aspectFill" style={{ width: '100%', height: '100%' }} />
                        ) : (
                          <View className="w-full h-full flex items-center justify-center">
                            <Text className="block text-xs" style={{ color: '#999' }}>效果图生成中</Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                </View>
              )}

              {/* 当前卡片（顶层，可拖拽） */}
              <View
                className="absolute top-0 left-0 right-0"
                style={{
                  zIndex: 10,
                  transition: swiping ? 'transform 0.3s, opacity 0.3s' : 'none',
                  ...dragStyle,
                }}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
              >
                <View className="inv-card rounded-sm overflow-hidden" style={{ height: `${cardHeight}px` }}>
                  <View className="flex flex-row h-full">
                    {/* 左40%：穿搭信息清单 */}
                    <View className="border-r border-black p-3 flex flex-col justify-between" style={{ width: '40%' }}>
                      <View>
                        <Text className="subtitle-uppercase block mb-2">{getSceneEn(scene)}</Text>
                        {currentCard.clothes_list?.slice(0, 5).map((c) => (
                          <View key={c.id} className="flex flex-row items-center mb-2" style={{ gap: '6px' }}>
                            <Text className="inv-qty rounded-sm">1x</Text>
                            <Text className="truncate" style={{ fontSize: '11px', fontWeight: 500 }}>{c.name}</Text>
                          </View>
                        ))}
                      </View>
                      <View className="border-t pt-2" style={{ borderColor: 'rgba(0,0,0,0.1)' }}>
                        <Text className="block" style={{ fontSize: '9px', color: '#737373', lineHeight: '1.5' }}>
                          {currentCard.overall_reason}
                        </Text>
                      </View>
                    </View>
                    {/* 右60%：穿搭效果图 */}
                    <View className="relative overflow-hidden" style={{ width: '60%', backgroundColor: '#FFFFFF' }}>
                      {currentCard.image_url ? (
                        <Image
                          src={currentCard.image_url}
                          mode="aspectFill"
                          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
                        />
                      ) : (
                        <View className="absolute top-0 left-0 w-full h-full flex items-center justify-center" style={{ backgroundColor: '#fafafa' }}>
                          <Text className="block text-xs" style={{ color: '#999' }}>效果图生成中</Text>
                        </View>
                      )}
                      {/* 左滑/右滑提示 */}
                      {likeHint === 'like' && (
                        <View
                          className="absolute top-6 left-6 px-4 py-2 border-4 rounded-xl"
                          style={{ borderColor: '#22c55e', backgroundColor: 'rgba(255,255,255,0.9)', transform: 'rotate(-15deg)' }}
                        >
                          <Text className="block text-2xl font-bold" style={{ color: '#22c55e' }}>喜欢</Text>
                        </View>
                      )}
                      {likeHint === 'dislike' && (
                        <View
                          className="absolute top-6 right-6 px-4 py-2 border-4 rounded-xl"
                          style={{ borderColor: '#ef4444', backgroundColor: 'rgba(255,255,255,0.9)', transform: 'rotate(15deg)' }}
                        >
                          <Text className="block text-2xl font-bold" style={{ color: '#ef4444' }}>跳过</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              </View>
            </View>
          ) : (
            /* 全部滑完 */
            <View className="flex flex-col items-center justify-center py-16" style={{ gap: '16px' }}>
              <Text className="block text-6xl mb-2">🎉</Text>
              <Text className="block text-lg font-bold">搭配选择完成</Text>
              <Text className="block text-sm" style={{ color: '#737373' }}>喜欢的穿搭已收藏</Text>
              <Button className="bg-black text-white rounded-sm mt-4" onClick={handleReset}>
                <Text className="text-white">再看一次</Text>
              </Button>
            </View>
          )}

          {/* 操作按钮 */}
          {currentCard && (
            <View className="flex flex-col items-center" style={{ marginTop: '16px' }}>
              <Text className="block text-xs font-medium tracking-widest mb-4" style={{ color: '#737373', letterSpacing: '0.15em' }}>
                ← SKIP  |  LIKE →
              </Text>
              <View className="flex flex-row items-center justify-center" style={{ gap: '48px' }}>
                <View
                  className="action-btn border border-black bg-white flex items-center justify-center"
                  style={{ width: '56px', height: '56px', borderRadius: '50%' }}
                  onClick={handleSwipeLeft}
                >
                  <X size={24} color="#000" />
                </View>
                <View
                  className="action-btn bg-primary flex items-center justify-center"
                  style={{ width: '56px', height: '56px', borderRadius: '50%' }}
                  onClick={handleSwipeRight}
                >
                  <Heart size={24} color="#FFFFFF" />
                </View>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  )
}
