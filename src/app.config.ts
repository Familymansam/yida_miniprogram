export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/wardrobe/index',
    'pages/recommend/index',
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
    color: '#737373',
    selectedColor: '#000000',
    backgroundColor: '#FFFFFF',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '今日穿搭',
        iconPath: './assets/tabbar/shirt.png',
        selectedIconPath: './assets/tabbar/shirt-active.png',
      },
      {
        pagePath: 'pages/wardrobe/index',
        text: '我的衣橱',
        iconPath: './assets/tabbar/layout-list.png',
        selectedIconPath: './assets/tabbar/layout-list-active.png',
      },
      {
        pagePath: 'pages/recommend/index',
        text: '推荐',
        iconPath: './assets/tabbar/sparkles.png',
        selectedIconPath: './assets/tabbar/sparkles-active.png',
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
