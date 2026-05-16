import { View, Text, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Sparkles, Camera, Heart, X, Loader } from 'lucide-react-taro'
import { Network } from '@/network'

const SCENE_TAGS = [
  { label: '通勤', icon: '💼' },
  { label: '约会', icon: '💕' },
  { label: '休闲', icon: '☕' },
  { label: '运动', icon: '🏃' },
  { label: '聚会', icon: '🎉' },
  { label: '面试', icon: '🎯' },
]

interface OutfitOption {
  clothes_ids: number[]
  clothes_list: Array<{
    id: number
    name: string
    category: string
    category_label: string
    reason: string
  }>
  overall_reason: string
  image_url: string
  image_key: string
}

export default function IndexPage() {
  const [sceneText, setSceneText] = useState('')
  const [clothesCount, setClothesCount] = useState<number>(0)
  const [loading, setLoading] = useState(false)
  const [outfitCards, setOutfitCards] = useState<OutfitOption[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [scene, setScene] = useState('')
  const [swiping, setSwiping] = useState(false)

  // 拖拽状态
  const screenWidth = Taro.getSystemInfoSync().windowWidth || 375

  const startX = useRef(0)
  const currentX = useRef(0)
  const dragOffset = useRef(0)
  const [dragStyle, setDragStyle] = useState({ transform: '', opacity: 1 })
  const [likeHint, setLikeHint] = useState<'none' | 'like' | 'dislike'>('none')

  const fetchClothesCount = useCallback(async () => {
    try {
      const countRes = await Network.request({
        url: '/api/clothes/count',
      })
      if (countRes.data?.code === 200 && countRes.data?.data) {
        setClothesCount(countRes.data.data.total)
      }
    } catch (err) {
      console.log('获取衣物数量失败:', err)
    }
  }, [])

  useDidShow(() => {
    fetchClothesCount()
  })

  const handleSceneSelect = async (sceneLabel: string) => {
    if (clothesCount < 3) {
      Taro.showToast({ title: '请先录入3件以上衣物', icon: 'none' })
      return
    }
    setSceneText(sceneLabel)
    await generateCards(sceneLabel, 'tag')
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
    await generateCards(sceneText, 'text')
  }

  const generateCards = async (sceneValue: string, sceneType: string) => {
    setLoading(true)
    setOutfitCards([])
    setCurrentIndex(0)
    try {
      const res: any = await Network.request({
        url: '/api/recommend/cards',
        method: 'POST',
        data: {
          scene: sceneValue,
          scene_type: sceneType,
          scene_text: sceneType === 'text' ? sceneValue : undefined,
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

  // 滑动保存OOTD
  const saveOotd = async (option: OutfitOption) => {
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
        Taro.showToast({ title: '已保存到今日OOTD', icon: 'success' })
      } else {
        Taro.showToast({ title: '保存OOTD失败', icon: 'none' })
      }
    } catch (err) {
      console.error('保存OOTD失败:', err)
    }
  }

  // 触摸事件处理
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
      opacity: Math.max(0.3, opacity),
    })

    // 显示提示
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
      // 右滑 - 喜欢
      setSwiping(true)
      setDragStyle({
        transform: `translateX(${screenWidth}px) rotate(30deg)`,
        opacity: 0,
      })
      setLikeHint('like')
      setTimeout(() => {
        const likedOption = outfitCards[currentIndex]
        saveOotd(likedOption)
        setCurrentIndex((prev) => prev + 1)
        resetDragState()
      }, 300)
    } else if (dragOffset.current < -threshold) {
      // 左滑 - 不喜欢
      setSwiping(true)
      setDragStyle({
        transform: `translateX(-${screenWidth}px) rotate(-30deg)`,
        opacity: 0,
      })
      setLikeHint('dislike')
      setTimeout(() => {
        setCurrentIndex((prev) => prev + 1)
        resetDragState()
      }, 300)
    } else {
      // 回弹
      setDragStyle({ transform: 'translateX(0) rotate(0deg)', opacity: 1 })
      setLikeHint('none')
    }
  }

  const resetDragState = () => {
    dragOffset.current = 0
    setDragStyle({ transform: '', opacity: 1 })
    setLikeHint('none')
    setSwiping(false)
  }

  // 按钮点击滑动
  const handleSwipeLeft = () => {
    if (swiping || currentIndex >= outfitCards.length) return
    setSwiping(true)
    setDragStyle({
      transform: `translateX(-${window?.innerWidth || 400}px) rotate(-30deg)`,
      opacity: 0,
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
      transform: `translateX(${window?.innerWidth || 400}px) rotate(30deg)`,
      opacity: 0,
    })
    setLikeHint('like')
    setTimeout(() => {
      const likedOption = outfitCards[currentIndex]
      saveOotd(likedOption)
      setCurrentIndex((prev) => prev + 1)
      resetDragState()
    }, 300)
  }

  const handleGoCamera = () => {
    Taro.navigateTo({ url: '/pages/camera/index' })
  }

  const handleReset = () => {
    setOutfitCards([])
    setCurrentIndex(0)
    setScene('')
    setSceneText('')
  }

  const currentCard = currentIndex < outfitCards.length ? outfitCards[currentIndex] : null
  const nextCard = currentIndex + 1 < outfitCards.length ? outfitCards[currentIndex + 1] : null
  // 卡片容器高度：基于屏幕宽度计算（减去页面padding 32px），卡片的 paddingBottom 为 120%
  const cardHeight = (screenWidth - 32) * 1.2

  return (
    <View className="min-h-screen bg-orange-50">
      {/* 顶部区域 */}
      <View className="px-4 pt-4 pb-2">
        <View className="flex flex-row items-center justify-between mb-2">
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
      </View>

      {/* 无卡片时：场景选择区域 */}
      {outfitCards.length === 0 && !loading && (
        <>
          <View className="px-4 mb-4">
            <Text className="block text-lg font-semibold text-slate-800 mb-3">
              选择今天的场景
            </Text>
            <View className="grid grid-cols-3 gap-3">
              {SCENE_TAGS.map((tag) => (
                <Card
                  key={tag.label}
                  className="bg-white"
                  onClick={() => handleSceneSelect(tag.label)}
                >
                  <CardContent className="p-3 flex flex-col items-center">
                    <Text className="block text-2xl mb-1">{tag.icon}</Text>
                    <Text className="block text-sm font-medium text-slate-700">{tag.label}</Text>
                  </CardContent>
                </Card>
              ))}
            </View>
          </View>

          <View className="px-4 mb-4">
            <Text className="block text-lg font-semibold text-slate-800 mb-3">
              自由描述场景
            </Text>
            <View style={{ display: 'flex', flexDirection: 'row', gap: '8px' }}>
              <View className="flex-1 bg-white rounded-xl px-3 py-2">
                <Input
                  className="w-full bg-transparent text-sm"
                  placeholder="跟女朋友约会，想帅气又自然"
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
                  <Sparkles size={16} color="#FFFFFF" />
                  <Text className="text-white text-sm">推荐</Text>
                </View>
              </Button>
            </View>
          </View>

          {clothesCount < 3 && (
            <View className="px-4">
              <Card className="bg-orange-50 border-orange-200">
                <CardContent className="p-4">
                  <View className="flex flex-row items-center justify-between">
                    <View className="flex-1">
                      <Text className="block text-sm font-semibold text-orange-700 mb-1">
                        先录3件试试？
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
        </>
      )}

      {/* 加载中 */}
      {loading && (
        <View className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader size={32} color="#F97316" className="animate-spin" />
          <Text className="block text-base text-slate-600">AI正在为你搭配...</Text>
          <Text className="block text-xs text-slate-400">生成穿搭效果图需要一点时间</Text>
        </View>
      )}

      {/* Tinder式卡片区域 */}
      {outfitCards.length > 0 && !loading && (
        <View className="px-4">
          {/* 卡片计数器 */}
          <View className="flex flex-row items-center justify-between mb-3">
            <Text className="block text-sm text-slate-500">
              {currentIndex < outfitCards.length
                ? `${currentIndex + 1} / ${outfitCards.length}`
                : '已看完所有搭配'}
            </Text>
            <View onClick={handleReset}>
              <Text className="block text-sm text-orange-500">重新选择</Text>
            </View>
          </View>

          {currentCard ? (
            <View className="relative" style={{ height: cardHeight }}>
              {/* 下一张卡片（底层） */}
              {nextCard && (
                <View
                  className="absolute top-0 left-0 right-0"
                  style={{ zIndex: 1, padding: '0 6px', transform: 'scale(0.94) translateY(12px)', opacity: 0.5 }}
                >
                  <Card className="bg-white overflow-hidden">
                    <View className="relative" style={{ paddingBottom: '120%' }}>
                      {nextCard.image_url ? (
                        <Image
                          src={nextCard.image_url}
                          mode="aspectFill"
                          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
                        />
                      ) : (
                        <View className="absolute top-0 left-0 w-full h-full flex items-center justify-center bg-slate-100">
                          <Text className="block text-slate-400">暂无效果图</Text>
                        </View>
                      )}
                    </View>
                  </Card>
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
                <Card className="bg-white overflow-hidden shadow-lg">
                  {/* 穿搭效果图 */}
                  <View className="relative" style={{ paddingBottom: '120%' }}>
                    {currentCard.image_url ? (
                      <Image
                        src={currentCard.image_url}
                        mode="aspectFill"
                        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
                      />
                    ) : (
                      <View
                        className="absolute top-0 left-0 w-full h-full flex items-center justify-center"
                        style={{ backgroundColor: '#f1f5f9' }}
                      >
                        <Text className="block text-slate-400">效果图生成中</Text>
                      </View>
                    )}

                    {/* 左滑/右滑提示 */}
                    {likeHint === 'like' && (
                      <View
                        className="absolute top-6 left-6 px-4 py-2 rounded-xl border-4 border-green-500"
                        style={{ backgroundColor: 'rgba(255,255,255,0.9)', transform: 'rotate(-15deg)' }}
                      >
                        <Text className="block text-2xl font-bold text-green-500">喜欢</Text>
                      </View>
                    )}
                    {likeHint === 'dislike' && (
                      <View
                        className="absolute top-6 right-6 px-4 py-2 rounded-xl border-4 border-red-400"
                        style={{ backgroundColor: 'rgba(255,255,255,0.9)', transform: 'rotate(15deg)' }}
                      >
                        <Text className="block text-2xl font-bold text-red-400">跳过</Text>
                      </View>
                    )}

                    {/* 底部渐变信息 */}
                    <View
                      className="absolute bottom-0 left-0 right-0 px-4 pb-4 pt-16"
                      style={{
                        background: 'linear-gradient(transparent, rgba(0,0,0,0.7))',
                      }}
                    >
                      <Text className="block text-white text-lg font-bold mb-1">
                        {currentCard.overall_reason}
                      </Text>
                      <View className="flex flex-row flex-wrap gap-1">
                        {currentCard.clothes_list?.slice(0, 4).map((c) => (
                          <View
                            key={c.id}
                            className="px-2 py-1 rounded-full"
                            style={{ backgroundColor: 'rgba(255,255,255,0.2)' }}
                          >
                            <Text className="block text-white text-xs">
                              {c.category_label} {c.name}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  </View>
                </Card>
              </View>
            </View>
          ) : (
            /* 全部滑完 */
            <View className="flex flex-col items-center justify-center py-16 gap-4">
              <Text className="block text-6xl mb-2">🎉</Text>
              <Text className="block text-lg font-bold text-slate-800">搭配选择完成</Text>
              <Text className="block text-sm text-slate-500">
                喜欢的穿搭已保存到今日OOTD
              </Text>
              <Button
                className="bg-orange-500 text-white rounded-xl mt-4"
                onClick={handleReset}
              >
                <Text className="text-white">再看一次</Text>
              </Button>
            </View>
          )}

          {/* 操作按钮 */}
          {currentCard && (
            <View
              style={{
                display: 'flex',
                flexDirection: 'row',
                justifyContent: 'center',
                alignItems: 'center',
                gap: '40px',
                marginTop: '20px',
                marginBottom: '20px',
              }}
            >
              <View
                className="w-14 h-14 rounded-full flex items-center justify-center"
                style={{ backgroundColor: '#FEE2E2' }}
                onClick={handleSwipeLeft}
              >
                <X size={28} color="#EF4444" />
              </View>
              <View
                className="w-14 h-14 rounded-full flex items-center justify-center"
                style={{ backgroundColor: '#DCFCE7' }}
                onClick={handleSwipeRight}
              >
                <Heart size={28} color="#22C55E" />
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  )
}
