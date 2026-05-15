import { View, Text, Image } from '@tarojs/components'
import { useState } from 'react'
import Taro from '@tarojs/taro'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Camera, Loader, Check, X, Sparkles } from 'lucide-react-taro'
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


interface AiResult {
  category: string
  name: string
  color_tags: string[]
  season_tags: string[]
  style_tags: string[]
  description: string
}

export default function CameraPage() {
  const [originalImageUrl, setOriginalImageUrl] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [recognizing, setRecognizing] = useState(false)
  const [generatingProduct, setGeneratingProduct] = useState(false)
  const [aiResult, setAiResult] = useState<AiResult | null>(null)
  const [category, setCategory] = useState('')
  const [name, setName] = useState('')
  const [colorTags, setColorTags] = useState<string[]>([])
  const [seasonTags, setSeasonTags] = useState<string[]>([])
  const [styleTags, setStyleTags] = useState<string[]>([])
  const [brand, setBrand] = useState('')
  const [imageKey, setImageKey] = useState('')
  const [saving, setSaving] = useState(false)

  const handleTakePhoto = async () => {
    try {
      const res = await Taro.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: ['album', 'camera'],
      })
      const tempFilePath = res.tempFilePaths[0]
      console.log('选择图片路径:', tempFilePath)
      await uploadAndRecognize(tempFilePath)
    } catch (err) {
      console.error('选择图片失败:', err)
    }
  }

  const uploadAndRecognize = async (filePath: string) => {
    setUploading(true)
    try {
      // 1. 上传图片到对象存储
      const uploadRes = await Network.uploadFile({
        url: '/api/clothes/upload',
        filePath,
        name: 'file',
      })
      console.log('上传图片响应:', uploadRes.data)
      const uploadData = typeof uploadRes.data === 'string' ? JSON.parse(uploadRes.data) : uploadRes.data
      if (uploadData?.code === 200 && uploadData?.data) {
        const uploadedUrl = uploadData.data.url
        const uploadedKey = uploadData.data.key || ''
        setOriginalImageUrl(uploadedUrl)
        setImageUrl(uploadedUrl)
        setImageKey(uploadedKey)

        // 2. AI识别（含详细描述）
        setRecognizing(true)
        let recognizedDesc = ''
        let recognizedCategory = ''
        let recognizedName = ''
        try {
          const recRes = await Network.request({
            url: '/api/clothes/recognize',
            method: 'POST',
            data: { image_url: uploadedUrl },
          })
          console.log('AI识别响应:', recRes.data)
          if (recRes.data?.code === 200 && recRes.data?.data) {
            const result = recRes.data.data
            setAiResult(result)
            recognizedCategory = result.category || 'top'
            recognizedName = result.name || ''
            setCategory(recognizedCategory)
            setName(recognizedName)
            setColorTags(result.color_tags || [])
            setSeasonTags(result.season_tags || [])
            setStyleTags(result.style_tags || [])
            recognizedDesc = result.description || ''
          }
        } catch (err) {
          console.error('AI识别失败:', err)
          Taro.showToast({ title: 'AI识别失败，请手动填写', icon: 'none' })
        } finally {
          setRecognizing(false)
        }

        // 3. 生成白底商品图（基于AI识别结果，使用即时变量而非state）
        if (recognizedDesc || recognizedName) {
          await generateProductImage(recognizedDesc, recognizedCategory || 'top', recognizedName)
        } else {
          console.log('AI识别无描述，跳过白底图生成')
        }
      } else {
        Taro.showToast({ title: '上传失败', icon: 'none' })
      }
    } catch (err) {
      console.error('上传失败:', err)
      Taro.showToast({ title: '上传失败', icon: 'none' })
    } finally {
      setUploading(false)
    }
  }

  const generateProductImage = async (description: string, cat: string, itemName: string) => {
    setGeneratingProduct(true)
    try {
      const res = await Network.request({
        url: '/api/clothes/product-image',
        method: 'POST',
        data: { description, category: cat, name: itemName },
      })
      console.log('白底图生成响应:', res.data)
      if (res.data?.code === 200 && res.data?.data) {
        setImageUrl(res.data.data.url)
        setImageKey(res.data.data.key || '')
        Taro.showToast({ title: '白底图生成成功', icon: 'success' })
      }
    } catch (err) {
      console.error('白底图生成失败:', err)
      Taro.showToast({ title: '白底图生成失败，使用原图', icon: 'none' })
    } finally {
      setGeneratingProduct(false)
    }
  }

  const handleRegenerateProduct = () => {
    const desc = aiResult?.description || ''
    generateProductImage(desc, category, name)
  }

  const toggleTag = (tag: string, currentTags: string[], setTags: (t: string[]) => void) => {
    if (currentTags.includes(tag)) {
      setTags(currentTags.filter((t) => t !== tag))
    } else {
      setTags([...currentTags, tag])
    }
  }

  const handleSave = async () => {
    if (!imageUrl) {
      Taro.showToast({ title: '请先拍照', icon: 'none' })
      return
    }
    if (!category) {
      Taro.showToast({ title: '请选择品类', icon: 'none' })
      return
    }
    setSaving(true)
    try {
      const res = await Network.request({
        url: '/api/clothes',
        method: 'POST',
        data: {
          name: name || '未命名',
          category,
          image_url: imageUrl,
          image_key: imageKey,
          color_tags: colorTags,
          season_tags: seasonTags,
          style_tags: styleTags,
          brand,
        },
      })
      console.log('保存衣物响应:', res.data)
      if (res.data?.code === 200) {
        Taro.showToast({ title: '录入成功', icon: 'success' })
        setTimeout(() => Taro.navigateBack(), 1000)
      } else {
        Taro.showToast({ title: res.data?.msg || '保存失败', icon: 'none' })
      }
    } catch (err) {
      console.error('保存失败:', err)
      Taro.showToast({ title: '网络错误', icon: 'none' })
    } finally {
      setSaving(false)
    }
  }

  const resetForm = () => {
    setOriginalImageUrl('')
    setImageUrl('')
    setImageKey('')
    setAiResult(null)
    setCategory('')
    setName('')
    setColorTags([])
    setSeasonTags([])
    setStyleTags([])
    setBrand('')
  }

  return (
    <View className="min-h-screen bg-slate-50">
      {/* 拍照区域 */}
      <View className="px-4 pt-4">
        {!imageUrl && !uploading ? (
          <Card
            className="bg-white border-2 border-dashed border-slate-300 cursor-pointer"
            onClick={handleTakePhoto}
          >
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Camera size={40} color="#94A3B8" />
              <Text className="block text-sm text-slate-500 mt-3">点击拍照或从相册选择</Text>
            </CardContent>
          </Card>
        ) : (
          <View className="relative">
            <Image src={imageUrl} className="w-full aspect-square rounded-xl" mode="aspectFill" />
            {/* 删除按钮 */}
            <View
              className="absolute top-2 right-2 bg-black bg-opacity-40 rounded-full p-1"
              onClick={resetForm}
            >
              <X size={16} color="#FFFFFF" />
            </View>
            {/* 白底图生成中覆盖层 */}
            {generatingProduct && (
              <View className="absolute inset-0 bg-black bg-opacity-50 rounded-xl flex items-center justify-center">
                <View className="flex flex-col items-center">
                  <Sparkles size={32} color="#F97316" className="animate-pulse" />
                  <Text className="block text-white text-sm mt-2">AI生成白底商品图...</Text>
                  <Text className="block text-white text-xs mt-1 opacity-70">让衣橱更整洁</Text>
                </View>
              </View>
            )}
            {/* AI识别中覆盖层 */}
            {recognizing && (
              <View className="absolute inset-0 bg-black bg-opacity-30 rounded-xl flex items-center justify-center">
                <View className="flex flex-col items-center">
                  <Loader size={32} color="#FFFFFF" className="animate-spin" />
                  <Text className="block text-white text-sm mt-2">AI识别中...</Text>
                </View>
              </View>
            )}
            {/* 上传中覆盖层 */}
            {uploading && !recognizing && !generatingProduct && (
              <View className="absolute inset-0 bg-black bg-opacity-30 rounded-xl flex items-center justify-center">
                <View className="flex flex-col items-center">
                  <Loader size={32} color="#FFFFFF" className="animate-spin" />
                  <Text className="block text-white text-sm mt-2">上传中...</Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* 重新生成白底图按钮 */}
        {imageUrl && !generatingProduct && !recognizing && !uploading && (
          <View className="mt-2 flex flex-row items-center justify-between">
            <Text className="block text-xs text-slate-400">
              {originalImageUrl !== imageUrl ? '已生成白底商品图' : '原始照片'}
            </Text>
            <View
              className="flex flex-row items-center gap-1 bg-orange-50 px-3 py-1 rounded-full"
              onClick={handleRegenerateProduct}
            >
              <Sparkles size={12} color="#F97316" />
              <Text className="block text-xs text-orange-500">
                {originalImageUrl !== imageUrl ? '重新生成白底图' : '生成白底图'}
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* AI识别结果 + 编辑区域 */}
      {imageUrl && (
        <View className="px-4 pt-4">
          {aiResult && (
            <Card className="bg-orange-50 border-orange-200 mb-4">
              <CardContent className="p-3">
                <View className="flex flex-row items-center gap-2">
                  <Check size={16} color="#F97316" />
                  <Text className="block text-sm text-orange-700">
                    AI识别完成，已自动填入标签，可手动调整
                  </Text>
                </View>
              </CardContent>
            </Card>
          )}

          {/* 名称 */}
          <View className="mb-4">
            <Text className="block text-sm font-medium text-slate-700 mb-2">名称</Text>
            <View className="bg-white rounded-xl px-3 py-2">
              <Input
                className="w-full bg-transparent text-sm"
                placeholder="给这件衣物取个名字"
                value={name}
                onInput={(e) => setName(e.detail.value)}
              />
            </View>
          </View>

          {/* 品类选择 */}
          <View className="mb-4">
            <Text className="block text-sm font-medium text-slate-700 mb-2">品类</Text>
            <View className="flex flex-row flex-wrap gap-2">
              {CATEGORIES.map((cat) => (
                <Badge
                  key={cat.key}
                  className={`cursor-pointer ${category === cat.key ? 'bg-orange-500 text-white' : 'bg-white text-slate-600'}`}
                  onClick={() => setCategory(cat.key)}
                >
                  {cat.label}
                </Badge>
              ))}
            </View>
          </View>

          {/* 颜色标签 */}
          <View className="mb-4">
            <Text className="block text-sm font-medium text-slate-700 mb-2">颜色</Text>
            <View className="flex flex-row flex-wrap gap-2">
              {COLOR_OPTIONS.map((c) => (
                <Badge
                  key={c}
                  className={`cursor-pointer ${colorTags.includes(c) ? 'bg-orange-500 text-white' : 'bg-white text-slate-600'}`}
                  onClick={() => toggleTag(c, colorTags, setColorTags)}
                >
                  {c}
                </Badge>
              ))}
            </View>
          </View>

          {/* 季节标签 */}
          <View className="mb-4">
            <Text className="block text-sm font-medium text-slate-700 mb-2">季节</Text>
            <View className="flex flex-row flex-wrap gap-2">
              {SEASON_OPTIONS.map((s) => (
                <Badge
                  key={s}
                  className={`cursor-pointer ${seasonTags.includes(s) ? 'bg-orange-500 text-white' : 'bg-white text-slate-600'}`}
                  onClick={() => toggleTag(s, seasonTags, setSeasonTags)}
                >
                  {s}
                </Badge>
              ))}
            </View>
          </View>

          {/* 风格标签 */}
          <View className="mb-4">
            <Text className="block text-sm font-medium text-slate-700 mb-2">风格</Text>
            <View className="flex flex-row flex-wrap gap-2">
              {STYLE_OPTIONS.map((s) => (
                <Badge
                  key={s}
                  className={`cursor-pointer ${styleTags.includes(s) ? 'bg-orange-500 text-white' : 'bg-white text-slate-600'}`}
                  onClick={() => toggleTag(s, styleTags, setStyleTags)}
                >
                  {s}
                </Badge>
              ))}
            </View>
          </View>

          {/* 品牌 */}
          <View className="mb-4">
            <Text className="block text-sm font-medium text-slate-700 mb-2">品牌（选填）</Text>
            <View className="bg-white rounded-xl px-3 py-2">
              <Input
                className="w-full bg-transparent text-sm"
                placeholder="如：UNIQLO"
                value={brand}
                onInput={(e) => setBrand(e.detail.value)}
              />
            </View>
          </View>

          {/* 保存按钮 */}
          <Button
            className="w-full bg-orange-500 text-white rounded-xl py-3 mb-6"
            onClick={handleSave}
            disabled={saving || generatingProduct || !category}
          >
            {saving ? '保存中...' : '保存到衣橱'}
          </Button>
        </View>
      )}
    </View>
  )
}
