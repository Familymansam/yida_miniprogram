import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Info } from 'lucide-react-taro'
import { Network } from '@/network'
import './index.css'

interface WardrobeStats {
  total: number
  by_category: Record<string, number>
}

const CATEGORY_CONFIG: Record<string, { label: string; sku: string }> = {
  top: { label: "上装", sku: "TOP" },
  bottom: { label: "下装", sku: "BTM" },
  outerwear: { label: "外套", sku: "OUT" },
  shoes: { label: "鞋履", sku: "SHO" },
  bag: { label: "包袋", sku: "BAG" },
  accessory: { label: "配饰", sku: "ACC" },
}

export default function ProfilePage() {
  const [stats, setStats] = useState<WardrobeStats | null>(null)
  const [gender, setGender] = useState<string>("male")
  const [age, setAge] = useState<string>("18-25")
  const [occupation, setOccupation] = useState<string>("professional")
  const [style, setStyle] = useState<string>("minimal")
  const [showAvatarInfo, setShowAvatarInfo] = useState(false)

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

  useDidShow(() => {
    fetchStats()
  })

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
          <View className="w-full h-full bg-gray-100 flex items-center justify-center">
            <Text className="block text-sm text-gray-400">虚拟人物形象</Text>
          </View>
          {/* Info 按钮 */}
          <View
            className="absolute bottom-3 right-3 w-8 h-8 bg-white border border-black rounded-sm flex items-center justify-center"
            onClick={() => setShowAvatarInfo(!showAvatarInfo)}
          >
            <Info size={16} color="#000" />
          </View>
          <Text className="block sku-text absolute bottom-3 left-3">AVATAR-GENT-MIN-014</Text>
          {showAvatarInfo && (
            <View className="absolute bottom-12 right-3 bg-white border border-black p-3 rounded-sm" style={{ width: "180px" }}>
              <Text className="block text-xs">根据你的身份标签自动生成的虚拟模特，用于穿搭效果展示</Text>
            </View>
          )}
        </View>
      </View>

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
          {/* 总件数 */}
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
          {/* 本月穿搭 */}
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
          className="w-full py-4 bg-black text-white text-sm font-semibold rounded-sm mb-3 flex items-center justify-center"
          onClick={() => {
            Taro.showToast({ title: "虚拟人物生成中...", icon: "loading", duration: 2000 })
          }}
        >
          <Text className="block text-sm font-semibold text-white">重新生成虚拟人物</Text>
        </View>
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
