import { View, Text, Image, ScrollView } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Network } from '@/network'
import { ArrowLeft, Camera, ImagePlus, X, ChevronDown, ImageMinus, Check } from 'lucide-react-taro'
import './index.css'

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
  shoes: '鞋子',
  bag: '包袋',
  accessory: '配饰',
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
  expanded: boolean
}

export default function CameraPage() {
  const isMiniApp = [Taro.ENV_TYPE.WEAPP as string, Taro.ENV_TYPE.TT as string].includes(Taro.getEnv() as string)

  const [photoUrl, setPhotoUrl] = useState('')
  const [recognizing, setRecognizing] = useState(false)
  const [items, setItems] = useState<RecognizedItem[]>([])
  const [saving, setSaving] = useState(false)
  const [generatingBg, setGeneratingBg] = useState(false)

  const handleTakePhoto = useCallback(() => {
    if (!isMiniApp) {
      // H5 降级：使用 chooseImage
      Taro.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: ['camera'],
        success: (res) => {
          const tempPath = res.tempFilePaths[0]
          setPhotoUrl(tempPath)
          recognizeFromImage(tempPath)
        },
      })
      return
    }
    // 小程序端使用 CameraContext
    const cameraContext = Taro.createCameraContext()
    cameraContext.takePhoto({
      quality: 'high',
      success: (res) => {
        setPhotoUrl(res.tempImagePath)
        recognizeFromImage(res.tempImagePath)
      },
    })
  }, [isMiniApp])

  const handleChooseFromAlbum = useCallback(() => {
    Taro.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album'],
      success: (res) => {
        const tempPath = res.tempFilePaths[0]
        setPhotoUrl(tempPath)
        recognizeFromImage(tempPath)
      },
    })
  }, [])

  const recognizeFromImage = async (filePath: string) => {
    setRecognizing(true)
    try {
      // 第一步：上传图片获取URL
      const uploadRes: any = await Network.uploadFile({
        url: '/api/clothes/upload',
        filePath,
        name: 'file',
      })
      console.log('上传响应:', uploadRes.data)
      const uploadData = typeof uploadRes.data === 'string' ? JSON.parse(uploadRes.data) : uploadRes.data
      if (uploadData?.code !== 200 || !uploadData?.data?.url) {
        Taro.showToast({ title: '图片上传失败', icon: 'none' })
        return
      }
      const imageUrl = uploadData.data.url

      // 第二步：用URL调用AI识别
      const res: any = await Network.request({
        url: '/api/clothes/recognize',
        method: 'POST',
        data: { image_url: imageUrl },
      })
      console.log('AI识别响应:', res.data)
      const resData = res.data
      if (resData?.code === 200 && resData?.data?.length > 0) {
        const recognizedItems = resData.data.map((item: any, idx: number) => ({
          name: item.name || '未识别',
          category: item.category || 'top',
          color_tags: item.color_tags || [],
          season_tags: item.season_tags || [],
          style_tags: item.style_tags || [],
          brand: item.brand || '',
          sku: `${CATEGORY_SKU_MAP[item.category] || 'ITM'}-${(item.color_tags?.[0] || 'XX').slice(0, 2).toUpperCase()}-${String(idx + 1).padStart(3, '0')}`,
          image_url: imageUrl,
          expanded: false,
        }))
        setItems(recognizedItems)
      } else {
        Taro.showToast({ title: '未识别到衣物', icon: 'none' })
      }
    } catch (err) {
      console.error('AI识别失败:', err)
      Taro.showToast({ title: '识别失败', icon: 'none' })
    } finally {
      setRecognizing(false)
    }
  }

  const handleRetake = () => {
    setPhotoUrl('')
    setItems([])
    setRecognizing(false)
  }

  const toggleExpand = (index: number) => {
    setItems(prev => prev.map((item, i) => i === index ? { ...item, expanded: !item.expanded } : item))
  }

  const handleGenerateBg = async () => {
    if (items.length === 0) return
    setGeneratingBg(true)
    try {
      for (let i = 0; i < items.length; i++) {
        if (!items[i].image_url || !items[i].image_url.startsWith('http')) continue
        const res: any = await Network.request({
          url: '/api/clothes/product-image',
          method: 'POST',
          data: {
            description: items[i].style_tags?.join(',') + ' ' + items[i].name,
            category: items[i].category,
            name: items[i].name,
          },
        })
        const resData = res.data as any
        if (resData?.code === 200 && resData?.data?.url) {
          setItems(prev => prev.map((item, idx) => idx === i ? { ...item, image_url: resData.data.url } : item))
        }
      }
      Taro.showToast({ title: '白底图已生成', icon: 'success' })
    } catch (err) {
      console.error('生成白底图失败:', err)
      Taro.showToast({ title: '生成失败', icon: 'none' })
    } finally {
      setGeneratingBg(false)
    }
  }

  const handleSave = async () => {
    if (items.length === 0) return
    setSaving(true)
    try {
      for (const item of items) {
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
        console.log('保存衣物响应:', resData)
        if (resData?.code !== 200) {
          Taro.showToast({ title: `${item.name} 保存失败`, icon: 'none' })
          return
        }
      }
      Taro.showToast({ title: '已保存到衣橱', icon: 'success' })
      setTimeout(() => {
        Taro.navigateBack()
      }, 1500)
    } catch (err) {
      console.error('保存衣物失败:', err)
      Taro.showToast({ title: '保存失败', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <View className="min-h-screen bg-background">
      {/* 顶部 Header */}
      <View className="bg-background flex flex-row items-center justify-between px-4 border-b border-black" style={{ height: '48px' }}>
        <View onClick={() => Taro.navigateBack()} className="flex flex-row items-center" style={{ gap: '8px' }}>
          <ArrowLeft size={16} color="#000" />
          <Text className="title-heavy text-base">添加衣物</Text>
        </View>
        <Text className="subtitle-uppercase">ADD ITEM</Text>
      </View>

      <ScrollView scrollY style={{ height: 'calc(100vh - 48px - 72px)' }}>
        {/* 取景框/预览区 - Instagram风格1:1正方形 */}
        <View className="px-4 pt-4">
          <View className="viewfinder" style={{ paddingBottom: '100%' }}>
            <View className="absolute inset-0">
              {/* 四角对焦框 */}
              {!photoUrl && (
                <>
                  <View className="viewfinder-corner tl" />
                  <View className="viewfinder-corner tr" />
                  <View className="viewfinder-corner bl" />
                  <View className="viewfinder-corner br" />
                </>
              )}

              {photoUrl ? (
                <>
                  <Image src={photoUrl} mode="aspectFill" className="w-full h-full" />
                  {/* 重拍按钮 */}
                  <View
                    className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center"
                    onClick={handleRetake}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: '50%' }}
                  >
                    <X size={14} color="#fff" />
                  </View>
                </>
              ) : (
                <View className="w-full h-full flex flex-col items-center justify-center" style={{ gap: '12px' }}>
                  <Camera size={40} color="rgba(255,255,255,0.5)" />
                  <Text className="block text-sm blink-hint" style={{ color: 'rgba(255,255,255,0.5)' }}>对准衣物拍照或从相册选择</Text>
                </View>
              )}

              {/* 识别中遮罩 */}
              {recognizing && (
                <View className="absolute inset-0 flex flex-col items-center justify-center" style={{ gap: '8px', backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: '16px' }}>
                  <View className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <Text className="block text-xs font-medium tracking-wide text-white">AI 识别中...</Text>
                </View>
              )}
            </View>
          </View>

          {/* 拍照 & 相册按钮 - Instagram风格 */}
          {!photoUrl && (
            <View className="flex flex-row items-center justify-center mt-5" style={{ gap: '40px' }}>
              {/* 相册入口 */}
              <View
                className="w-11 h-11 border border-gray-300 rounded-xl overflow-hidden flex items-center justify-center"
                onClick={handleChooseFromAlbum}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f5' }}
              >
                <ImagePlus size={20} color="#000" />
              </View>
              {/* 快门按钮 */}
              <View className="shutter-btn" onClick={handleTakePhoto} />
              {/* 翻转相机占位 */}
              <View
                className="w-11 h-11 border border-gray-300 rounded-xl flex items-center justify-center"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f5f5f5' }}
              >
                <Camera size={20} color="#000" />
              </View>
            </View>
          )}
        </View>

        {/* AI识别结果区 */}
        {items.length > 0 && (
          <View className="px-4 mt-6">
            <View className="flex flex-row items-baseline mb-3" style={{ gap: '8px' }}>
              <Text className="inv-qty">{items.length}</Text>
              <Text className="subtitle-uppercase">识别结果</Text>
            </View>

            {items.map((item, index) => (
              <View key={index} className="inv-card mb-3">
                {/* 摘要行 */}
                <View
                  className="flex flex-row p-3"
                  style={{ gap: '12px' }}
                  onClick={() => toggleExpand(index)}
                >
                  {/* 左侧1:1商品图 */}
                  <View className="flex-shrink-0 border border-black overflow-hidden bg-white" style={{ width: '80px', height: '80px' }}>
                    <Image src={item.image_url} mode="aspectFill" style={{ width: '100%', height: '100%' }} />
                  </View>
                  {/* 右侧信息清单 */}
                  <View className="flex-1 min-w-0 flex flex-col justify-between py-1">
                    <View>
                      <Text className="subtitle-uppercase block" style={{ fontSize: '9px' }}>
                        {CATEGORY_SKU_MAP[item.category] || 'ITM'}
                      </Text>
                      <Text className="block text-sm font-bold mt-1" style={{ lineHeight: '1.3' }}>{item.name}</Text>
                    </View>
                    <View className="flex flex-wrap mt-2" style={{ gap: '4px' }}>
                      {item.color_tags.map((tag, i) => (
                        <Text key={i} className="pill-tag">{tag}</Text>
                      ))}
                      {item.season_tags.map((tag, i) => (
                        <Text key={`s${i}`} className="pill-tag">{tag}</Text>
                      ))}
                      {item.style_tags.map((tag, i) => (
                        <Text key={`y${i}`} className="pill-tag">{tag}</Text>
                      ))}
                    </View>
                    <Text className="sku-text block mt-1">SKU: {item.sku}</Text>
                  </View>
                  {/* 展开箭头 */}
                  <View className="flex items-center">
                    <ChevronDown
                      size={16}
                      color="#737373"
                      style={{ transform: item.expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}
                    />
                  </View>
                </View>

                {/* 展开编辑区 */}
                {item.expanded && (
                  <View className="border-t border-black border-opacity-10 p-3" style={{ gap: '10px', display: 'flex', flexDirection: 'column' }}>
                    <View className="flex flex-row items-center" style={{ gap: '8px' }}>
                      <Text className="text-xs font-medium text-gray-400" style={{ width: '48px' }}>品类</Text>
                      <View className="flex-1 bg-gray-50 rounded px-3 py-2">
                        <Text className="block text-xs">{CATEGORY_LABEL_MAP[item.category] || item.category}</Text>
                      </View>
                    </View>
                    <View className="flex flex-row items-center" style={{ gap: '8px' }}>
                      <Text className="text-xs font-medium text-gray-400" style={{ width: '48px' }}>名称</Text>
                      <View className="flex-1 bg-gray-50 rounded px-3 py-2">
                        <Text className="block text-xs">{item.name}</Text>
                      </View>
                    </View>
                    <View className="flex flex-row items-center" style={{ gap: '8px' }}>
                      <Text className="text-xs font-medium text-gray-400" style={{ width: '48px' }}>颜色</Text>
                      <View className="flex-1 bg-gray-50 rounded px-3 py-2">
                        <Text className="block text-xs">{item.color_tags.join('、')}</Text>
                      </View>
                    </View>
                    <View className="flex flex-row items-center" style={{ gap: '8px' }}>
                      <Text className="text-xs font-medium text-gray-400" style={{ width: '48px' }}>季节</Text>
                      <View className="flex-1 bg-gray-50 rounded px-3 py-2">
                        <Text className="block text-xs">{item.season_tags.join('、')}</Text>
                      </View>
                    </View>
                    <View className="flex flex-row items-center" style={{ gap: '8px' }}>
                      <Text className="text-xs font-medium text-gray-400" style={{ width: '48px' }}>风格</Text>
                      <View className="flex-1 bg-gray-50 rounded px-3 py-2">
                        <Text className="block text-xs">{item.style_tags.join('、')}</Text>
                      </View>
                    </View>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* 底部操作栏 */}
      {items.length > 0 && (
        <View
          style={{
            position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100,
            display: 'flex', flexDirection: 'row', gap: '12px',
            padding: '12px 16px', backgroundColor: '#fff', borderTop: '1px solid #000',
          }}
        >
          <View style={{ flex: 1 }}>
            <Button
              variant="outline"
              className="w-full h-11 border-black rounded-sm text-sm font-semibold"
              onClick={handleGenerateBg}
              disabled={generatingBg}
            >
              <ImageMinus size={16} color="#000" className="mr-1" />
              <Text className="text-sm font-semibold">{generatingBg ? '生成中...' : '生成白底图'}</Text>
            </Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button
              className="w-full h-11 bg-black text-white rounded-sm text-sm font-semibold"
              onClick={handleSave}
              disabled={saving}
            >
              <Check size={16} color="#fff" className="mr-1" />
              <Text className="text-sm font-semibold text-white">{saving ? '保存中...' : '保存到衣橱'}</Text>
            </Button>
          </View>
        </View>
      )}
    </View>
  )
}
