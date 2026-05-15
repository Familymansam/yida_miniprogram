export default typeof definePageConfig === 'function'
  ? definePageConfig({ navigationBarTitleText: '搭配推荐' })
  : { navigationBarTitleText: '搭配推荐' }
