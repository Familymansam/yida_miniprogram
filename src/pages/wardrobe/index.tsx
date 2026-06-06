import { useState, useEffect } from 'react'
import { View, Text, ScrollView, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { Plus, Trash2, Camera, ImagePlus, X, Check, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react-taro'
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

const CATEGORY_SKU_MAP: Record<string, string> = {
  top: 'TOP',
  bottom: 'BTM',
  outerwear: 'OUT',
  shoes: 'SHO',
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

type ProgressPhase = 'idle' | 'uploading' | 'recognizing' | 'generating_bg' | 'done'

interface ClothingItem {
  id: string
  name: string
  category: string
  image_url: string
  color?: string
  season?: string
}

interface RecognizedItem {
  name: string
  category: string
  color_tags: string[]
  season_tags: string[]
  style_tags: string[]
  brand: string
  sku: string
  image_url: string
  original_image_url: string
  expanded: boolean
  bgGenerating: boolean
  bgDone: boolean
}

export default function WardrobePage() {
  const [activeCategory, setActiveCategory] = useState('all')
  const [clothesList, setClothesList] = useState<ClothingItem[]>([])
  const [loading, setLoading] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState<ClothingItem | null>(null)

  // ActionSheet & 录入流程
  const [showActionSheet, setShowActionSheet] = useState(false)
  const [saving, setSaving] = useState(false)
  const [recognizedItems, setRecognizedItems] = useState<RecognizedItem[]>([])
  const [showResult, setShowResult] = useState(false)

  // 进度相关
  const [progressPhase, setProgressPhase] = useState<ProgressPhase>('idle')
  const [progressCurrent, setProgressCurrent] = useState(0)
  const [progressTotal, setProgressTotal] = useState(0)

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

  const handleAddClick = () => {
    setShowActionSheet(true)
  }

  const handleTakePhoto = () => {
    setShowActionSheet(false)
    Taro.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['camera'],
      success: (res: any) => {
        const path = res.tempFilePaths[0]
        recognizeFromImage(path)
      },
      fail: (err: any) => {
        console.error('拍照失败:', err)
        Taro.showToast({ title: '拍照失败', icon: 'none' })
      },
    })
  }

  const handleChooseFromAlbum = () => {
    setShowActionSheet(false)
    Taro.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album'],
      success: (res: any) => {
        const path = res.tempFilePaths[0]
        recognizeFromImage(path)
      },
      fail: (err: any) => {
        console.error('选择图片失败:', err)
        Taro.showToast({ title: '选择图片失败', icon: 'none' })
      },
    })
  }

  const recognizeFromImage = async (filePath: string) => {
    setShowResult(true)
    setRecognizedItems([])
    setProgressPhase('uploading')
    setProgressCurrent(0)
    setProgressTotal(0)
    try {
      // 第一步：上传图片获取URL
      const uploadRes: any = await Network.uploadFile({
        url: '/api/clothes/upload',
        filePath,
        name: 'file',
      })
      console.log('[Wardrobe] 上传响应:', uploadRes.data)
      const uploadData = typeof uploadRes.data === 'string' ? JSON.parse(uploadRes.data) : uploadRes.data
      if (uploadData?.code !== 200 || !uploadData?.data?.url) {
        Taro.showToast({ title: '图片上传失败', icon: 'none' })
        setProgressPhase('idle')
        setShowResult(false)
        return
      }
      const imageUrl = uploadData.data.url

      // 第二步：用URL调用AI识别
      setProgressPhase('recognizing')
      const res: any = await Network.request({
        url: '/api/clothes/recognize',
        method: 'POST',
        data: { image_url: imageUrl },
      })
      console.log('[Wardrobe] AI识别响应:', res.data)
      const resData = res.data
      if (resData?.code === 200 && resData?.data?.length > 0) {
        const items = resData.data.map((item: any, idx: number) => ({
          name: item.name || '未识别',
          category: item.category || 'top',
          color_tags: item.color_tags || [],
          season_tags: item.season_tags || [],
          style_tags: item.style_tags || [],
          brand: item.brand || '',
          sku: `${CATEGORY_SKU_MAP[item.category] || 'ITM'}-${(item.color_tags?.[0] || 'XX').slice(0, 2).toUpperCase()}-${String(idx + 1).padStart(3, '0')}`,
          image_url: imageUrl,
          original_image_url: imageUrl,
          expanded: false,
          bgGenerating: true,
          bgDone: false,
        }))
        setRecognizedItems(items)

        // 第三步：自动为每件衣物生成白底图
        await autoGenerateBg(items)
      } else {
        Taro.showToast({ title: '未识别到衣物', icon: 'none' })
        setProgressPhase('idle')
        setShowResult(false)
      }
    } catch (err) {
      console.error('[Wardrobe] AI识别失败:', err)
      Taro.showToast({ title: '识别失败', icon: 'none' })
      setProgressPhase('idle')
      setShowResult(false)
    }
  }

  const autoGenerateBg = async (items: RecognizedItem[]) => {
    setProgressPhase('generating_bg')
    setProgressCurrent(0)
    setProgressTotal(items.length)
    try {
      for (let i = 0; i < items.length; i++) {
        setProgressCurrent(i)
        const item = items[i]
        if (!item.image_url || !item.image_url.startsWith('http')) {
          setRecognizedItems(prev => prev.map((prevItem, idx) => idx === i ? { ...prevItem, bgGenerating: false, bgDone: false } : prevItem))
          continue
        }
        try {
          const res: any = await Network.request({
            url: '/api/clothes/product-image',
            method: 'POST',
            data: {
              description: item.style_tags?.join(',') + ' ' + item.name,
              category: item.category,
              name: item.name,
            },
          })
          const resData = res.data as any
          if (resData?.code === 200 && resData?.data?.url) {
            setRecognizedItems(prev => prev.map((prevItem, idx) => idx === i ? { ...prevItem, image_url: resData.data.url, bgGenerating: false, bgDone: true } : prevItem))
          } else {
            setRecognizedItems(prev => prev.map((prevItem, idx) => idx === i ? { ...prevItem, bgGenerating: false, bgDone: false } : prevItem))
          }
        } catch {
          setRecognizedItems(prev => prev.map((prevItem, idx) => idx === i ? { ...prevItem, bgGenerating: false, bgDone: false } : prevItem))
        }
      }
      setProgressCurrent(items.length)
    } catch (err) {
      console.error('[Wardrobe] 自动生成白底图失败:', err)
    } finally {
      setProgressPhase('done')
    }
  }

  const handleReRecognize = (index: number) => {
    Taro.showActionSheet({
      itemList: ['拍照重新识别', '从相册选择重新识别'],
    }).then((res: any) => {
      const sourceType = res.tapIndex === 0 ? ['camera'] : ['album']
      Taro.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: sourceType as any,
        success: async (imgRes: any) => {
          const path = imgRes.tempFilePaths[0]
          try {
            // 上传新图片
            const uploadRes: any = await Network.uploadFile({
              url: '/api/clothes/upload',
              filePath: path,
              name: 'file',
            })
            const uploadData = typeof uploadRes.data === 'string' ? JSON.parse(uploadRes.data) : uploadRes.data
            if (uploadData?.code !== 200 || !uploadData?.data?.url) {
              Taro.showToast({ title: '上传失败', icon: 'none' })
              return
            }
            const imageUrl = uploadData.data.url

            // 标记当前项为识别中
            setRecognizedItems(prev => prev.map((item, i) => i === index ? { ...item, bgGenerating: true, bgDone: false, name: '识别中...', image_url: imageUrl, original_image_url: imageUrl } : item))

            // 重新AI识别
            const recognizeRes: any = await Network.request({
              url: '/api/clothes/recognize',
              method: 'POST',
              data: { image_url: imageUrl },
            })
            const resData = recognizeRes.data
            if (resData?.code === 200 && resData?.data?.length > 0) {
              const firstItem = resData.data[0]
              const newItem: RecognizedItem = {
                name: firstItem.name || '未识别',
                category: firstItem.category || 'top',
                color_tags: firstItem.color_tags || [],
                season_tags: firstItem.season_tags || [],
                style_tags: firstItem.style_tags || [],
                brand: firstItem.brand || '',
                sku: `${CATEGORY_SKU_MAP[firstItem.category] || 'ITM'}-${(firstItem.color_tags?.[0] || 'XX').slice(0, 2).toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
                image_url: imageUrl,
                original_image_url: imageUrl,
                expanded: false,
                bgGenerating: true,
                bgDone: false,
              }
              setRecognizedItems(prev => prev.map((item, i) => i === index ? newItem : item))

              // 重新生成白底图
              try {
                const bgRes: any = await Network.request({
                  url: '/api/clothes/product-image',
                  method: 'POST',
                  data: {
                    description: newItem.style_tags?.join(',') + ' ' + newItem.name,
                    category: newItem.category,
                    name: newItem.name,
                  },
                })
                const bgResData = bgRes.data as any
                if (bgResData?.code === 200 && bgResData?.data?.url) {
                  setRecognizedItems(prev => prev.map((item, i) => i === index ? { ...item, image_url: bgResData.data.url, bgGenerating: false, bgDone: true } : item))
                } else {
                  setRecognizedItems(prev => prev.map((item, i) => i === index ? { ...item, bgGenerating: false, bgDone: false } : item))
                }
              } catch {
                setRecognizedItems(prev => prev.map((item, i) => i === index ? { ...item, bgGenerating: false, bgDone: false } : item))
              }
            } else {
              Taro.showToast({ title: '未识别到衣物', icon: 'none' })
              setRecognizedItems(prev => prev.map((item, i) => i === index ? { ...item, bgGenerating: false, bgDone: false, name: '识别失败' } : item))
            }
          } catch (err) {
            console.error('[Wardrobe] 重新识别失败:', err)
            Taro.showToast({ title: '识别失败', icon: 'none' })
            setRecognizedItems(prev => prev.map((item, i) => i === index ? { ...item, bgGenerating: false, bgDone: false, name: '识别失败' } : item))
          }
        },
      })
    }).catch(() => {})
  }

  const toggleExpand = (index: number) => {
    setRecognizedItems(prev => prev.map((item, i) => i === index ? { ...item, expanded: !item.expanded } : item))
  }

  const handleSave = async () => {
    if (recognizedItems.length === 0) return
    setSaving(true)
    try {
      for (const item of recognizedItems) {
        const res: any = await Network.request({
          url: '/api/clothes',
          method: 'POST',
          data: {
            name: item.name,
            category: item.category,
            color_tags: item.color_tags,
            season_tags: item.season_tags,
            style_tags: item.style_tags,
            brand: item.brand,
            image_url: item.image_url,
          },
        })
        const resData = res.data as any
        if (resData?.code !== 200) {
          Taro.showToast({ title: `${item.name} 保存失败`, icon: 'none' })
          return
        }
      }
      Taro.showToast({ title: '已保存到衣橱', icon: 'success' })
      setShowResult(false)
      setRecognizedItems([])
      setProgressPhase('idle')
      fetchClothes()
    } catch (err) {
      console.error('[Wardrobe] 保存衣物失败:', err)
      Taro.showToast({ title: '保存失败', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  const handleCloseResult = () => {
    setShowResult(false)
    setRecognizedItems([])
    setProgressPhase('idle')
  }

  const getProgressText = () => {
    switch (progressPhase) {
      case 'uploading': return '上传图片中...'
      case 'recognizing': return 'AI 识别中...'
      case 'generating_bg': return `生成白底图 ${progressCurrent}/${progressTotal}`
      case 'done': return '识别完成'
      default: return ''
    }
  }

  const getProgressPercent = () => {
    switch (progressPhase) {
      case 'uploading': return 20
      case 'recognizing': return 40
      case 'generating_bg':
        if (progressTotal === 0) return 50
        return 50 + Math.round((progressCurrent / progressTotal) * 50)
      case 'done': return 100
      default: return 0
    }
  }

  return (
    <View className="h-screen flex flex-col bg-background">
      {/* Header */}
      <View className="shrink-0 border-b border-black" style={{ height: '48px' }}>
        <View className="h-full flex flex-row items-center justify-between px-4">
          <Text className="block text-lg font-black tracking-tight">我的衣橱</Text>
          <Text className="block text-xs font-medium tracking-widest" style={{ fontFamily: 'Space Groresk, monospace', color: '#737373' }}>WARDROBE</Text>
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
                  <View className="relative w-full overflow-hidden rounded-sm" style={{ paddingBottom: '100%', backgroundColor: '#FAFAFA', border: '1px solid #e5e5e5' }}>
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
                onClick={handleAddClick}
              >
                <Plus size={16} color="#FFFFFF" />
                <Text className="text-white text-sm font-bold">录入衣物</Text>
              </View>
            </View>
          )}
        </ScrollView>
      </View>

      {/* 右下角浮动录入按钮 */}
      <View
        style={{
          position: 'fixed',
          right: 16,
          bottom: 80,
          width: '48px',
          height: '48px',
          borderRadius: '50%',
          border: '1px solid #000',
          backgroundColor: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 50,
        }}
        onClick={handleAddClick}
      >
        <Plus size={20} color="#000" />
      </View>

      {/* 底部 ActionSheet - 拍照/相册选择 */}
      {showActionSheet && (
        <View
          className="fixed inset-0"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 200 }}
          onClick={() => setShowActionSheet(false)}
        >
          <View
            style={{
              position: 'fixed',
              bottom: 0,
              left: 0,
              right: 0,
              backgroundColor: '#fff',
              borderTop: '1px solid #000',
              zIndex: 201,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 拍照选项 */}
            <View
              className="flex flex-row items-center px-5 py-4 border-b border-black active:opacity-60"
              style={{ gap: '12px' }}
              onClick={handleTakePhoto}
            >
              <Camera size={20} color="#000" />
              <Text className="block text-sm font-bold">拍照</Text>
            </View>
            {/* 相册选项 */}
            <View
              className="flex flex-row items-center px-5 py-4 border-b border-black active:opacity-60"
              style={{ gap: '12px' }}
              onClick={handleChooseFromAlbum}
            >
              <ImagePlus size={20} color="#000" />
              <Text className="block text-sm font-bold">从相册选择</Text>
            </View>
            {/* 取消 */}
            <View
              className="flex flex-row items-center justify-center px-5 py-4 active:opacity-60"
              onClick={() => setShowActionSheet(false)}
            >
              <Text className="block text-sm font-bold" style={{ color: '#999' }}>取消</Text>
            </View>
          </View>
        </View>
      )}

      {/* 识别结果弹窗 */}
      {showResult && (
        <View
          className="fixed inset-0"
          style={{ backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 300 }}
        >
          <View
            style={{
              position: 'fixed',
              bottom: 0,
              left: 0,
              right: 0,
              backgroundColor: '#fff',
              borderTop: '1px solid #000',
              maxHeight: '80vh',
              display: 'flex',
              flexDirection: 'column',
              zIndex: 301,
            }}
          >
            {/* 弹窗标题 */}
            <View className="flex flex-row items-center justify-between px-4 border-b border-black" style={{ height: '48px' }}>
              <Text className="block text-base font-black">
                {progressPhase !== 'idle' && progressPhase !== 'done'
                  ? getProgressText()
                  : `识别到 ${recognizedItems.length} 件衣物`}
              </Text>
              <View onClick={handleCloseResult} className="p-1">
                <X size={18} color="#000" />
              </View>
            </View>

            {/* 进度条 */}
            {progressPhase !== 'idle' && progressPhase !== 'done' && (
              <View className="px-4 py-2">
                <View className="flex flex-row items-center justify-between mb-1">
                  <Text className="block text-xs" style={{ color: '#737373' }}>
                    {getProgressText()}
                  </Text>
                  <Text className="block text-xs font-bold" style={{ fontFamily: 'Space Grotesk, monospace' }}>
                    {getProgressPercent()}%
                  </Text>
                </View>
                <View className="w-full bg-gray-200 rounded-full overflow-hidden" style={{ height: '4px' }}>
                  <View
                    className="h-full bg-black rounded-full"
                    style={{
                      width: `${getProgressPercent()}%`,
                      transition: 'width 0.3s ease',
                    }}
                  />
                </View>
              </View>
            )}

            {/* 识别结果列表 */}
            {recognizedItems.length > 0 && (
              <ScrollView scrollY style={{ maxHeight: '50vh' }}>
                <View className="px-4 py-3" style={{ gap: '8px' }}>
                  {recognizedItems.map((item, index) => (
                    <View key={index} className="bg-white border border-black rounded-sm mb-2 overflow-hidden">
                      <View
                        className="flex flex-row items-center p-3"
                        style={{ gap: '12px' }}
                      >
                        {/* 缩略图 - aspectFill */}
                        <View className="w-16 h-16 flex-shrink-0 rounded-sm overflow-hidden" style={{ backgroundColor: '#FAFAFA', border: '1px solid #e5e5e5' }}>
                          {item.bgGenerating ? (
                            <View className="w-full h-full flex items-center justify-center">
                              <View className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                            </View>
                          ) : (
                            <Image
                              src={item.image_url}
                              mode="aspectFill"
                              className="w-full h-full"
                            />
                          )}
                        </View>
                        {/* 信息 */}
                        <View className="flex-1 min-w-0">
                          <Text className="block text-sm font-semibold truncate">{item.name}</Text>
                          <Text className="block text-xs mt-1" style={{ color: '#737373' }}>{CATEGORY_LABEL_MAP[item.category] || item.category}</Text>
                          <View className="flex flex-row flex-wrap mt-1" style={{ gap: '4px' }}>
                            {item.color_tags.slice(0, 3).map((tag, ti) => (
                              <View key={ti} className="px-1 border border-gray-300 rounded-sm">
                                <Text className="text-xs text-gray-600">{tag}</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                        {/* 重新识别按钮 + 展开/折叠 */}
                        <View className="flex flex-col items-center flex-shrink-0" style={{ gap: '8px' }}>
                          <View
                            className="flex items-center justify-center active:opacity-60"
                            style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '50%',
                              border: '1px solid #000',
                            }}
                            onClick={() => handleReRecognize(index)}
                          >
                            <RefreshCw size={12} color="#000" />
                          </View>
                          <View
                            className="flex items-center justify-center"
                            onClick={() => toggleExpand(index)}
                          >
                            {item.expanded ? <ChevronUp size={14} color="#999" /> : <ChevronDown size={14} color="#999" />}
                          </View>
                        </View>
                      </View>
                      {item.expanded && (
                        <View className="px-3 pb-3 border-t border-gray-100 pt-2">
                          <View className="flex flex-row flex-wrap" style={{ gap: '6px' }}>
                            {item.season_tags.map((tag, ti) => (
                              <View key={ti} className="px-2 bg-gray-100 rounded-sm">
                                <Text className="text-xs text-gray-700">{tag}</Text>
                              </View>
                            ))}
                            {item.style_tags.map((tag, ti) => (
                              <View key={ti} className="px-2 bg-gray-100 rounded-sm">
                                <Text className="text-xs text-gray-700">{tag}</Text>
                              </View>
                            ))}
                          </View>
                          <Text className="block text-xs mt-2" style={{ color: '#999', fontFamily: 'Space Grotesk, monospace' }}>{item.sku}</Text>
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}

            {/* 底部操作按钮 */}
            {progressPhase === 'done' && recognizedItems.length > 0 && (
              <View
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  gap: '12px',
                  padding: '12px 16px',
                  borderTop: '1px solid #000',
                }}
              >
                <View style={{ flex: 1 }}>
                  <View
                    className="w-full border border-black bg-white text-black rounded-sm flex items-center justify-center py-3"
                    onClick={handleCloseResult}
                  >
                    <Text className="text-sm font-semibold">取消</Text>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <View
                    className="w-full bg-black text-white rounded-sm flex items-center justify-center py-3"
                    onClick={handleSave}
                  >
                    <Check size={16} color="#fff" className="mr-1" />
                    <Text className="text-sm font-semibold text-white">{saving ? '保存中...' : '保存到衣橱'}</Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        </View>
      )}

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
