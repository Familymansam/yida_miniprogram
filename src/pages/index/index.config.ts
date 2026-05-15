export default typeof definePageConfig === 'function'
  ? definePageConfig({ navigationBarTitleText: '今日穿搭' })
  : { navigationBarTitleText: '今日穿搭' }
