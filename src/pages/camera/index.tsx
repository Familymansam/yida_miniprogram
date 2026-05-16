import { View, Text, Image, ScrollView } from '@tarojs/components'
import { useState } from 'react'
import Taro from '@tarojs/taro'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Camera, Loader, Sparkles, Shirt, Save, RotateCw } from 'lucide-react-taro'
import { Network } from '@/network'

const CATEGORIES = [
  { key: 'top', label: '上装' },
  { key: 'bottom', label: '下装' },
  { key: 'outerwear', label: '外套' },
  { key: 'shoes', label: '鞋子' },
  { key: 'bag', label: '包袋' },
  { key: 'accessory', label: '配饰' },
]

const COLOR_OPTIONS = ['黑', '白', '灰', '红', '蓝', '绿', '黄', '棕', '粉', '紫', '米', '卡其']
const SEASON_OPTIONS = ['春', '夏', '秋', '冬', '四季']
const STYLE_OPTIONS = ['休闲', '正式', '运动', '街头', '优雅', '甜美', '复古', '简约']

interface ClothingItem {
  id: number
  category: string
  name: string
  color_tags: string[]
  season_tags: string[]
  style_tags: string[]
  description: string
  productImageUrl: string
  productImageKey: string
  isGenerating: boolean
}

let itemIdCounter = 0

