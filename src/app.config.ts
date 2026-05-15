export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/wardrobe/index',
    'pages/calendar/index',
    'pages/profile/index',
    'pages/camera/index',
    'pages/outfit/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#FFFFFF',
    navigationBarTitleText: '衣搭',
    navigationBarTextStyle: 'black'
  },
  tabBar: {
    color: '#999999',
    selectedColor: '#F97316',
    backgroundColor: '#FFFFFF',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '今日',
        iconPath: './assets/tabbar/sparkles.png',
        selectedIconPath: './assets/tabbar/sparkles-active.png',
      },
      {
        pagePath: 'pages/wardrobe/index',
        text: '衣橱',
        iconPath: './assets/tabbar/shirt.png',
        selectedIconPath: './assets/tabbar/shirt-active.png',
      },
      {
        pagePath: 'pages/calendar/index',
        text: '日历',
        iconPath: './assets/tabbar/calendar.png',
        selectedIconPath: './assets/tabbar/calendar-active.png',
      },
      {
        pagePath: 'pages/profile/index',
        text: '我的',
        iconPath: './assets/tabbar/user.png',
        selectedIconPath: './assets/tabbar/user-active.png',
      }
    ]
  }
})
