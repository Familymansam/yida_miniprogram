export default typeof definePageConfig === 'function'
  ? definePageConfig({ navigationBarTitleText: '穿搭推荐' })
  : { navigationBarTitleText: '穿搭推荐' }