export default function CameraPage() {
  const [uploadedImageUrl, setUploadedImageUrl] = useState('')
  const [uploadedImageKey, setUploadedImageKey] = useState('')
  const [items, setItems] = useState<ClothingItem[]>([])
  const [isRecognizing, setIsRecognizing] = useState(false)
  const [isGeneratingAll, setIsGeneratingAll] = useState(false)
  const [isSavingAll, setIsSavingAll] = useState(false)

  const isH5 = Taro.getEnv() === Taro.ENV_TYPE.WEB

  const handleTakePhoto = async () => {
    if (isH5) {
      // H5端：使用原生input选择文件
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'image/*'
      input.onchange = (e: any) => {
        const file = e.target.files?.[0]
        if (file) {
          uploadImageH5(file)
        }
      }
      input.click()
      return
    }

    // 小程序端
    try {
      const res: any = await Taro.chooseImage({ count: 1, sourceType: ['camera', 'album'] })
      console.log('[ChooseImage] 选择图片结果:', res)
      const tempFilePath = res.tempFilePaths?.[0]
      if (!tempFilePath) {
        Taro.showToast({ title: '未获取到图片', icon: 'none' })
        return
      }
      await uploadImageMiniapp(tempFilePath)
    } catch (error) {
      console.error('[ChooseImage] 选择图片失败:', error)
    }
  }

  const uploadImageH5 = async (file: File) => {
    try {
      Taro.showLoading({ title: '上传中...' })
      console.log('[UploadH5] 开始上传, file:', file.name, file.size, file.type)

      // H5端手动构建FormData，绕过Service Worker拦截
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch('/api/clothes/upload', {
        method: 'POST',
        body: formData,
        headers: {
          'X-User-Id': Taro.getStorageSync('user_id') || '',
        },
      })

      console.log('[UploadH5] fetch状态:', res.status, res.statusText)
      const data = await res.json()
      console.log('[UploadH5] 响应数据:', data)
      Taro.hideLoading()

      if (data && data.code === 200) {
        setUploadedImageUrl(data.data.url)
        setUploadedImageKey(data.data.key)
        setItems([])
        Taro.showToast({ title: '上传成功，开始识别', icon: 'success' })
        await recognizeAllItems(data.data.url)
      } else {
        Taro.showToast({ title: data?.msg || '上传失败', icon: 'none' })
      }
    } catch (error) {
      Taro.hideLoading()
      console.error('[UploadH5] 上传失败:', error)
      Taro.showToast({ title: '上传失败，请重试', icon: 'none' })
    }
  }

  const uploadImageMiniapp = async (tempFilePath: string) => {
    try {
      Taro.showLoading({ title: '上传中...' })
      console.log('[UploadMiniapp] 开始上传, tempFilePath:', tempFilePath)
      const uploadRes: any = await Network.uploadFile({
        url: '/api/clothes/upload',
        filePath: tempFilePath,
        name: 'file',
      })

      console.log('[UploadMiniapp] uploadFile 原始响应:', uploadRes)
      console.log('[UploadMiniapp] data类型:', typeof uploadRes.data)
      console.log('[UploadMiniapp] data内容:', uploadRes.data)

      let data: any
      if (typeof uploadRes.data === 'string') {
        data = JSON.parse(uploadRes.data)
      } else {
        data = uploadRes.data
      }
      console.log('[UploadMiniapp] 解析后数据:', data)
      Taro.hideLoading()

      if (data && data.code === 200) {
        setUploadedImageUrl(data.data.url)
        setUploadedImageKey(data.data.key)
        setItems([])
        Taro.showToast({ title: '上传成功，开始识别', icon: 'success' })
        await recognizeAllItems(data.data.url)
      } else {
        Taro.showToast({ title: data?.msg || '上传失败', icon: 'none' })
      }
    } catch (error) {
      Taro.hideLoading()
      console.error('[UploadMiniapp] 上传失败:', error)
      Taro.showToast({ title: '上传失败，请重试', icon: 'none' })
    }
  }

  const recognizeAllItems = async (imageUrl: string) => {
    setIsRecognizing(true)
    try {
      console.log('识别图片:', imageUrl)
      const res: any = await Network.request({
        url: '/api/clothes/recognize',
        method: 'POST',
        data: { image_url: imageUrl },
      })
      console.log('AI识别响应:', JSON.stringify(res))
      const resData = res.data as any
      console.log('AI识别 resData:', JSON.stringify(resData))

      if (resData?.code === 200 && Array.isArray(resData.data)) {
        const recognized = resData.data.map((item: any) => ({
          id: ++itemIdCounter,
          category: item.category || 'top',
          name: item.name || '未命名衣物',
          color_tags: item.color_tags || [],
          season_tags: item.season_tags || [],
          style_tags: item.style_tags || [],
          description: item.description || '',
          productImageUrl: '',
          productImageKey: '',
          isGenerating: false,
        }))
        setItems(recognized)
        Taro.showToast({
          title: `识别出 ${recognized.length} 件衣物`,
          icon: 'success',
        })
      } else {
        Taro.showToast({ title: '识别失败', icon: 'none' })
      }
    } catch (error) {
      console.error('AI识别失败:', error)
      Taro.showToast({ title: '识别失败', icon: 'none' })
    } finally {
      setIsRecognizing(false)
    }
  }

  const generateProductImage = async (itemId: number) => {
    const item = items.find((i) => i.id === itemId)
    if (!item) return

    updateItem(itemId, { isGenerating: true })

    try {
      const res: any = await Network.request({
        url: '/api/clothes/product-image',
        method: 'POST',
        data: {
          description: item.description,
          category: item.category,
          name: item.name,
        },
      })
      console.log('白底图生成响应:', JSON.stringify(res))
      const resData = res.data as any

      if (resData?.code === 200 && resData.data) {
        updateItem(itemId, {
          productImageUrl: resData.data.url,
          productImageKey: resData.data.key,
          isGenerating: false,
        })
      } else {
        Taro.showToast({ title: resData?.msg || '生成失败', icon: 'none' })
        updateItem(itemId, { isGenerating: false })
      }
    } catch (error) {
      console.error('白底图生成失败:', error)
      Taro.showToast({ title: '生成失败', icon: 'none' })
      updateItem(itemId, { isGenerating: false })
    }
  }

  const generateAllProductImages = async () => {
    const pendingItems = items.filter((i) => !i.productImageUrl && !i.isGenerating)
    if (pendingItems.length === 0) {
      Taro.showToast({ title: '所有衣物已生成白底图', icon: 'none' })
      return
    }

    setIsGeneratingAll(true)
    Taro.showToast({ title: `正在生成 ${pendingItems.length} 件白底图...`, icon: 'loading' })

    await Promise.all(pendingItems.map((item) => generateProductImage(item.id)))

    setIsGeneratingAll(false)
    Taro.showToast({ title: '白底图生成完成', icon: 'success' })
  }

  const updateItem = (id: number, updates: Partial<ClothingItem>) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item)),
    )
  }

  const toggleTag = (id: number, type: 'color' | 'season' | 'style', tag: string) => {
    const item = items.find((i) => i.id === id)
    if (!item) return

    const field = type === 'color' ? 'color_tags' : type === 'season' ? 'season_tags' : 'style_tags'
    const current = item[field]
    const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]
    updateItem(id, { [field]: next })
  }

  const saveAllItems = async () => {
    if (items.length === 0) {
      Taro.showToast({ title: '没有衣物可保存', icon: 'none' })
      return
    }

    const itemsWithoutImage = items.filter((i) => !i.productImageUrl)
    if (itemsWithoutImage.length > 0) {
      Taro.showModal({
        title: '提示',
        content: `有 ${itemsWithoutImage.length} 件衣物未生成白底图，是否继续保存？`,
        success: (res) => {
          if (res.confirm) {
            doSaveAll()
          }
        },
      })
      return
    }

    await doSaveAll()
  }

  const doSaveAll = async () => {
    setIsSavingAll(true)
    try {
      const payload = items.map((item) => ({
        name: item.name,
        category: item.category,
        image_url: item.productImageUrl || uploadedImageUrl,
        image_key: item.productImageKey || uploadedImageKey,
        color_tags: item.color_tags,
        season_tags: item.season_tags,
        style_tags: item.style_tags,
        brand: '',
      }))

      console.log('批量保存请求:', payload)
      const res: any = await Network.request({
        url: '/api/clothes/batch',
        method: 'POST',
        data: { items: payload },
      })
      console.log('批量保存响应:', JSON.stringify(res))
      const resData = res.data as any

      if (resData?.code === 200) {
        const created = resData.data?.created?.length || 0
        const errors = resData.data?.errors?.length || 0
        Taro.showToast({
          title: `保存成功 ${created} 件${errors > 0 ? `，失败 ${errors} 件` : ''}`,
          icon: 'success',
        })
        // 清空当前状态
        setUploadedImageUrl('')
        setUploadedImageKey('')
        setItems([])
        // 跳转到衣橱页
        setTimeout(() => {
          Taro.switchTab({ url: '/pages/wardrobe/index' })
        }, 1500)
      } else {
        Taro.showToast({ title: resData?.msg || '保存失败', icon: 'none' })
      }
    } catch (error) {
      console.error('保存失败:', error)
      Taro.showToast({ title: '保存失败', icon: 'none' })
    } finally {
      setIsSavingAll(false)
    }
  }

  return (
    <View className="min-h-screen bg-background">
      <ScrollView scrollY className="pb-24">
        {/* 头部 */}
        <View className="bg-primary px-5 pt-12 pb-6">
          <Text className="block text-2xl font-bold text-primary-foreground">拍照录入</Text>
          <Text className="block text-sm text-primary-foreground mt-1" style={{ opacity: 0.7 }}>
            拍照或从相册选择，AI自动识别所有服饰单品
          </Text>
        </View>

        {/* 上传区域 */}
        {!uploadedImageUrl && (
          <View className="p-5">
            <View
              className="border-2 border-dashed border-border rounded-2xl p-8 flex flex-col items-center justify-center gap-3 bg-card"
              onClick={handleTakePhoto}
            >
              <Camera size={48} color="#F97316" />
              <Text className="block text-base font-semibold text-foreground">点击拍照或选择图片</Text>
              <Text className="block text-xs text-muted-foreground">支持识别图中多件衣物</Text>
            </View>
          </View>
        )}

        {/* 已上传图片预览 */}
        {uploadedImageUrl && (
          <View className="p-4">
            <Text className="block text-sm font-semibold text-foreground mb-3">原图预览</Text>
            <View className="relative rounded-xl overflow-hidden bg-card">
              <Image
                src={uploadedImageUrl}
                mode="aspectFit"
                className="w-full h-48"
              />
              <View
                className="absolute top-2 right-2 rounded-full p-2" style={{ backgroundColor: 'rgba(0,0,0,0.6)' }}
                onClick={() => {
                  setUploadedImageUrl('')
                  setUploadedImageKey('')
                  setItems([])
                }}
              >
                <Text className="block text-white text-xs px-1">重新上传</Text>
              </View>
            </View>
          </View>
        )}

        {/* 识别中 */}
        {isRecognizing && (
          <View className="flex flex-col items-center justify-center py-12 gap-3">
            <Loader size={32} color="#F97316" className="animate-spin" />
            <Text className="block text-base text-foreground">AI正在识别图中的所有服饰单品...</Text>
          </View>
        )}

        {/* 识别结果 */}
        {items.length > 0 && (
          <View className="px-4">
            <View className="flex items-center justify-between mb-3">
              <Text className="block text-lg font-bold text-foreground">
                识别出 {items.length} 件衣物
              </Text>
              <Text className="block text-xs text-muted-foreground">可编辑每件衣物的信息</Text>
            </View>

            {items.map((item) => (
              <Card key={item.id} className="mb-4 border-border">
                <CardContent className="p-4">
                  {/* 白底图区域 */}
                  <View className="flex gap-4 mb-4">
                    <View className="w-28 h-28 rounded-xl bg-muted flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {item.productImageUrl ? (
                        <Image
                          src={item.productImageUrl}
                          mode="aspectFit"
                          className="w-full h-full"
                        />
                      ) : item.isGenerating ? (
                        <View className="flex flex-col items-center gap-1">
                          <Loader size={20} color="#F97316" className="animate-spin" />
                          <Text className="block text-xs text-muted-foreground">生成中</Text>
                        </View>
                      ) : (
                        <View className="flex flex-col items-center gap-1">
                          <Shirt size={24} color="#999999" />
                          <Text className="block text-xs text-muted-foreground">未生成</Text>
                        </View>
                      )}
                    </View>

                    <View className="flex-1 min-w-0">
                      {/* 名称 */}
                      <View className="mb-2">
                        <Text className="block text-xs text-muted-foreground mb-1">衣物名称</Text>
                        <View className="bg-muted rounded-lg px-3 py-2">
                          <Input
                            className="w-full bg-transparent text-sm"
                            value={item.name}
                            onInput={(e) => updateItem(item.id, { name: e.detail.value })}
                            placeholder="输入名称"
                          />
                        </View>
                      </View>

                      {/* 品类 */}
                      <View className="mb-2">
                        <Text className="block text-xs text-muted-foreground mb-1">品类</Text>
                        <View style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '6px' }}>
                          {CATEGORIES.map((cat) => (
                            <View
                              key={cat.key}
                              onClick={() => updateItem(item.id, { category: cat.key })}
                              className={`px-3 py-1 rounded-full text-xs ${
                                item.category === cat.key
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-muted text-muted-foreground'
                              }`}
                            >
                              <Text className="block">{cat.label}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* 颜色标签 */}
                  <View className="mb-3">
                    <Text className="block text-xs text-muted-foreground mb-1">颜色</Text>
                    <View style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '6px' }}>
                      {COLOR_OPTIONS.map((color) => (
                        <View
                          key={color}
                          onClick={() => toggleTag(item.id, 'color', color)}
                          className={`px-3 py-1 rounded-full text-xs border ${
                            item.color_tags.includes(color)
                              ? 'bg-orange-500 text-white border-orange-500'
                              : 'bg-background text-foreground border-border'
                          }`}
                        >
                          <Text className="block">{color}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* 季节标签 */}
                  <View className="mb-3">
                    <Text className="block text-xs text-muted-foreground mb-1">季节</Text>
                    <View style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '6px' }}>
                      {SEASON_OPTIONS.map((season) => (
                        <View
                          key={season}
                          onClick={() => toggleTag(item.id, 'season', season)}
                          className={`px-3 py-1 rounded-full text-xs border ${
                            item.season_tags.includes(season)
                              ? 'bg-orange-500 text-white border-orange-500'
                              : 'bg-background text-foreground border-border'
                          }`}
                        >
                          <Text className="block">{season}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* 风格标签 */}
                  <View className="mb-3">
                    <Text className="block text-xs text-muted-foreground mb-1">风格</Text>
                    <View style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '6px' }}>
                      {STYLE_OPTIONS.map((style) => (
                        <View
                          key={style}
                          onClick={() => toggleTag(item.id, 'style', style)}
                          className={`px-3 py-1 rounded-full text-xs border ${
                            item.style_tags.includes(style)
                              ? 'bg-orange-500 text-white border-orange-500'
                              : 'bg-background text-foreground border-border'
                          }`}
                        >
                          <Text className="block">{style}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* 生成白底图按钮 */}
                  {!item.productImageUrl && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full mt-2"
                      disabled={item.isGenerating}
                      onClick={() => generateProductImage(item.id)}
                    >
                      {item.isGenerating ? (
                        <>
                          <Loader size={14} color="#F97316" className="animate-spin mr-1" />
                          <Text>生成中...</Text>
                        </>
                      ) : (
                        <>
                          <Sparkles size={14} color="#F97316" className="mr-1" />
                          <Text>生成白底图</Text>
                        </>
                      )}
                    </Button>
                  )}

                  {item.productImageUrl && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full mt-2"
                      disabled={item.isGenerating}
                      onClick={() => generateProductImage(item.id)}
                    >
                      <RotateCw size={14} color="#F97316" className="mr-1" />
                      <Text>重新生成白底图</Text>
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </View>
        )}

        {/* 底部占位 */}
        <View className="h-8" />
      </ScrollView>

      {/* 底部固定操作栏 */}
      {items.length > 0 && (
        <View
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            display: 'flex',
            flexDirection: 'row',
            gap: '12px',
            padding: '12px 16px',
            backgroundColor: '#fff',
            borderTop: '1px solid #e5e5e5',
            zIndex: 100,
          }}
        >
          <View style={{ flex: 1 }}>
            <Button
              variant="outline"
              className="w-full"
              disabled={isGeneratingAll}
              onClick={generateAllProductImages}
            >
              {isGeneratingAll ? (
                <>
                  <Loader size={16} color="#F97316" className="animate-spin mr-1" />
                  <Text>生成中...</Text>
                </>
              ) : (
                <>
                  <Sparkles size={16} color="#F97316" className="mr-1" />
                  <Text>生成全部白底图</Text>
                </>
              )}
            </Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button
              className="w-full bg-primary"
              disabled={isSavingAll}
              onClick={saveAllItems}
            >
              {isSavingAll ? (
                <>
                  <Loader size={16} color="#fff" className="animate-spin mr-1" />
                  <Text className="text-primary-foreground">保存中...</Text>
                </>
              ) : (
                <>
                  <Save size={16} color="#fff" className="mr-1" />
                  <Text className="text-primary-foreground">
                    保存全部({items.length}件)
                  </Text>
                </>
              )}
            </Button>
          </View>
        </View>
      )}
    </View>
  )
}
