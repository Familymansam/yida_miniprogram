import { View, Text } from '@tarojs/components'
import { useDidShow } from '@tarojs/taro'
import { useState, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Network } from '@/network'

interface OotdItem {
  id: number
  date: string
  scene: string
  clothes_list: Array<{
    id: number
    name: string
    category: string
    image_url: string
  }>
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

export default function CalendarPage() {
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear())
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth())
  const [ootdMap, setOotdMap] = useState<Record<string, OotdItem>>({})
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [selectedOotd, setSelectedOotd] = useState<OotdItem | null>(null)

  const fetchOotdList = useCallback(async () => {
    try {
      const startDate = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`
      const endDate = new Date(currentYear, currentMonth + 1, 0)
      const endDateStr = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`
      const res = await Network.request({
        url: `/api/ootd/list?start_date=${startDate}&end_date=${endDateStr}`,
      })
      console.log('OOTD列表响应:', res.data)
      if (res.data?.code === 200 && res.data?.data) {
        const map: Record<string, OotdItem> = {}
        const list = res.data.data.list || []
        list.forEach((item: OotdItem) => {
          map[item.date] = item
        })
        setOotdMap(map)
      }
    } catch (err) {
      console.error('获取OOTD列表失败:', err)
    }
  }, [currentYear, currentMonth])

  useDidShow(() => {
    fetchOotdList()
  })

  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate()
  }

  const getFirstDayOfMonth = (year: number, month: number) => {
    return new Date(year, month, 1).getDay()
  }

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentYear(currentYear - 1)
      setCurrentMonth(11)
    } else {
      setCurrentMonth(currentMonth - 1)
    }
  }

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentYear(currentYear + 1)
      setCurrentMonth(0)
    } else {
      setCurrentMonth(currentMonth + 1)
    }
  }

  const handleDateClick = (dateStr: string) => {
    setSelectedDate(dateStr)
    setSelectedOotd(ootdMap[dateStr] || null)
  }

  const isToday = (day: number) => {
    const today = new Date()
    return (
      currentYear === today.getFullYear() &&
      currentMonth === today.getMonth() &&
      day === today.getDate()
    )
  }

  const daysInMonth = getDaysInMonth(currentYear, currentMonth)
  const firstDay = getFirstDayOfMonth(currentYear, currentMonth)

  // 构建日历格子
  const calendarCells: (number | null)[] = []
  for (let i = 0; i < firstDay; i++) {
    calendarCells.push(null)
  }
  for (let day = 1; day <= daysInMonth; day++) {
    calendarCells.push(day)
  }

  return (
    <View className="min-h-screen bg-slate-50">
      {/* 月份导航 */}
      <View className="px-4 py-3 bg-white">
        <View className="flex flex-row items-center justify-between mb-3">
          <Button variant="ghost" size="sm" onClick={handlePrevMonth}>
            <Text className="text-slate-600">‹</Text>
          </Button>
          <Text className="block text-lg font-semibold text-slate-800">
            {currentYear}年 {MONTHS[currentMonth]}
          </Text>
          <Button variant="ghost" size="sm" onClick={handleNextMonth}>
            <Text className="text-slate-600">›</Text>
          </Button>
        </View>

        {/* 星期标题 */}
        <View className="grid grid-cols-7 gap-1 mb-1">
          {WEEKDAYS.map((d) => (
            <View key={d} className="flex items-center justify-center py-1">
              <Text className="block text-xs text-slate-400">{d}</Text>
            </View>
          ))}
        </View>

        {/* 日期格子 */}
        <View className="grid grid-cols-7 gap-1">
          {calendarCells.map((day, idx) => {
            if (day === null) {
              return <View key={`empty-${idx}`} className="aspect-square" />
            }
            const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            const hasOotd = !!ootdMap[dateStr]
            const isSelected = selectedDate === dateStr
            return (
              <View
                key={dateStr}
                className={`aspect-square flex flex-col items-center justify-center rounded-lg ${isSelected ? 'bg-orange-100' : ''} ${isToday(day) ? 'border-2 border-orange-400' : ''}`}
                onClick={() => handleDateClick(dateStr)}
              >
                <Text
                  className={`block text-sm ${isToday(day) ? 'font-bold text-orange-600' : 'text-slate-700'}`}
                >
                  {day}
                </Text>
                {hasOotd && (
                  <View className="w-1 h-1 rounded-full bg-orange-400 mt-1" />
                )}
              </View>
            )
          })}
        </View>
      </View>

      {/* 选中日期的OOTD详情 */}
      {selectedDate && (
        <View className="px-4 py-3">
          <Text className="block text-base font-semibold text-slate-800 mb-2">
            {selectedDate} 穿搭记录
          </Text>
          {selectedOotd ? (
            <Card className="bg-white">
              <CardContent className="p-3">
                <View className="flex flex-row items-center gap-2 mb-2">
                  <Badge className="bg-orange-100 text-orange-700">{selectedOotd.scene || '自定义'}</Badge>
                </View>
                <View className="flex flex-row flex-wrap gap-2">
                  {selectedOotd.clothes_list?.map((c) => (
                    <View key={c.id} className="bg-slate-50 rounded-lg px-2 py-1">
                      <Text className="block text-xs text-slate-600">{c.name}</Text>
                    </View>
                  ))}
                </View>
              </CardContent>
            </Card>
          ) : (
            <Card className="bg-white">
              <CardContent className="p-4 flex items-center justify-center">
                <Text className="block text-slate-400 text-sm">这天没有穿搭记录</Text>
              </CardContent>
            </Card>
          )}
        </View>
      )}
    </View>
  )
}
