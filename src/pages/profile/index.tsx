import { View, Text, Video } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Info, Camera, ImagePlus, RefreshCw, Moon, BookOpen, Dumbbell, Smile } from 'lucide-react-taro'
import { Network } from '@/network'
import './index.css'

interface WardrobeStats {
  total: number
  by_category: Record<string, number>
}

interface AvatarData {
  avatar_image_url: string | null
  avatar_video_url: string | null
  avatar_action: string
}

const CATEGORY_CONFIG: Record<string, { label: string; sku: string }> = {
  top: { label: "上装", sku: "TOP" },
  bottom: { label: "下装", sku: "BTM" },
  outerwear: { label: "外套", sku: "OUT" },
  shoes: { label: "鞋履", sku: "SHO" },
  bag: { label: "包袋", sku: "BAG" },
  accessory: { label: "配饰", sku: "ACC" },
}

const ACTION_CONFIG = [
  { key: "sleeping", label: "睡觉", Icon: Moon },
  { key: "reading", label: "阅读", Icon: BookOpen },
  { key: "yoga", label: "瑜伽", Icon: Dumbbell },
  { key: "idle", label: "发呆", Icon: Smile },
]

export default function ProfilePage() {
  const [stats, setStats] = useState<WardrobeStats | null>(null)
  const [gender, setGender] = useState<string>("male")
  const [age, setAge] = useState<string>("18-25")
  const [occupation, setOccupation] = useState<string>("professional")
  const [style, setStyle] = useState<string>("minimal")
  const [showAvatarInfo, setShowAvatarInfo] = useState(false)
  const [avatar, setAvatar] = useState<AvatarData | null>(null)
  const [generating, setGenerating] = useState(false)
  const [generateProgress, setGenerateProgress] = useState("")
  const [showActionSheet, setShowActionSheet] = useState(false)
  const [activeAction, setActiveAction] = useState<string>("idle")
  const [videoGenerating, setVideoGenerating] = useState(false)

  const fetchStats = useCallback(async () => {
    try {
      const res = await Network.request({ url: "/api/clothes/stats" })
      console.log("衣橱统计响应:", res.data)
      if (res.data?.code === 200 && res.data?.data) {
        setStats(res.data.data)
      }
    } catch (err) {
      console.error("获取统计失败:", err)
    }
  }, [])

  const fetchAvatar = useCallback(async () => {
    try {
      const res = await Network.request({ url: "/api/avatar" })
      console.log("虚拟形象响应:", res.data)
      if (res.data?.code === 200 && res.data?.data) {
        setAvatar(res.data.data)
        setActiveAction(res.data.data.avatar_action || "idle")
      }
    } catch (err) {
      console.error("获取虚拟形象失败:", err)
    }
  }, [])

  useDidShow(() => {
    fetchStats()
    fetchAvatar()
  })

  // 上传照片并生成虚拟形象（两步：先快速上传照片，再调用生成接口）
  const handleCreateAvatar = async (sourceType: 'camera' | 'album') => {
    setShowActionSheet(false)
    try {
      const chooseRes = await Taro.chooseImage({
        count: 1,
        sizeType: ['compressed'],
        sourceType: [sourceType],
      })
      const tempFilePath = chooseRes.tempFilePaths[0]
      if (!tempFilePath) return

      setGenerating(true)

      // Step 1: 快速上传照片到 TOS（uploadFile 短超时，仅上传）
      setGenerateProgress("上传照片中...")
      const uploadRes = await Network.uploadFile({
        url: '/api/avatar/upload-photo',
        filePath: tempFilePath,
        name: 'file',
      })
      console.log("照片上传结果:", uploadRes.data)
      const uploadData = typeof uploadRes.data === 'string' ? JSON.parse(uploadRes.data) : uploadRes.data

      if (uploadData?.code !== 200 || !uploadData?.data?.photo_url) {
        Taro.showToast({ title: uploadData?.msg || "照片上传失败", icon: "error" })
        setGenerating(false)
        setGenerateProgress("")
        return
      }
      const photoUrl = uploadData.data.photo_url

      // Step 2: 用照片 URL 调用生成接口（request 超时更长，支持 AI 生成等待）
      setGenerateProgress("生成虚拟形象中...")
      const createRes = await Network.request({
        url: '/api/avatar/create',
        method: 'POST',
        data: { photo_url: photoUrl },
      })
      console.log("生成形象结果:", createRes.data)
      const resultData = createRes.data

      if (resultData?.code === 200 && resultData?.data) {
        setAvatar(resultData.data)
        setActiveAction(resultData.data.avatar_action || "idle")
        Taro.showToast({ title: "形象生成成功", icon: "success" })
      } else {
        Taro.showToast({ title: resultData?.msg || "生成失败", icon: "error" })
      }
    } catch (err) {
      console.error("创建虚拟形象失败:", err)
      Taro.showToast({ title: "操作失败", icon: "error" })
    } finally {
      setGenerating(false)
      setGenerateProgress("")
    }
  }

  // 切换动作
  const handleSwitchAction = async (action: string) => {
    if (action === activeAction || videoGenerating) return

    setVideoGenerating(true)
    setActiveAction(action)

    try {
      const res = await Network.request({
        url: "/api/avatar/action",
        method: "POST",
        data: { action },
      })
      console.log("切换动作结果:", res.data)

      if (res.data?.code === 200 && res.data?.data) {
        setAvatar(res.data.data)
        Taro.showToast({ title: "动作切换成功", icon: "success", duration: 1000 })
      } else {
        Taro.showToast({ title: res.data?.msg || "切换失败", icon: "error" })
        setActiveAction(avatar?.avatar_action || "idle")
      }
    } catch (err) {
      console.error("切换动作失败:", err)
      Taro.showToast({ title: "切换失败", icon: "error" })
      setActiveAction(avatar?.avatar_action || "idle")
    } finally {
      setVideoGenerating(false)
    }
  }

  const currentMonth = new Date().getMonth() + 1

  return (
    <View className="min-h-screen bg-white pb-16">
      {/* ===== 用户信息区 ===== */}
      <View className="px-4 pt-6 pb-6">
        <Text className="block title-heavy text-4xl mb-5">PROFILE</Text>

        {/* 用户头像 + 昵称 */}
        <View className="flex flex-row items-center gap-3 mb-5">
          <View className="w-12 h-12 rounded-full border border-black flex items-center justify-center">
            <Text className="text-base font-bold">初</Text>
          </View>
          <View>
            <Text className="block text-sm font-semibold">小初</Text>
            <Text className="block sku-text">SKU-USR-0042 · LV.3</Text>
          </View>
        </View>

        {/* 虚拟人物展示区 */}
        <View className="inv-card relative overflow-hidden" style={{ height: "320px" }}>
          {avatar?.avatar_video_url ? (
            <Video
              src={avatar.avatar_video_url}
              autoplay
              loop
              muted
              controls={false}
              showFullscreenBtn={false}
              showPlayBtn={false}
              showCenterPlayBtn={false}
              enableProgressGesture={false}
              objectFit="contain"
              className="w-full h-full"
            />
          ) : avatar?.avatar_image_url ? (
            <View className="w-full h-full bg-gray-50 flex items-center justify-center">
              <Text className="block text-sm text-gray-400">视频生成中...</Text>
            </View>
          ) : generating ? (
            <View className="w-full h-full bg-gray-50 flex items-center justify-center">
              <View className="flex flex-col items-center gap-3">
                <RefreshCw size={24} color="#999" className="animate-spin" />
                <Text className="block text-sm text-gray-500">{generateProgress}</Text>
              </View>
            </View>
          ) : (
            <View
              className="w-full h-full bg-gray-50 flex flex-col items-center justify-center gap-3"
              onClick={() => setShowActionSheet(true)}
            >
              <View className="w-12 h-12 rounded-full border border-dashed border-gray-400 flex items-center justify-center">
                <Camera size={20} color="#999" />
              </View>
              <Text className="block text-sm text-gray-500">点击创建虚拟人物</Text>
            </View>
          )}

          {/* Info 按钮 */}
          <View
            className="absolute bottom-3 right-3 w-8 h-8 bg-white border border-black rounded-sm flex items-center justify-center"
            onClick={() => setShowAvatarInfo(!showAvatarInfo)}
          >
            <Info size={16} color="#000" />
          </View>
          <Text className="block sku-text absolute bottom-3 left-3">
            {avatar?.avatar_image_url ? "AVATAR-GEN-001" : "AVATAR-NONE"}
          </Text>
          {showAvatarInfo && (
            <View className="absolute bottom-12 right-3 bg-white border border-black p-3 rounded-sm" style={{ width: "180px" }}>
              <Text className="block text-xs">上传一张照片，AI将生成你的专属虚拟人物，可切换多种待机动作</Text>
            </View>
          )}
        </View>

        {/* 动作切换按钮 */}
        {avatar?.avatar_video_url && (
          <View className="flex flex-row justify-center gap-4 mt-4">
            {ACTION_CONFIG.map(({ key, label, Icon }) => (
              <View
                key={key}
                className={`flex flex-col items-center gap-1 px-3 py-2 rounded-sm border ${activeAction === key ? "border-black bg-black" : "border-gray-300"}`}
                onClick={() => handleSwitchAction(key)}
              >
                <Icon size={16} color={activeAction === key ? "#fff" : "#000"} />
                <Text className="block text-xs font-semibold" style={{ color: activeAction === key ? "#fff" : "#000" }}>
                  {videoGenerating && activeAction === key ? "..." : label}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* 重新生成按钮 */}
        {avatar?.avatar_image_url && !generating && (
          <View
            className="mt-3 py-3 border border-black rounded-sm flex flex-row items-center justify-center gap-2"
            onClick={() => setShowActionSheet(true)}
          >
            <RefreshCw size={14} color="#000" />
            <Text className="block text-xs font-semibold">重新生成虚拟人物</Text>
          </View>
        )}
      </View>

      {/* ===== ActionSheet: 选择照片来源 ===== */}
      {showActionSheet && (
        <View className="action-sheet-mask" onClick={() => setShowActionSheet(false)}>
          <View className="action-sheet" onClick={(e) => e.stopPropagation()}>
            <View
              className="action-sheet-item"
              onClick={() => handleCreateAvatar("camera")}
            >
              <Camera size={18} color="#000" className="mr-3" />
              <Text className="block text-sm font-semibold">拍照</Text>
            </View>
            <View className="border-t border-gray-200 mx-4" />
            <View
              className="action-sheet-item"
              onClick={() => handleCreateAvatar("album")}
            >
              <ImagePlus size={18} color="#000" className="mr-3" />
              <Text className="block text-sm font-semibold">从相册选择</Text>
            </View>
            <View className="border-t border-gray-200 mx-4" />
            <View
              className="action-sheet-item"
              onClick={() => setShowActionSheet(false)}
            >
              <Text className="block text-sm text-gray-500">取消</Text>
            </View>
          </View>
        </View>
      )}

      {/* ===== 身份标签设置 ===== */}
      <View className="px-4 pb-6">
        <Text className="block subtitle-uppercase mb-4">IDENTITY TAGS</Text>

        <View className="inv-card">
          {/* 性别 */}
          <View className="px-4 py-3">
            <View className="flex flex-row items-center justify-between mb-3">
              <Text className="block text-xs font-medium text-gray-500">性别</Text>
              <Text className="block sku-text">TAG-GND</Text>
            </View>
            <View className="flex flex-row gap-2">
              <View
                className={`tag-btn ${gender === "male" ? "is-active" : ""}`}
                onClick={() => setGender("male")}
              >
                <Text className="block text-xs font-semibold" style={{ color: gender === "male" ? "#fff" : "#000" }}>男</Text>
              </View>
              <View
                className={`tag-btn ${gender === "female" ? "is-active" : ""}`}
                onClick={() => setGender("female")}
              >
                <Text className="block text-xs font-semibold" style={{ color: gender === "female" ? "#fff" : "#000" }}>女</Text>
              </View>
            </View>
          </View>

          <View className="border-t border-black mx-4" />

          {/* 年龄段 */}
          <View className="px-4 py-3">
            <View className="flex flex-row items-center justify-between mb-3">
              <Text className="block text-xs font-medium text-gray-500">年龄段</Text>
              <Text className="block sku-text">TAG-AGE</Text>
            </View>
            <View className="flex flex-row gap-2 flex-wrap">
              {["18-25", "26-35", "36-45", "45+"].map((v) => (
                <View
                  key={v}
                  className={`tag-btn ${age === v ? "is-active" : ""}`}
                  onClick={() => setAge(v)}
                >
                  <Text className="block text-xs font-semibold" style={{ color: age === v ? "#fff" : "#000" }}>{v}</Text>
                </View>
              ))}
            </View>
          </View>

          <View className="border-t border-black mx-4" />

          {/* 职业 */}
          <View className="px-4 py-3">
            <View className="flex flex-row items-center justify-between mb-3">
              <Text className="block text-xs font-medium text-gray-500">职业</Text>
              <Text className="block sku-text">TAG-OCP</Text>
            </View>
            <View className="flex flex-row gap-2 flex-wrap">
              {[
                { value: "student", label: "学生" },
                { value: "professional", label: "职场" },
                { value: "freelancer", label: "自由职业" },
                { value: "other", label: "其他" },
              ].map((item) => (
                <View
                  key={item.value}
                  className={`tag-btn ${occupation === item.value ? "is-active" : ""}`}
                  onClick={() => setOccupation(item.value)}
                >
                  <Text className="block text-xs font-semibold" style={{ color: occupation === item.value ? "#fff" : "#000" }}>{item.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <View className="border-t border-black mx-4" />

          {/* 风格偏好 */}
          <View className="px-4 py-3">
            <View className="flex flex-row items-center justify-between mb-3">
              <Text className="block text-xs font-medium text-gray-500">风格偏好</Text>
              <Text className="block sku-text">TAG-STY</Text>
            </View>
            <View className="flex flex-row gap-2 flex-wrap">
              {[
                { value: "minimal", label: "极简" },
                { value: "street", label: "街头" },
                { value: "business", label: "商务" },
                { value: "casual", label: "休闲" },
                { value: "sport", label: "运动" },
              ].map((item) => (
                <View
                  key={item.value}
                  className={`tag-btn ${style === item.value ? "is-active" : ""}`}
                  onClick={() => setStyle(item.value)}
                >
                  <Text className="block text-xs font-semibold" style={{ color: style === item.value ? "#fff" : "#000" }}>{item.label}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>

      {/* ===== 衣橱统计 ===== */}
      <View className="px-4 pb-6">
        <Text className="block subtitle-uppercase mb-4">WARDROBE STATS</Text>

        <View className="inv-card">
          <View className="px-4 py-3 flex flex-row items-center justify-between">
            <Text className="block text-sm">总件数</Text>
            <View className="flex flex-row items-center gap-2">
              <Text className="block title-heavy text-xl">{stats?.total || 0}</Text>
              <Text className="block text-xs text-gray-500">件</Text>
            </View>
          </View>

          {stats?.by_category &&
            Object.entries(stats.by_category).map(([key, count]) => (
              <View key={key}>
                <View className="border-t border-black mx-4" />
                <View className="px-4 py-3 flex flex-row items-center justify-between">
                  <Text className="block text-sm">{CATEGORY_CONFIG[key]?.label || key}</Text>
                  <View className="flex flex-row items-center gap-2">
                    <Text className="block title-heavy text-xl">{count}</Text>
                    <Text className="block sku-text">{CATEGORY_CONFIG[key]?.sku || key.toUpperCase().slice(0, 3)}</Text>
                  </View>
                </View>
              </View>
            ))}

          <View className="border-t border-black mx-4" />
          <View className="px-4 py-3 flex flex-row items-center justify-between">
            <Text className="block text-sm">本月穿搭</Text>
            <View className="flex flex-row items-center gap-2">
              <Text className="block title-heavy text-xl">0</Text>
              <Text className="block text-xs text-gray-500">天</Text>
              <Text className="block sku-text">M-{String(currentMonth).padStart(2, "0")}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* ===== 操作区 ===== */}
      <View className="px-4 pb-8">
        <View
          className="w-full py-4 bg-white text-red-500 text-sm font-semibold rounded-sm border border-red-500 flex items-center justify-center"
          onClick={() => {
            Taro.showModal({
              title: "确认清除",
              content: "清除所有数据后不可恢复，确定继续吗？",
              success: (res) => {
                if (res.confirm) {
                  Taro.showToast({ title: "数据已清除", icon: "success" })
                }
              }
            })
          }}
        >
          <Text className="block text-sm font-semibold text-red-500">清除数据</Text>
        </View>
      </View>
    </View>
  )
}
